<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Service;

use OCA\RoundTable\BackgroundJob\HeraldJob;
use OCA\RoundTable\Exception\Refused;
use OCP\BackgroundJob\IJobList;
use OCP\IURLGenerator;
use OCP\IUserManager;
use OCP\L10N\IFactory;
use OCP\Mail\IMailer;
use OCP\Security\ISecureRandom;
use Psr\Log\LoggerInterface;

/** After a meeting everybody gets a scroll: what was decided, what they themselves promised, and a seal to say yes. */
class HeraldService {
	private const AT_ONCE = 5;
	private const MOST = 200;
	private const KEEP = 90 * 86400;

	public function __construct(
		private Db $db,
		private RoomService $rooms,
		private ChatService $chat,
		private ProtocolService $protocol,
		private IMailer $mailer,
		private IUserManager $users,
		private IFactory $l10n,
		private IURLGenerator $urls,
		private ISecureRandom $random,
		private IJobList $jobs,
		private LoggerInterface $logger,
	) {
	}

	/** The last meeting that is over. Somebody who only looked in again afterwards has not held a new one. */
	private function call(array $room): ?array {
		$done = $this->db->all('rtv_calls', ['room_id' => $room['id'], 'ended_at' => ['>', 0]], 'id', true, 12);
		foreach ($done as $c) {
			if ($this->holds($c)) {
				return $c;
			}
		}
		return $done[0] ?? null;
	}

	private function holds(array $call): bool {
		return $call['summary_state'] > 0 || $this->db->count('rtv_moments', ['call_id' => $call['id']]) > 0 || $this->db->count('rtv_lines', ['call_id' => $call['id']]) > 0;
	}

	/** While the notes are still being written, half of it would be missing. */
	private function writing(array $call): bool {
		return $call['summary_state'] === 1 || $this->protocol->due($call) || $this->protocol->coming($call);
	}

	/** What came out of a meeting, with what was added after it and before the next one. */
	private function moments(array $room, array $call): array {
		$own = $this->db->all('rtv_moments', ['room_id' => $room['id'], 'call_id' => $call['id'], 'replaced_by' => 0]);
		$late = $call['ended_at'] > 0 ? $this->db->all('rtv_moments', ['room_id' => $room['id'], 'call_id' => 0, 'replaced_by' => 0, 'created_at' => ['>', $call['ended_at'] - 1]]) : [];
		if ($late) {
			foreach ($this->db->all('rtv_calls', ['room_id' => $room['id'], 'id' => ['>', $call['id']]], 'id', false, 50) as $next) {
				if ($this->holds($next)) {
					$late = array_filter($late, fn ($m) => $m['created_at'] < $next['started_at']);
					break;
				}
			}
		}
		return array_values(array_filter([...$own, ...$late], fn ($m) => $m['fate'] !== 'dropped'));
	}

	/** @return int[] tasks that somebody has said yes or no to: they are not written anew */
	public static function answered(Db $db, int $call): array {
		$out = [];
		foreach ($db->all('rtv_scrolls', ['call_id' => $call]) as $s) {
			$out = [...$out, ...array_map('intval', array_keys(self::given($s)))];
		}
		return $out;
	}

	/** Something was asked of them after they had put their seal on it. */
	private static function more(array $s, array $mine, array $call): bool {
		$given = self::given($s);
		// What the AI writes down carries the time of the meeting, so there it counts when the notes were written.
		return $s['done_at'] > 0 && array_filter($mine, fn ($m) => !isset($given[$m['id']]) && ($m['actor'] === ProtocolService::WRITER ? $call['summary_at'] : $m['created_at']) > $s['done_at']) !== [];
	}

	/** @return array<string,array{name:string,email:string,out:bool}> everybody who takes part */
	private function crowd(array $room): array {
		$mails = array_column($this->db->all('rtv_guests', ['room_id' => $room['id']]), 'email', 'actor');
		$out = [];
		foreach ($this->rooms->takers($room) as $who) {
			if (!isset($mails[$who]) && $this->users->get($who)?->isEnabled() === false) {
				continue; // switched off: no mail goes there any more
			}
			$out[$who] = ['name' => $this->rooms->name($who), 'email' => $mails[$who] ?? (string)$this->users->get($who)?->getEMailAddress(), 'out' => isset($mails[$who])];
		}
		return $out;
	}

	private function link(array $room, array $scroll): string {
		return $this->urls->linkToRouteAbsolute('roundtable.page.herald', ['token' => $room['token']]) . '#' . $scroll['code'];
	}

	/** @return array<string,string> what somebody said to each task: yes or no, by its number */
	private static function given(array $scroll): array {
		return array_filter(json_decode((string)$scroll['given'], true) ?: [], 'is_string');
	}

	/** For those who look after the room: whom to send it to, and what has come back. */
	public function view(array $room): ?array {
		$call = $this->call($room);
		if ($call === null) {
			return null;
		}
		$rows = array_column($this->db->all('rtv_scrolls', ['call_id' => $call['id']]), null, 'who');
		$tasks = $this->tasks($room, $call);
		$people = [];
		foreach ($this->crowd($room) as $who => $p) {
			$s = $rows[$who] ?? null;
			$mine = array_filter($tasks, fn ($m) => $m['assignee'] === (string)$who);
			$given = $s !== null ? self::given($s) : [];
			$people[] = ['who' => (string)$who, 'name' => $p['name'], 'out' => $p['out'], 'mail' => $p['email'] !== '', 'tasks' => count($mine),
				'refused' => array_values(array_map(fn ($m) => $m['body'], array_filter($mine, fn ($m) => ($given[$m['id']] ?? '') === 'no'))),
				'more' => $s !== null && self::more($s, $mine, $call),
				'post' => $s['post'] ?? '', 'sentAt' => $s['sent_at'] ?? 0, 'seenAt' => $s['seen_at'] ?? 0, 'doneAt' => $s['done_at'] ?? 0, 'remark' => (string)($s['remark'] ?? ''),
				// Only for those whom no account protects: with it one reads and seals in their name.
				'link' => $s !== null && $p['out'] ? $this->link($room, $s) : ''];
		}
		return ['callId' => $call['id'], 'at' => $call['started_at'], 'writing' => $this->writing($call), 'loose' => count(array_filter($tasks, fn ($m) => $m['assignee'] === '')), 'people' => $people];
	}

	/** The short form that everybody in the room has at hand. */
	public function brief(array $room, Actor $me, ?array $running): ?array {
		if ($running !== null || !$me->isMember()) {
			return null;
		}
		$last = $this->db->one('rtv_scrolls', ['room_id' => $room['id']], 'call_id', true);
		if ($last === null) {
			return null;
		}
		$rows = $this->db->all('rtv_scrolls', ['room_id' => $room['id'], 'call_id' => $last['call_id']]);
		$mine = array_values(array_filter($rows, fn ($r) => $r['who'] === $me->uid))[0] ?? null;
		$now = ($this->call($room)['id'] ?? 0) === $last['call_id']; // a newer meeting starts from nothing
		return ['callId' => $last['call_id'], 'sent' => $now ? count($rows) : 0, 'done' => count(array_filter($rows, fn ($r) => $r['done_at'] > 0)),
			'mine' => $mine !== null && $mine['done_at'] === 0 && $mine['created_at'] > time() - self::KEEP ? $this->link($room, $mine) : ''];
	}

	private function tasks(array $room, array $call): array {
		return array_values(array_filter($this->moments($room, $call), fn ($m) => $m['kind'] === 'task'));
	}

	/** @param string[] $to @return int how many mails could not be sent */
	public function send(array $room, Actor $by, array $to): array {
		$call = $this->call($room) ?? throw new Refused('not_now', 409);
		if ($this->writing($call)) {
			throw new Refused('not_now', 409);
		}
		$tasks = $this->tasks($room, $call);
		$crowd = $this->crowd($room);
		$to = array_slice(array_values(array_unique(array_filter($to, fn ($w) => is_string($w) && isset($crowd[$w])))), 0, self::MOST);
		if (!$to) {
			throw new Refused('empty', 400);
		}
		$ids = [];
		$under = 0;
		foreach ($to as $who) {
			$row = ['room_id' => $room['id'], 'call_id' => $call['id'], 'who' => $who];
			$new = $this->db->insertNew('rtv_scrolls', $row + ['created_at' => time(), 'code' => $this->random->generate(32, ISecureRandom::CHAR_ALPHANUMERIC), 'by_uid' => (string)$by->uid, 'given' => '{}']);
			$s = $this->db->one('rtv_scrolls', $row);
			if (!$new && ($s['post'] ?? '') === 'wait' && $s['done_at'] === 0) {
				$under++; // somebody else has just sent it on its way
				continue;
			}
			if ($s !== null && ($s['done_at'] === 0 || self::more($s, array_filter($tasks, fn ($m) => $m['assignee'] === $who), $call))) {
				$this->db->update('rtv_scrolls', ['done_at' => 0, 'by_uid' => (string)$by->uid, 'post' => 'wait'], ['id' => $s['id']]);
				$ids[] = $s['id'];
			}
		}
		// All of them are written down for later first: should this request die on the way, nobody is forgotten. None goes out twice.
		foreach (array_chunk($ids, 10) as $some) {
			$this->jobs->add(HeraldJob::class, ['ids' => $some]);
		}
		$bad = 0;
		foreach (array_slice($ids, 0, self::AT_ONCE) as $id) {
			$bad += (int)!$this->deliver($id);
		}
		$this->db->bump($room['id']);
		return ['sent' => count($ids) + $under - $bad, 'unsent' => $bad];
	}

	public function deliver(int $id): bool {
		$s = $this->db->one('rtv_scrolls', ['id' => $id]);
		$room = $s !== null ? $this->db->one('rtv_rooms', ['id' => $s['room_id']]) : null;
		$p = $room !== null ? $this->crowd($room)[$s['who']] ?? null : null;
		if ($p === null || $s['done_at'] > 0 || $this->db->update('rtv_scrolls', ['post' => 'going'], ['id' => $id, 'post' => 'wait']) !== 1) {
			return true; // left the room, has answered already, or it is on its way
		}
		try {
			$ok = $p['email'] !== '' && $this->mail($room, $s, $p);
		} catch (\Throwable $e) {
			$this->logger->error('Round Table: a scroll could not be written', ['app' => 'roundtable', 'exception' => $e]);
			$ok = false;
		}
		$this->db->update('rtv_scrolls', $ok ? ['post' => 'sent', 'sent_at' => time()] : ['post' => $p['email'] === '' ? 'none' : 'failed'], ['id' => $id]);
		return $ok;
	}

	private function mail(#[\SensitiveParameter] array $room, #[\SensitiveParameter] array $s, #[\SensitiveParameter] array $p): bool {
		$host = $this->users->get($s['by_uid']);
		$user = $p['out'] ? null : $this->users->get($s['who']);
		$l = $this->l10n->get('roundtable', $this->l10n->getUserLanguage($user ?? $host));
		$from = $host?->getDisplayName() ?? 'Round Table';
		$x = $this->content($room, $s);
		$t = $this->mailer->createEMailTemplate('roundtable.herald');
		$t->setSubject($l->t('Your scroll from “%s”', [$room['name']]));
		$t->addHeader();
		$t->addHeading($room['name']);
		$t->addBodyText($l->t('%1$s, %2$s sends you what was decided and what you promised.', [$p['name'], $from]));
		foreach ($x['mine'] as $m) {
			$t->addBodyListItem($m['text'], $m['due'] !== '' ? $l->t('You promised, by %s', [$m['due']]) : $l->t('You promised'));
		}
		if ($x['decisions']) {
			$t->addBodyText($l->n('%n decision is written in it.', '%n decisions are written in it.', count($x['decisions'])));
		}
		$t->addBodyButton($l->t('Open the scroll'), $this->link($room, $s));
		$t->addBodyText($l->t('One touch says that you have read it. You need no account. The link is only for you.'));
		$t->addFooter('', $l->getLanguageCode());
		try {
			$msg = $this->mailer->createMessage();
			$msg->setTo([$p['email'] => $p['name']]);
			if ($host?->getEMailAddress()) {
				$msg->setReplyTo([$host->getEMailAddress() => $from]);
			}
			$msg->useTemplate($t);
			return $this->mailer->validateMailAddress($p['email']) && $this->mailer->send($msg) === [];
		} catch (\Throwable $e) {
			$this->logger->warning('Round Table could not send a scroll', ['app' => 'roundtable', 'exception' => $e]);
			return false;
		}
	}

	/** What stands on it. */
	private function content(array $room, array $s): array {
		$call = $this->db->one('rtv_calls', ['id' => $s['call_id']]);
		$moments = $call !== null ? $this->moments($room, $call) : [];
		$of = fn (string $kind) => array_values(array_filter($moments, fn ($m) => $m['kind'] === $kind));
		$seals = RiteService::seals($this->db, $moments);
		$given = self::given($s);
		$tasks = $of('task');
		$written = json_decode((string)($call['summary'] ?? ''), true);
		$people = json_decode((string)($call['people'] ?? ''), true) ?: [];
		return [
			'room' => $room['name'], 'hue' => $room['hue'], 'name' => $this->rooms->name($s['who']), 'host' => $this->rooms->name($s['by_uid']),
			'at' => $call['started_at'] ?? 0, 'minutes' => $call !== null ? max(1, (int)round((max($call['ended_at'], $call['started_at']) - $call['started_at']) / 60)) : 0,
			'people' => array_values(array_filter($people, 'is_string')),
			'goal' => (string)($call['grail'] ?? ''), 'won' => ($call['grail_won'] ?? 0) > 0,
			'decisions' => array_map(fn ($m) => ['text' => $m['body'], 'seal' => $seals[$m['id']] ?? []], $of('decision')),
			'mine' => array_values(array_map(fn ($m) => ['id' => $m['id'], 'text' => $m['body'], 'due' => $m['due'], 'given' => $given[$m['id']] ?? ''], array_filter($tasks, fn ($m) => $m['assignee'] === $s['who']))),
			'others' => array_values(array_map(fn ($m) => ['text' => $m['body'], 'due' => $m['due'], 'name' => $m['assignee'] !== '' ? $this->rooms->name($m['assignee']) : ''], array_filter($tasks, fn ($m) => $m['assignee'] !== $s['who']))),
			'open' => array_column($of('question'), 'body'),
			'topics' => array_map(fn ($t) => ['title' => (string)$t['title'], 'points' => array_values($t['points'] ?? []), 'result' => (string)($t['result'] ?? '')], is_array($written) ? $written['topics'] ?? [] : []),
			'doneAt' => $s['done_at'], 'remark' => (string)$s['remark'],
		];
	}

	/** @return array{0:array,1:array} room and scroll, proven by the code from the mail */
	private function find(string $token, #[\SensitiveParameter] string $code): array {
		$room = preg_match('/^[A-Za-z0-9]{8,24}$/', $token) ? $this->db->one('rtv_rooms', ['token' => $token]) : null;
		$s = $room !== null && preg_match('/^[A-Za-z0-9]{32}$/', $code) ? $this->db->one('rtv_scrolls', ['room_id' => $room['id'], 'code' => $code]) : null;
		if ($s === null || $s['created_at'] < time() - self::KEEP || !isset($this->crowd($room)[$s['who']])) {
			throw new Refused('not_found', 404);
		}
		return [$room, $s];
	}

	public function open(string $token, #[\SensitiveParameter] string $code): array {
		[$room, $s] = $this->find($token, $code);
		if ($s['seen_at'] === 0 && $this->db->update('rtv_scrolls', ['seen_at' => time()], ['id' => $s['id'], 'seen_at' => 0]) > 0) {
			$this->db->bump($room['id'], true);
		}
		return $this->content($room, $s);
	}

	/** Yes, I do it, or no, I can not. */
	public function vow(string $token, #[\SensitiveParameter] string $code, int $id, string $say): void {
		$this->db->transaction(function () use ($token, $code, $id, $say): void {
			[$room, $s] = $this->find($token, $code);
			// Two answers at once wait for each other here, and a sealed one stays as it is.
			if (!in_array($say, ['yes', 'no', ''], true) || $this->db->update('rtv_scrolls', ['room_id' => $room['id']], ['id' => $s['id'], 'done_at' => 0]) < 1) {
				throw new Refused('not_now', 409);
			}
			$s = $this->db->one('rtv_scrolls', ['id' => $s['id']]);
			$call = $this->db->one('rtv_calls', ['id' => $s['call_id']]);
			if (!in_array($id, array_column(array_filter($call !== null ? $this->tasks($room, $call) : [], fn ($m) => $m['assignee'] === $s['who']), 'id'), true)) {
				throw new Refused('not_now', 409);
			}
			$all = self::given($s);
			unset($all[$id]);
			$this->db->update('rtv_scrolls', ['given' => json_encode((object)($all + ($say !== '' ? [$id => $say] : [])), JSON_THROW_ON_ERROR)], ['id' => $s['id'], 'done_at' => 0]);
		});
	}

	/** Read and understood. What somebody adds goes into the conversation, in their name. */
	public function seal(string $token, #[\SensitiveParameter] string $code, string $remark): array {
		[$room, $s] = $this->find($token, $code);
		$remark = RoomService::clean($remark, 900);
		if ($this->db->update('rtv_scrolls', ['done_at' => time(), 'remark' => $remark] + ($s['seen_at'] === 0 ? ['seen_at' => time()] : []), ['id' => $s['id'], 'done_at' => 0]) > 0) {
			$out = str_starts_with($s['who'], 'guest:');
			if ($remark !== '' && $room['state'] === 'open') {
				$this->chat->say($room, new Actor($s['who'], $this->rooms->name($s['who']), $out ? null : $s['who'], $out ? 'guest' : 'member'), 'text', $remark);
			}
			$this->db->bump($room['id']);
		}
		return $this->content($room, $this->db->one('rtv_scrolls', ['id' => $s['id']]));
	}
}
