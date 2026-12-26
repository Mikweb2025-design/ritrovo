<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Service;

use OCA\RoundTable\Exception\Refused;
use OCP\IGroupManager;
use OCP\IURLGenerator;
use OCP\IUserManager;
use OCP\Security\IHasher;
use OCP\Security\ISecureRandom;

class RoomService {
	public const SESSION_TTL = 40;
	public const ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';

	/** @var array<string,string> */
	private array $names = [];

	public function __construct(
		private Db $db,
		private IUserManager $users,
		private IGroupManager $groups,
		private ISecureRandom $random,
		private IHasher $hasher,
		private IURLGenerator $urls,
		private CalendarService $calendar,
		private InviteService $invites,
		private Notifier $notifier,
		private \OCP\IConfig $settings,
		private PictureService $pictures,
		private GuestService $outside,
	) {
	}

	public function link(array $room): string {
		return $this->urls->linkToRouteAbsolute('roundtable.page.room', ['token' => $room['token']]);
	}

	public function name(string $uid): string {
		if (str_starts_with($uid, 'guest:') && !isset($this->names[$uid])) {
			// Somebody without an account: the name they gave, or what stands before the @.
			$g = $this->db->one('rtv_guests', ['actor' => $uid]);
			return $this->names[$uid] = $g === null ? '?' : ($g['guest_name'] !== '' && $g['guest_name'] !== null ? $g['guest_name'] : (string)strstr($g['email'], '@', true));
		}
		return $this->names[$uid] ??= $this->users->getDisplayName($uid) ?? $uid;
	}

	public static function clean(string $s, int $max): string {
		$s = trim(preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $s) ?? '');
		return mb_substr($s, 0, $max);
	}

	/** @param list<string> $ids user ids or "group:<id>" @return string[] existing user ids */
	public function expand(array $ids, string $self): array {
		$out = [];
		// Where people may only share inside their groups, they only invite from there, too.
		$within = $this->settings->getAppValue('core', 'shareapi_only_share_with_group_members', 'no') === 'yes' && $this->users->get($self) !== null ? $this->groups->getUserGroupIds($this->users->get($self)) : null;
		foreach (array_slice($ids, 0, 200) as $id) {
			$id = (string)$id;
			if (str_starts_with($id, 'group:')) {
				$g = $this->groups->get(substr($id, 6));
				// only groups the acting person belongs to
				if ($g !== null && $g->inGroup($this->users->get($self))) {
					foreach ($g->getUsers() as $u) {
						if ($u->isEnabled()) {
							$out[$u->getUID()] = true;
						}
					}
				}
			} elseif ($this->users->userExists($id)) {
				if ($within === null || array_intersect($within, $this->groups->getUserGroupIds($this->users->get($id)))) {
					$out[$this->users->get($id)->getUID()] = true;
				}
			}
		}
		unset($out[$self]);
		return array_map('strval', array_slice(array_keys($out), 0, 300));
	}

	public function create(string $uid, array $in): array {
		$name = self::clean((string)($in['name'] ?? ''), 200);
		if ($name === '') {
			throw new Refused('name_missing', 400);
		}
		$kind = ($in['kind'] ?? '') === 'meeting' ? 'meeting' : 'space';
		$points = array_slice(array_values(array_filter((array)($in['points'] ?? []), fn ($p) => is_array($p) && self::clean((string)($p['title'] ?? ''), 250) !== '')), 0, 40);
		$sum = array_sum(array_map(fn ($p) => max(1, min(240, (int)($p['minutes'] ?? 5))), $points));
		$start = $kind === 'meeting' ? max(0, (int)($in['start'] ?? 0)) : 0;
		$minutes = max(5, min(1440, (int)($in['minutes'] ?? 0) ?: ($sum ?: 30)));
		[$in['members'], $mails] = GuestService::split((array)($in['members'] ?? []));
		[$in['speakers'], $more] = GuestService::split((array)($in['speakers'] ?? []));
		$mails += $more + array_fill_keys(self::emails((array)($in['emails'] ?? [])), '');
		$this->outside->fits($mails);
		if ($mails) {
			$in['lobby'] ??= true; // those who were invited come straight in, everybody else with the link knocks
		}
		$guests = !empty($in['guests']) || $mails ? 1 : 0; // who has no account needs the open link
		$draft = $kind === 'meeting' && !$start && !empty($in['fromCalendar']);
		$now = time();
		$room = [
			'token' => $this->random->generate(12, self::ALPHABET), 'name' => $name, 'about' => self::clean((string)($in['about'] ?? ''), 4000),
			'owner' => $uid, 'kind' => $kind, 'hue' => random_int(0, 5), 'guests' => $guests, 'lobby' => !empty($in['lobby']) ? 1 : 0,
			'cast_on' => empty($in['cast']) ? 0 : 1, 'pass_hash' => $guests && (string)($in['password'] ?? '') !== '' ? $this->hasher->hash((string)$in['password']) : '',
			'starts_at' => $start, 'ends_at' => $start ? $start + $minutes * 60 : 0, 'planned_end' => $start ? $start + $minutes * 60 : 0,
			'cal_uri' => $draft ? CalendarService::PENDING : '', 'cal_object' => '', 'auto_shrink' => !empty($in['autoShrink']) ? 1 : 0, 'state' => 'open', 'saved_min' => 0, 'tape' => !empty($in['tape']) ? 1 : 0,
			'hear' => empty($in['chat']) ? '' : 'all', // a group made for talking: everybody hears everything until they say otherwise
			'rev' => 1, 'created_at' => $now, 'active_at' => $now,
		];
		$speakers = !empty($in['cast']) ? $this->expand((array)($in['speakers'] ?? []), $uid) : [];
		$members = array_values(array_unique([...$this->expand((array)($in['members'] ?? []), $uid), ...$speakers]));
		$room['id'] = $this->db->transaction(function () use ($room, $members, $speakers, $points, $uid, $now): int {
			$id = $this->db->insert('rtv_rooms', $room);
			$this->db->insert('rtv_members', ['room_id' => $id, 'uid' => $uid, 'role' => 'owner', 'last_read' => 0, 'added_at' => $now]);
			foreach ($members as $m) {
				$this->db->insert('rtv_members', ['room_id' => $id, 'uid' => $m, 'role' => 'member', 'speaks' => (int)in_array($m, $speakers, true), 'last_read' => 0, 'added_at' => $now]);
			}
			foreach ($points as $i => $p) {
				$owner = (string)($p['owner'] ?? '');
				$this->db->insert('rtv_points', ['room_id' => $id, 'ord' => $i, 'title' => self::clean((string)$p['title'], 250),
					'minutes' => max(1, min(240, (int)($p['minutes'] ?? 5))), 'owner' => in_array($owner, [...$members, $uid], true) ? $owner : '', 'state' => 'open']);
			}
			return $id;
		});
		$guests = $this->outside->add($room, $uid, $mails, empty($in['cast']) ? [] : array_map('strval', array_keys($more)));
		$to = $this->addresses($room, $uid, $members, $guests);
		$told = false;
		if ($start && !empty($in['calendar'])) {
			$ref = $this->calendar->create($uid, $room, $this->link($room), $to);
			if ($ref !== null) {
				[$room['cal_uri'], $room['cal_object']] = $ref;
				$this->db->update('rtv_rooms', ['cal_uri' => $ref[0], 'cal_object' => $ref[1]], ['id' => $room['id']]);
				// Without an address of the host the calendar can not invite anybody.
				$told = (bool)$this->users->get($uid)?->getEMailAddress();
				$told && $this->noted($room, $guests);
			}
		}
		if (!$told && ($guests || !empty($in['mail']))) {
			$this->invites->send($room, $this->link($room), $uid, empty($in['mail']) ? $this->addresses($room, $uid, [], $guests) : $to);
		}
		$this->system($room, new Actor($uid, $this->name($uid), $uid, 'owner'), 'created');
		if (empty($in['quiet'])) {
			$this->notifier->send($members, $kind === 'meeting' ? 'invited' : 'added', $room, ['by' => $uid, 'points' => count($points), 'chat' => !empty($in['chat'])], 'invite');
		}
		return $room;
	}

	/**
	 * @param string[] $uids
	 * @param list<array> $guests
	 * @return list<array{email:string,name:string,uid:string,guest?:int}> each address once, without the host
	 */
	private function addresses(array $room, string $host, array $uids, array $guests): array {
		$out = [];
		foreach ($uids as $u) {
			$mail = $this->users->get($u)?->getEMailAddress();
			if ($mail) {
				$out[strtolower($mail)] = ['email' => $mail, 'name' => $this->name($u), 'uid' => $u];
			}
		}
		foreach ($guests as $g) {
			$out[$g['email']] ??= $this->outside->letter($g);
		}
		unset($out[strtolower((string)$this->users->get($host)?->getEMailAddress())]);
		return array_values($out);
	}

	/** @return string[] */
	public static function emails(array $in): array {
		$plain = function ($m): string {
			$m = is_string($m) ? mb_strtolower(trim($m)) : '';
			$at = strrpos($m, '@');
			if ($at !== false && preg_match('/[^\x00-\x7F]/', substr($m, $at)) && function_exists('idn_to_ascii')) { // müller.de
				$m = substr($m, 0, $at + 1) . (idn_to_ascii(substr($m, $at + 1), IDNA_DEFAULT, INTL_IDNA_VARIANT_UTS46) ?: '');
			}
			return $m;
		};
		return array_values(array_unique(array_filter(array_map($plain, $in), fn ($m) => strlen($m) <= 190 && filter_var($m, FILTER_VALIDATE_EMAIL) !== false)));
	}

	/** Mails people the way into a room that exists already: through the calendar if it has an event, otherwise directly. */
	public function invite(array $room, string $by, array $uids, array $guests): int {
		$to = $this->addresses($room, $by, $uids, $guests);
		if ($to && !($room['cal_object'] !== '' && $room['state'] === 'open' && ($room['starts_at'] > time() || $room['kind'] === 'space') && $this->calendar->invite($room, $to))) {
			return $this->invites->send($room, $this->link($room), $by, $to);
		}
		return $this->noted($room, $guests);
	}

	/** The calendar has written to them; whether the mail left stands in the event. @return int how many it did not reach */
	private function noted(array $room, array $guests): int {
		$bad = $guests ? $this->calendar->unsent($room) : [];
		foreach ($guests as $g) {
			$this->db->update('rtv_guests', in_array($g['email'], $bad, true) ? ['post' => 'failed'] : ['post' => 'cal', 'sent_at' => time()], ['id' => $g['id']]);
		}
		return count(array_intersect(array_column($guests, 'email'), $bad));
	}

	/** Opens the door for people from outside and writes to them. @param array<string,string> $mails name by address @return int how many mails could not be sent */
	public function inviteGuests(array $room, string $by, array $mails): int {
		$guests = $this->outside->add($room, $by, $mails);
		$room = $this->unlock($room);
		$again = array_values(array_filter($guests, fn ($g) => $g['post'] !== 'wait')); // the calendar would not write to them a second time
		return $this->invite($room, $by, [], array_values(array_filter($guests, fn ($g) => $g['post'] === 'wait'))) + ($again ? $this->invites->send($room, '', $by, array_map(fn ($g) => $this->outside->letter($g), $again)) : 0);
	}

	/** Writes to somebody once more, always directly. */
	public function inviteAgain(array $room, string $by, array $guest): int {
		return $this->invites->send($this->unlock($room), '', $by, [$this->outside->letter($guest)]);
	}

	private function unlock(array $room): array {
		if ($room['guests'] !== 1) { // only for them: anybody else who gets hold of the plain link has to knock
			$this->db->update('rtv_rooms', ['guests' => 1, 'lobby' => 1], ['id' => $room['id']]);
			$room = ['guests' => 1, 'lobby' => 1] + $room;
		}
		return $room;
	}

	/** Takes an invitation back, also in the calendar. */
	public function uninvite(array $room, array $guest): void {
		$this->outside->remove($room, $guest);
		if ($room['cal_object'] !== '' && $room['state'] === 'open') {
			$this->calendar->uninvite($room, $guest['email']);
		}
	}

	public function system(array $room, Actor $by, string $key, array $meta = []): void {
		$this->post($room, $by, 'system', $key, $meta);
	}

	public function post(array $room, Actor $by, string $kind, string $body, array $meta = [], int $replyTo = 0, int $thread = 0): int {
		$id = $this->db->insert('rtv_messages', ['room_id' => $room['id'], 'actor' => $by->id, 'actor_name' => $by->name, 'kind' => $kind,
			'body' => $body, 'meta' => $meta ? json_encode($meta, JSON_THROW_ON_ERROR) : '', 'reply_to' => $replyTo, 'thread_id' => $thread, 'expires_at' => $kind !== 'system' && ($room['expire'] ?? 0) > 0 ? time() + $room['expire'] : 0, 'created_at' => time()]);
		if ($thread > 0) {
			$root = $this->db->one('rtv_messages', ['id' => $thread]);
			$ends = $kind !== 'system' && ($room['expire'] ?? 0) > 0 ? time() + $room['expire'] : 0;
			if (($root['expires_at'] ?? 0) > 0 && ($ends === 0 || $ends > $root['expires_at'])) {
				$this->db->update('rtv_messages', ['expires_at' => $ends], ['id' => $thread]); // what is answered stays as long as its answers
			}
			$this->db->touch($thread);
		}
		$this->db->update('rtv_rooms', ['active_at' => time()], ['id' => $room['id']]);
		return $id;
	}

	/** Two people see each other's name; everybody else sees the name of the room. */
	public function nameFor(array $room, ?string $uid): string {
		if ($room['kind'] !== 'direct' || $uid === null) {
			return $room['name'];
		}
		$ids = $this->memberIds($room);
		$other = array_values(array_diff($ids, [$uid]))[0] ?? null;
		return $other !== null ? $this->name($other) : (count($ids) === 1 && !str_contains($room['name'], ' & ') ? $this->name($uid) : $room['name']);
	}

	/** @return string[] everybody who can promise something: members, and those from outside who take part */
	public function takers(array $room): array {
		$out = $this->memberIds($room);
		// Closed to visitors is closed to them here, too; and those who only watched a broadcast are its audience.
		foreach ($room['guests'] === 1 ? $this->db->all('rtv_guests', ['room_id' => $room['id']] + ($room['cast_on'] > 0 ? ['speaks' => 1] : []), 'id', false, 200) : [] as $g) {
			if ($g['rsvp'] === 'yes' || ($g['seen_at'] > 0 && $g['rsvp'] !== 'no')) {
				$out[] = $g['actor'];
			}
		}
		return $out;
	}

	/** @return string[] */
	public function memberIds(array $room): array {
		return array_column($this->db->all('rtv_members', ['room_id' => $room['id']]), 'uid');
	}

	/** Those who can still answer: an account that was switched off never will. @return string[] */
	public function awakeIds(array $room): array {
		return array_values(array_filter($this->memberIds($room), fn ($u) => $this->users->get($u)?->isEnabled() !== false));
	}

	/** @return list<array> sessions seen lately */
	public function sessions(array $room): array {
		return $this->db->all('rtv_sessions', ['room_id' => $room['id'], 'seen_at' => ['>', time() - self::SESSION_TTL]]);
	}

	public function messageView(array $m, array $reacts = []): array {
		return ['id' => $m['id'], 'actor' => $m['actor'], 'name' => str_starts_with($m['actor'], 'guest:') ? $m['actor_name'] : $this->name($m['actor']),
			'kind' => $m['kind'], 'body' => $m['deleted'] ? '' : $m['body'], 'meta' => $m['meta'] !== '' && !$m['deleted'] ? $this->publicMeta($m) : null,
			'replyTo' => $m['reply_to'], 'at' => $m['created_at'], 'edited' => $m['edited_at'] > 0, 'deleted' => $m['deleted'] === 1, 'reacts' => $reacts,
			'thread' => $m['thread_id'], 'pinned' => $m['pinned'] > 0, 'ends' => $m['expires_at']] + ($m['wants'] > 0 ? ['wants' => true] : []) + (!$m['deleted'] && ($m['was'] ?? '') !== '' ? ['was' => true] : []);
	}

	private function publicMeta(array $m): array {
		$meta = json_decode($m['meta'], true) ?: [];
		unset($meta['fileId'], $meta['uid']);
		return $meta;
	}

	/**
	 * Newest messages in reading order. Answers inside a thread stay in their thread, except in what is new since $after.
	 * @return list<array>
	 */
	public function messages(array $room, int $limit = 100, int $after = 0, int $before = 0, ?int $thread = 0): array {
		$where = ['room_id' => $room['id']];
		if ($after > 0) {
			$where['id'] = ['>', $after];
		} else {
			if ($thread !== null) {
				$where['thread_id'] = $thread;
			}
			if ($before > 0) {
				$where['id'] = ['<', $before];
			}
		}
		return $this->views(array_reverse($this->db->all('rtv_messages', $where, 'id', true, $limit)));
	}

	/** @param list<array> $rows @return list<array> */
	public function views(array $rows): array {
		$rows = array_values(array_filter($rows, fn ($m) => $m['expires_at'] === 0 || $m['expires_at'] > time()));
		$ids = array_column($rows, 'id');
		$by = [];
		$votes = [];
		$ticks = [];
		foreach ($this->db->all('rtv_reacts', ['message_id' => $ids]) as $r) {
			if (str_starts_with($r['emoji'], 'ask:')) {
				$votes[$r['message_id']][(int)substr($r['emoji'], 4)][] = $r['actor'];
				continue;
			}
			if (str_starts_with($r['emoji'], 'do:')) {
				$ticks[$r['message_id']][(int)substr($r['emoji'], 3)] = $r['actor'];
				continue;
			}
			$by[$r['message_id']][$r['emoji']][] = $r['actor'];
		}
		$wells = $this->wells($rows);
		$threads = $this->db->threads($ids);
		return array_map(fn ($m) => $this->messageView($m, array_map(fn ($e, $a) => ['e' => $e, 'by' => $a], array_keys($by[$m['id']] ?? []), $by[$m['id']] ?? [])) + ['replies' => $threads[$m['id']] ?? null] + ($m['wants'] === 1 || isset($votes[$m['id']]) ? ['votes' => (object)($votes[$m['id']] ?? [])] : []) + (isset($ticks[$m['id']]) ? ['ticks' => (object)$ticks[$m['id']]] : []) + (isset($wells[$m['id']]) ? ['coins' => $wells[$m['id']]] : []), $rows);
	}

	/** Who has thrown a coin into which well. What they think stays down there until it has shown. @return array<int,list<array>> */
	private function wells(array $rows): array {
		$told = [];
		foreach ($rows as $m) {
			if (!$m['deleted'] && str_contains($m['meta'], '"well"')) {
				$told[$m['id']] = $m['wants'] === 0 && isset((json_decode($m['meta'], true) ?: [])['well']['came']);
			}
		}
		$by = array_fill_keys(array_keys($told), []);
		foreach ($told ? $this->db->all('rtv_coins', ['message_id' => array_keys($told)], 'id') : [] as $c) {
			$by[$c['message_id']][] = ['id' => $c['actor'], 'name' => str_starts_with($c['actor'], 'guest:') ? $c['actor_name'] : $this->name($c['actor'])]
				+ ($told[$c['message_id']] ? ['pct' => $c['pct'], 'why' => $c['why']] : []);
		}
		return $by;
	}

	/**
	 * Who has left or was taken out may still stand in the calendar event. The calendar must not bring them back.
	 * @param string[] $gone @param string[] $back
	 */
	public function parted(int $roomId, array $gone, array $back = []): array {
		$was = json_decode((string)($this->db->one('rtv_rooms', ['id' => $roomId])['parted'] ?? ''), true) ?: [];
		$now = array_slice(array_values(array_unique(array_diff([...$was, ...$gone], $back))), -500);
		if ($now !== $was) {
			$this->db->update('rtv_rooms', ['parted' => json_encode($now, JSON_THROW_ON_ERROR)], ['id' => $roomId]);
		}
		return $now;
	}

	/** Takes somebody in. What was written before they came is not news to them. */
	public function join(array $room, string $uid): bool {
		$last = $this->db->one('rtv_messages', ['room_id' => $room['id']], 'id', true)['id'] ?? 0;
		return $this->db->insertNew('rtv_members', ['room_id' => $room['id'], 'uid' => $uid, 'role' => 'member', 'last_read' => $last, 'from_id' => $last, 'added_at' => time()]);
	}

	/** Takes back calls for topics and given tasks that lead nowhere any more, for one person or for all. */
	public function hush(array $room, ?string $uid = null, bool $tasks = true): void {
		foreach ($this->db->all('rtv_points', ['room_id' => $room['id'], 'rung' => ['>', 0]]) as $p) {
			$this->notifier->withdraw($room, 'point', (string)$p['id'], $uid);
		}
		foreach ($tasks ? $this->db->all('rtv_moments', ['room_id' => $room['id'], 'kind' => 'task', 'task_uri' => '', 'fate' => ''], 'id', true, 300) : [] as $m) {
			if ($m['assignee'] !== '' && ($uid === null || $m['assignee'] === $uid)) {
				$this->notifier->withdraw($room, 'task', (string)$m['id'], $m['assignee']);
			}
		}
	}

	/** What a room keeps for somebody who is no longer in it. */
	public function forget(array $room, string $uid): void {
		$this->parted($room['id'], [$uid]);
		$this->hush($room, $uid);
		foreach (['rtv_ravens', 'rtv_later', 'rtv_stars', 'rtv_stances'] as $t) {
			$this->db->delete($t, ['room_id' => $room['id'], 'uid' => $uid]);
		}
		// What they had promised is free to be taken by somebody else, and what they recorded for a topic still to come stays with them.
		$this->db->update('rtv_moments', ['assignee' => '', 'task_uri' => ''], ['room_id' => $room['id'], 'assignee' => $uid, 'kind' => 'task', 'fate' => '']);
		$chairs = array_column($this->db->all('rtv_chairs', ['room_id' => $room['id'], 'uid' => $uid, 'played_at' => 0]), 'id');
		$this->db->delete('rtv_chairs', ['answer_to' => $chairs]);
		$this->db->delete('rtv_chairs', ['id' => $chairs]);
		$this->db->delete('rtv_horns', ['room_id' => $room['id'], 'uid' => $uid]);
		foreach (['room', 'invite', 'chat', 'raven', 'horn', 'off'] as $o) {
			$this->notifier->withdraw($room, $o, '', $uid);
		}
	}

	/** Somebody else looks after the room from now on. False when nobody else is left. */
	public function handOver(array $room, string $from, string $to = ''): bool {
		$rest = array_values(array_filter($this->db->all('rtv_members', ['room_id' => $room['id']]), fn ($m) => $m['uid'] !== $from));
		if (!$rest) {
			return false;
		}
		if ($room['cal_object'] !== '' && $room['starts_at'] > time() && $room['state'] === 'open') {
			throw new Refused('still_planned'); // the invitations come from the owner's calendar
		}
		$next = array_values(array_filter($rest, fn ($m) => $m['uid'] === $to))[0] ?? array_values(array_filter($rest, fn ($m) => $m['role'] === 'moderator'))[0] ?? $rest[0];
		$this->db->transaction(function () use ($room, $next): void {
			$this->db->update('rtv_members', ['role' => 'owner'], ['id' => $next['id']]);
			$this->db->update('rtv_rooms', ['owner' => $next['uid'], 'cal_uri' => '', 'cal_object' => ''], ['id' => $room['id']]);
		});
		return true;
	}

	public function delete(array $room): void {
		$this->hush($room);
		$this->notifier->withdraw($room);
		$this->notifier->withdraw($room, 'invite');
		$this->notifier->withdraw($room, 'chat');
		$this->notifier->withdraw($room, 'raven');
		$this->notifier->withdraw($room, 'horn');
		$this->db->transaction(function () use ($room): void {
			foreach (Db::ROOM_TABLES as $t) {
				$this->db->delete($t, ['room_id' => $room['id']]);
			}
			$this->db->delete('rtv_rooms', ['id' => $room['id']]);
		});
		$this->pictures->drop($room);
	}
}
