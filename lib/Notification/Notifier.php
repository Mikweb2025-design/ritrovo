<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Notification;

use OCA\RoundTable\AppInfo\Application;
use OCA\RoundTable\Service\Db;
use OCP\IURLGenerator;
use OCP\IUserManager;
use OCP\L10N\IFactory;
use OCP\Notification\AlreadyProcessedException;
use OCP\Notification\INotification;
use OCP\Notification\INotifier;
use OCP\Notification\UnknownNotificationException;

class Notifier implements INotifier {
	public function __construct(
		private IFactory $l10n,
		private IURLGenerator $urls,
		private IUserManager $users,
		private Db $db,
	) {
	}

	public function getID(): string {
		return Application::APP_ID;
	}

	public function getName(): string {
		return 'Round Table';
	}

	public function prepare(INotification $n, string $languageCode): INotification {
		if ($n->getApp() !== Application::APP_ID) {
			throw new UnknownNotificationException();
		}
		$l = $this->l10n->get(Application::APP_ID, $languageCode);
		$p = $n->getSubjectParameters();
		if (in_array($n->getSubject(), ['asks', 'nudge', 'recall', 'well', 'message', 'mention'], true) && !empty($p['message']) && !$this->stands($n, $p)) {
			throw new AlreadyProcessedException();
		}
		$room = (string)($p['room'] ?? '');
		$link = $this->urls->linkToRouteAbsolute('roundtable.page.room', ['token' => $p['token'] ?? '']);
		$by = (string)($p['by'] ?? '');
		$who = $by !== '' ? ($this->users->getDisplayName($by) ?? $by) : (string)($p['byName'] ?? '');
		$min = (int)($p['minutes'] ?? 0);
		$chat = $this->urls->linkToRouteAbsolute('roundtable.page.chatRoom', ['token' => $p['token'] ?? '']) . (empty($p['message']) ? '' : '#m' . (empty($p['thread']) ? '' : (int)$p['thread'] . '.') . (int)$p['message']);
		$call = $link . '#call';
		if ($n->getSubject() === 'cancelled' && $this->db->one('rtv_rooms', ['token' => (string)($p['token'] ?? '')]) === null) {
			$link = $this->urls->linkToRouteAbsolute('roundtable.page.index'); // it went together with its room
		}
		[$subject, $message, $label, $target] = match ($n->getSubject()) {
			'call' => [$l->t('%1$s is calling in %2$s', [$who, $room]), '', $l->t('Join'), $call],
			'horn' => [$l->t('%1$s needs you in %2$s', [$who, $room]), (string)($p['why'] ?? ''), $l->t('Join now'), $call],
			'raven' => [match ($p['kind'] ?? '') {
				'name' => $l->t('Your raven calls: %1$s speaks of you in %2$s', [$who, $room]),
				'word' => $l->t('Your raven calls: they speak of “%1$s” in %2$s', [$p['hit'] ?? '', $room]),
				'topic' => $l->t('Your raven calls: your topic begins in %s', [$room]),
				default => $l->t('Your raven calls: a decision in %s', [$room]),
			}, (string)($p['text'] ?? ''), $l->t('Join now'), $call],
			'topic' => [$l->t('Your topic is up: %s', [$p['title'] ?? '']), $l->t('You asked to be called in %s.', [$room]), $l->t('Join now'), $call],
			'topic_soon' => [$min > 0 ? $l->n('Your topic starts in about %n minute', 'Your topic starts in about %n minutes', $min) : $l->t('Your topic is next'),
				(string)($p['title'] ?? '') . ' · ' . $room, $l->t('Open'), $link],
			'invited' => [$l->t('%1$s planned %2$s', [$who, $room]), ($p['points'] ?? 0) > 0 ? $l->t('Settle topics now and the meeting gets shorter.') : '', $l->t('Look at the topics'), $link],
			'answered' => [$l->t('%1$s answered you', [$who]), (string)($p['title'] ?? '') . ' · ' . $room, $l->t('Watch'), $link],
			'added' => [$l->t('%1$s added you to %2$s', [$who, $room]), '', $l->t('Open'), empty($p['chat']) ? $link : $chat],
			'message' => [empty($p['direct']) ? $l->t('%1$s in %2$s', [$who, $room]) : $who, (string)($p['text'] ?? ''), $l->t('Reply'), $chat],
			'asks' => [$l->t('%1$s wants an answer in %2$s', [$who, $room]), (string)($p['text'] ?? ''), $l->t('Answer'), $chat],
			'nudge' => [$l->t('%1$s is still waiting for your answer', [$who]), (string)($p['text'] ?? '') . ' · ' . $room, $l->t('Answer'), $chat],
			'recall' => [$l->t('You wanted to come back to this'), ($who !== '' ? $who . ': ' : '') . (string)($p['text'] ?? ''), $l->t('Open'), $chat],
			'well' => [$l->t('Did it come true?'), (string)($p['text'] ?? ''), $l->t('Open'), $chat],
			'mention' => [$l->t('%1$s mentioned you in %2$s', [$who, $room]), (string)($p['text'] ?? ''), $l->t('Reply'), $chat],
			'task' => [$l->t('%1$s gave you a task in %2$s', [$who, $room]), (string)($p['title'] ?? ''), $l->t('Open'), $link],
			'dissolved' => [$l->t('%s has nothing left to discuss', [$room]), $l->t('Everything is settled. You can call it off and give everyone the time back.'), $l->t('Decide'), $link],
			'cancelled' => [$l->t('%s is no longer needed', [$room]), $l->n('%n minute given back to you.', '%n minutes given back to you.', $min), $l->t('Open'), $link],
			default => throw new UnknownNotificationException(),
		};
		$n->setParsedSubject($subject)->setLink($target)->setIcon($this->urls->getAbsoluteURL($this->urls->imagePath(Application::APP_ID, 'table-dark.svg')));
		if ($message !== '') {
			$n->setParsedMessage($message);
		}
		if ($n->getSubject() === 'task') {
			$a = $n->createAction();
			$a->setLabel('add')->setParsedLabel($l->t('Add to my tasks'))->setPrimary(true)
				->setLink($this->urls->linkToRouteAbsolute('roundtable.home.task', ['id' => (int)($p['id'] ?? 0)]), 'POST');
			$n->addParsedAction($a);
		} else {
			$a = $n->createAction();
			$a->setLabel('open')->setParsedLabel($label)->setPrimary(true)->setLink($target, 'WEB');
			$n->addParsedAction($a);
			foreach ($n->getSubject() === 'horn' ? [5 => $l->t('In 5 minutes'), 0 => $l->t('Not now')] : [] as $minutes => $text) {
				$a = $n->createAction();
				$a->setLabel('in' . $minutes)->setParsedLabel($text)->setPrimary(false)->setLink($this->urls->linkToRouteAbsolute('roundtable.rite.coming', ['token' => $p['token'] ?? '', 'minutes' => $minutes]), 'POST');
				$n->addParsedAction($a);
			}
		}
		return $n;
	}

	/** Whether the message is still there for this person, and the question still waits for them. */
	private function stands(INotification $n, array $p): bool {
		$m = $this->db->one('rtv_messages', ['id' => (int)($p['message'] ?? 0), 'deleted' => 0]);
		if ($m === null || ($m['expires_at'] > 0 && $m['expires_at'] < time()) || $this->db->one('rtv_members', ['room_id' => $m['room_id'], 'uid' => $n->getUser()]) === null) {
			return false;
		}
		if ($n->getSubject() === 'well') {
			return $m['wants'] === \OCA\RoundTable\Service\WellService::OPEN;
		}
		if (in_array($n->getSubject(), ['recall', 'message', 'mention'], true)) {
			return true;
		}
		foreach ($m['wants'] === 1 ? $this->db->all('rtv_reacts', ['message_id' => $m['id'], 'actor' => $n->getUser()]) : [] as $r) {
			if (str_starts_with($r['emoji'], 'ask:')) {
				return false;
			}
		}
		return $m['wants'] === 1;
	}
}
