<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Service;

use OCA\RoundTable\AppInfo\Application;
use OCA\RoundTable\Exception\Refused;
use OCP\Collaboration\Collaborators\ISearch;
use OCP\IUserManager;
use OCP\Security\ISecureRandom;
use OCP\Share\IShare;
use OCP\UserStatus\IManager as IStatus;
use Psr\Container\ContainerInterface;

/** Everything a conversation can do beyond a single room: the list, direct messages, who is told what, messages for later. */
class ChatService {
	public function __construct(
		private Db $db,
		private RoomService $rooms,
		private Notifier $notifier,
		private IUserManager $users,
		private ISecureRandom $random,
		private IStatus $status,
		private ContainerInterface $box,
		private ISearch $search,
	) {
	}

	/** The one conversation between two people, or somebody's notes to themselves. */
	public function direct(string $uid, string $other): array {
		$u = $this->users->get($other) ?? throw new Refused('not_found', 404);
		$other = $u->getUID();
		$both = array_values(array_unique([$uid, $other]));
		sort($both, SORT_STRING);
		$pair = hash('sha256', json_encode($both, JSON_THROW_ON_ERROR));
		if ($uid !== $other && $this->db->one('rtv_rooms', ['pair' => $pair]) === null && !$this->reachable($uid, $other)) {
			throw new Refused('not_found', 404);
		}
		$now = time();
		$token = $this->random->generate(12, RoomService::ALPHABET);
		$this->db->insertNew('rtv_rooms', ['token' => $token, 'name' => mb_substr(implode(' & ', array_map(fn ($x) => $this->rooms->name($x), $both)), 0, 200), 'about' => '', 'owner' => $uid,
			'kind' => 'direct', 'hue' => random_int(0, 5), 'guests' => 0, 'lobby' => 0, 'pass_hash' => '', 'starts_at' => 0, 'ends_at' => 0, 'planned_end' => 0, 'cal_uri' => '', 'cal_object' => '',
			'auto_shrink' => 0, 'state' => 'open', 'saved_min' => 0, 'rev' => 1, 'created_at' => $now, 'active_at' => $now, 'pair' => $pair]);
		$room = $this->db->one('rtv_rooms', ['pair' => $pair]) ?? throw new Refused('failed', 500);
		foreach ($both as $m) {
			$this->db->insertNew('rtv_members', ['room_id' => $room['id'], 'uid' => $m, 'role' => 'moderator', 'last_read' => 0, 'added_at' => $now]);
		}
		$this->db->update('rtv_members', ['hidden' => 0], ['room_id' => $room['id'], 'uid' => $uid]);
		return $room;
	}

	/** Only who may be found on this server, or already sits in the same room, can be written to. */
	private function reachable(string $uid, string $other): bool {
		[$res] = $this->search->search($other, [IShare::TYPE_USER], false, 25, 0);
		foreach ([...($res['exact']['users'] ?? []), ...($res['users'] ?? [])] as $u) {
			if ($u['value']['shareWith'] === $other) {
				return true;
			}
		}
		$rooms = fn (string $x) => array_column($this->db->all('rtv_members', ['uid' => $x]), 'room_id');
		return array_intersect($rooms($uid), $rooms($other)) !== [];
	}

	/** @return array{now:int,chats:list<array>,unread:int} */
	public function list(string $uid): array {
		$this->due();
		$mine = array_column($this->db->all('rtv_members', ['uid' => $uid]), null, 'room_id');
		$rows = $this->db->all('rtv_rooms', ['id' => array_keys($mine)], 'active_at', true, 300);
		$ids = array_column($rows, 'id');
		$last = $this->db->latest($ids);
		$unread = $this->db->unread($uid, $ids);
		$calls = array_column($this->db->all('rtv_calls', ['room_id' => $ids, 'ended_at' => 0]), null, 'room_id');
		$others = [];
		foreach ($this->db->all('rtv_members', ['room_id' => array_column(array_filter($rows, fn ($r) => $r['kind'] === 'direct'), 'id')]) as $m) {
			if ($m['uid'] !== $uid) {
				$others[$m['room_id']] = $m['uid'];
			}
		}
		$status = $this->presence(array_values(array_unique($others)));
		$out = [];
		foreach ($rows as $r) {
			$m = $last[$r['id']] ?? null;
			$me = $mine[$r['id']];
			// A planned meeting shows up here as soon as somebody writes something in it.
			// The same goes for a conversation somebody else opened without writing.
			if (($m === null && ($r['kind'] === 'meeting' || ($r['kind'] === 'direct' && $r['owner'] !== $uid))) || ($me['hidden'] > 0 && ($m['id'] ?? 0) <= $me['hidden'])) {
				continue;
			}
			$with = $others[$r['id']] ?? '';
			$out[] = ['token' => $r['token'], 'kind' => $r['kind'], 'hue' => $r['hue'], 'picture' => $r['picture'] ?? '', 'name' => $with !== '' ? $this->rooms->name($with) : $this->rooms->nameFor($r, $uid), 'with' => $with, 'self' => $r['kind'] === 'direct' && $with === '' && !empty($r['pair']),
				'status' => $status[$with] ?? null, 'unread' => $unread[$r['id']] ?? 0, 'notify' => $this->level($r, $me), 'fav' => $me['fav'] > 0, 'may' => in_array($me['role'], ['owner', 'moderator'], true), 'live' => isset($calls[$r['id']]),
				'at' => $m['created_at'] ?? $r['created_at'],
				'last' => $m === null ? null : ['id' => $m['id'], 'mine' => $m['actor'] === $uid, 'name' => str_starts_with($m['actor'], 'guest:') ? $m['actor_name'] : $this->rooms->name($m['actor']), 'kind' => $m['kind'], 'body' => mb_substr($m['body'], 0, 160), 'voice' => str_contains($m['meta'], '"voice"')]];
		}
		usort($out, fn ($a, $b) => $b['at'] <=> $a['at']);
		return ['now' => time(), 'chats' => $out, 'unread' => count(array_filter($out, fn ($c) => $c['unread'] > 0 && $c['notify'] !== 'none'))];
	}

	/** @param string[] $uids @return array<string,array{s:string,icon:string,text:string}> */
	public function presence(array $uids): array {
		$out = [];
		foreach ($uids ? $this->status->getUserStatuses(array_slice($uids, 0, 300)) : [] as $id => $s) {
			$out[(string)$id] = ['s' => $s->getStatus(), 'icon' => (string)$s->getIcon(), 'text' => (string)$s->getMessage()];
		}
		return $out;
	}

	/** What somebody wants to hear about: everything, only what is meant for them, or nothing. */
	public function level(array $room, array $member): string {
		return in_array($member['notify'], ['all', 'mention', 'none'], true) ? $member['notify'] : ($room['kind'] === 'direct' ? 'all' : 'mention');
	}

	/** Another picture that was sent together with this one, or, with its number, the very same. */
	public function sibling(array $room, Actor $me, string $album, ?int $n = null, int $not = 0): ?array {
		foreach ($this->db->all('rtv_messages', ['room_id' => $room['id'], 'actor' => $me->id, 'kind' => 'file'], 'id', true, 60) as $m) {
			$meta = json_decode($m['meta'], true) ?: [];
			if ((int)$m['id'] !== $not && !$m['deleted'] && ($meta['album'] ?? '') === $album && ($n === null || ($meta['n'] ?? 0) === $n)) {
				return $m;
			}
		}
		return null;
	}

	/** Says something in a room and tells those who are not looking. */
	public function say(array $room, Actor $me, string $kind, string $body, array $meta = [], int $replyTo = 0, int $thread = 0): int {
		if ($thread > 0) {
			$root = $this->db->one('rtv_messages', ['id' => $thread, 'room_id' => $room['id']]) ?? throw new Refused('not_found', 404);
			$thread = $root['thread_id'] ?: $root['id'];
		}
		$id = $this->rooms->post($room, $me, $kind, $body, $meta, $replyTo, $thread);
		if ($thread > 0) {
			$this->db->bump($room['id']); // the first message shows how many answered
		}
		if (isset($meta['album']) && $this->sibling($room, $me, $meta['album'], null, $id) !== null) {
			// Ten photos are one message, not ten calls for attention.
			$this->wave($room, array_column($this->db->all('rtv_members', ['room_id' => $room['id']]), 'uid'));
			return $id;
		}
		$this->tell($room, $me, $id, isset($meta['voice']) ? '🎤 ' . gmdate('i:s', (int)$meta['voice']) : ($kind === 'file' ? (str_starts_with((string)($meta['mime'] ?? ''), 'image/') ? '📷 ' : '📎 ') . $body : $body), $replyTo, $thread);
		return $id;
	}

	private function tell(array $room, Actor $me, int $id, string $text, int $replyTo, int $thread): void {
		$members = $this->db->all('rtv_members', ['room_id' => $room['id']]);
		$this->wave($room, array_column($members, 'uid'));
		$looking = [];
		foreach ($this->rooms->sessions($room) as $s) {
			if ((json_decode($s['live'], true)['here'] ?? false) && $s['seen_at'] > time() - 12) {
				$looking[$s['actor']] = true;
			}
		}
		$concerned = $thread > 0 ? array_column($this->db->all('rtv_messages', ['room_id' => $room['id'], 'thread_id' => $thread]), 'actor', 'actor') : [];
		foreach (array_filter([$thread, $replyTo]) as $m) {
			$concerned[$this->db->one('rtv_messages', ['id' => $m, 'room_id' => $room['id']])['actor'] ?? ''] = true;
		}
		$told = ['mention' => [], 'message' => []];
		$all = preg_match('/(^|\s)@(all|alle|tutti|everyone)\b/iu', $text) === 1;
		foreach ($members as $m) {
			$uid = $m['uid'];
			$level = $this->level($room, $m);
			if ($uid === $me->id || isset($looking[$uid]) || $level === 'none') {
				continue;
			}
			$named = str_contains($text, '@') && ($all || mb_stripos($text, '@' . $this->rooms->name($uid)) !== false || preg_match('/@' . preg_quote($uid, '/') . '\b/iu', $text));
			if ($named && $room['kind'] !== 'direct') {
				$told['mention'][] = $uid;
			} elseif ($level === 'all' || isset($concerned[$uid])) {
				$told['message'][] = $uid;
			}
		}
		$p = ['by' => $me->uid ?? '', 'byName' => $me->name, 'text' => mb_substr($text, 0, 300), 'direct' => $room['kind'] === 'direct', 'message' => $id, 'thread' => $thread];
		foreach ($told as $subject => $uids) {
			foreach ($uids as $uid) {
				$this->notifier->withdraw($room, 'chat', '', $uid); // one line for each conversation, always the newest
			}
			$this->notifier->send($uids, $subject, $room, $p, 'chat');
		}
	}

	/** Wakes the open windows of everybody at once where the server has the push helper; without it they ask every few seconds. */
	public function wave(array $room, array $uids): void {
		if (!interface_exists('OCA\NotifyPush\Queue\IQueue') || count($uids) > 200) {
			return;
		}
		try {
			$q = $this->box->get('OCA\NotifyPush\Queue\IQueue');
			foreach ($uids as $uid) {
				$q->push('notify_custom', ['user' => $uid, 'message' => Application::APP_ID, 'body' => ['room' => $room['token']]]);
			}
		} catch (\Throwable) {
			// it only makes things faster
		}
	}

	/** Tells the people who are in these rooms right now to look again; `from` is the window that did it and knows already. @param int[] $ids */
	public function ripple(array $ids, string $from = ''): void {
		if (!interface_exists('OCA\NotifyPush\Queue\IQueue')) {
			return;
		}
		try {
			$q = $this->box->get('OCA\NotifyPush\Queue\IQueue');
			foreach ($ids as $id) {
				$room = $this->db->one('rtv_rooms', ['id' => $id]);
				$in = $room === null ? [] : $this->rooms->sessions($room);
				$uids = array_unique(array_column(array_filter($in, fn ($s) => $s['admitted'] === 1 && !str_starts_with($s['actor'], 'guest:')), 'actor'));
				foreach (count($uids) > 100 ? [] : $uids as $uid) {
					$q->push('notify_custom', ['user' => $uid, 'message' => Application::APP_ID, 'body' => ['room' => $room['token'], 'in' => true, 'from' => $from]]);
				}
			}
		} catch (\Throwable) {
			// it only makes things faster
		}
	}

	/** Sends what was written for a time that has come. */
	public function due(): void {
		foreach ($this->db->all('rtv_later', ['at' => ['<', time() + 1]], 'at', false, 50) as $l) {
			if ($this->db->delete('rtv_later', ['id' => $l['id']]) === 0) {
				continue; // another request was faster
			}
			$room = $this->db->one('rtv_rooms', ['id' => $l['room_id']]);
			$m = $this->db->one('rtv_members', ['room_id' => $l['room_id'], 'uid' => $l['uid']]);
			if ($room !== null && $m !== null && $this->users->get($l['uid'])?->isEnabled()) {
				if ($l['thread_id'] > 0 && $this->db->one('rtv_messages', ['id' => $l['thread_id'], 'room_id' => $l['room_id']]) === null) {
					$l['thread_id'] = 0; // the thread is gone, the words are not
				}
				try {
					$this->say($room, new Actor($l['uid'], $this->rooms->name($l['uid']), $l['uid'], $m['role']), 'text', $l['body'], [], 0, $l['thread_id']);
				} catch (\Throwable) {
					unset($l['id']);
					$this->db->insert('rtv_later', ['at' => time() + 600] + $l);
				}
			}
		}
	}

	/** Messages with an end. */
	public function expire(): void {
		$rooms = [];
		foreach ($this->db->expired(time()) as $m) {
			$this->db->delete('rtv_reacts', ['message_id' => $m['id']]);
			$this->db->delete('rtv_stars', ['message_id' => $m['id']]);
			$this->db->delete('rtv_messages', ['id' => $m['id']]);
			$rooms[$m['room_id']] = true;
		}
		foreach (array_keys($rooms) as $id) {
			$this->db->bump($id);
			$room = $this->db->one('rtv_rooms', ['id' => $id]);
			if ($room !== null) {
				$this->notifier->withdraw($room, 'chat');
			}
		}
	}
}
