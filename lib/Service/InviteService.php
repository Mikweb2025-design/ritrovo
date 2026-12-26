<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Service;

use OCA\RoundTable\BackgroundJob\InviteJob;
use OCP\BackgroundJob\IJobList;
use OCP\IConfig;
use OCP\IDateTimeFormatter;
use OCP\IUserManager;
use OCP\L10N\IFactory;
use OCP\Mail\IMailer;
use Psr\Log\LoggerInterface;

/** Mails the way into a room. Meetings that stand in a calendar are mailed by Nextcloud's calendar instead. */
class InviteService {
	/** More than a few are sent by the background job, so nobody waits for the mail server. */
	private const AT_ONCE = 5;

	public function __construct(
		private Db $db,
		private IMailer $mailer,
		private IUserManager $users,
		private IFactory $l10n,
		private IDateTimeFormatter $dates,
		private IConfig $config,
		private IJobList $jobs,
		private LoggerInterface $logger,
		private GuestService $outside,
	) {
	}

	/** @param list<array{email:string,name:string,uid:string,guest?:int}> $to @return int how many could not be sent */
	public function send(#[\SensitiveParameter] array $room, string $link, string $by, #[\SensitiveParameter] array $to): int {
		$bad = 0;
		foreach (array_slice($to, 0, self::AT_ONCE) as $one) {
			$bad += (int)!$this->mail($room, $link, $by, $one);
		}
		foreach (array_chunk(array_slice($to, self::AT_ONCE), 5) as $rest) {
			$this->jobs->add(InviteJob::class, ['room' => $room['id'], 'link' => $link, 'by' => $by, 'to' => $rest]);
		}
		return $bad;
	}

	public function mail(#[\SensitiveParameter] array $room, string $link, string $by, #[\SensitiveParameter] array $to): bool {
		if (isset($to['guest'])) {
			$guest = $this->db->one('rtv_guests', ['id' => $to['guest'], 'room_id' => $room['id']]);
			if ($guest === null) {
				return true; // taken back before the mail was written
			}
			$link = $this->outside->link($room, $guest);
		}
		$ok = $this->post($room, $link, $by, $to);
		if (isset($to['guest'])) {
			$this->db->update('rtv_guests', $ok ? ['post' => 'sent', 'sent_at' => time()] : ['post' => 'failed'], ['id' => $to['guest']]);
		}
		return $ok;
	}

	private function post(#[\SensitiveParameter] array $room, #[\SensitiveParameter] string $link, string $by, #[\SensitiveParameter] array $to): bool {
		if (!$this->mailer->validateMailAddress($to['email'])) {
			return false;
		}
		$host = $this->users->get($by);
		$user = $to['uid'] !== '' ? $this->users->get($to['uid']) : null;
		$l = $this->l10n->get('roundtable', $this->l10n->getUserLanguage($user ?? $host));
		$name = $host?->getDisplayName() ?? $by;
		$t = $this->mailer->createEMailTemplate('roundtable.invite');
		$t->setSubject($l->t('%1$s invites you to a video call: %2$s', [$name, $room['name']]));
		$t->addHeader();
		$t->addHeading($room['name']);
		$t->addBodyText($l->t('%s invites you to a video call.', [$name]));
		if ($room['starts_at'] > 0) {
			$tz = $this->zone($user?->getUID() ?? $by);
			$from = $this->dates->formatDateTime($room['starts_at'], 'full', 'short', $tz, $l);
			$t->addBodyListItem($from . ' – ' . $this->dates->formatTime($room['ends_at'], 'short', $tz, $l) . ' (' . $tz->getName() . ')', $l->t('When'));
		}
		if ($room['about'] !== '') {
			$t->addBodyText($room['about']);
		}
		foreach ($this->db->all('rtv_points', ['room_id' => $room['id']], 'ord') as $p) {
			$t->addBodyListItem($p['title'], $l->n('%n minute', '%n minutes', $p['minutes']));
		}
		$t->addBodyButton($l->t('Join the video call'), $link);
		if ($user === null) {
			$t->addBodyText($l->t('You need no account and no program, only a browser.') . (isset($to['guest']) ? ' ' . $l->t('This link is only for you and lets you straight in.') : '') . ($room['pass_hash'] !== '' && !isset($to['guest']) ? ' ' . $l->t('The room has a password. Ask %s for it.', [$name]) : ''));
		}
		$t->addFooter('', $l->getLanguageCode());
		try {
			$msg = $this->mailer->createMessage();
			$msg->setTo([$to['email'] => $to['name']]);
			if ($host?->getEMailAddress()) {
				$msg->setReplyTo([$host->getEMailAddress() => $name]);
			}
			$msg->useTemplate($t);
			return $this->mailer->send($msg) === [];
		} catch (\Throwable $e) {
			$this->logger->warning('Round Table could not send an invitation', ['app' => 'roundtable', 'exception' => $e]);
			return false;
		}
	}

	private function zone(string $uid): \DateTimeZone {
		try {
			return new \DateTimeZone($this->config->getUserValue($uid, 'core', 'timezone', '') ?: $this->config->getSystemValueString('default_timezone', 'UTC'));
		} catch (\Throwable) {
			return new \DateTimeZone('UTC');
		}
	}

	/** Tells those outside that nobody will be there, when no calendar does it. @param array[] $guests */
	public function off(array $room, #[\SensitiveParameter] array $guests): void {
		$what = ['name' => $room['name'], 'starts_at' => $room['starts_at'], 'by' => $room['owner']];
		$to = array_map(fn ($g) => ['email' => $g['email'], 'name' => $g['guest_name'] ?: $g['email']], array_values($guests));
		foreach (array_slice($to, 0, self::AT_ONCE) as $one) {
			$this->callOff($what, $one);
		}
		foreach (array_chunk(array_slice($to, self::AT_ONCE), 5) as $rest) {
			$this->jobs->add(InviteJob::class, ['off' => $what, 'to' => $rest]);
		}
	}

	/** @param array{name:string,starts_at:int,by:string} $what @param array{email:string,name:string} $to */
	public function callOff(array $what, #[\SensitiveParameter] array $to): void {
		if (!$this->mailer->validateMailAddress($to['email'])) {
			return;
		}
		$host = $this->users->get($what['by']);
		$l = $this->l10n->get('roundtable', $this->l10n->getUserLanguage($host));
		$name = $host?->getDisplayName() ?? $what['by'];
		$tz = $this->zone($what['by']);
		$t = $this->mailer->createEMailTemplate('roundtable.off');
		$t->setSubject($l->t('Called off: %s', [$what['name']]));
		$t->addHeader();
		$t->addHeading($what['name']);
		$t->addBodyText($l->t('%s has called this meeting off. You do not need to come.', [$name]));
		$t->addBodyListItem($this->dates->formatDateTime($what['starts_at'], 'full', 'short', $tz, $l) . ' (' . $tz->getName() . ')', $l->t('When'));
		$t->addFooter('', $l->getLanguageCode());
		try {
			$msg = $this->mailer->createMessage();
			$msg->setTo([$to['email'] => $to['name']]);
			if ($host?->getEMailAddress()) {
				$msg->setReplyTo([$host->getEMailAddress() => $name]);
			}
			$this->mailer->send($msg->useTemplate($t));
		} catch (\Throwable $e) {
			$this->logger->warning('Round Table could not tell somebody that a meeting is off', ['app' => 'roundtable', 'exception' => $e]);
		}
	}
}
