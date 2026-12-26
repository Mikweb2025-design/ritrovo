<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Service;

use OCA\RoundTable\Exception\Refused;

/**
 * The well. Everybody says in secret how likely something is; the coins rise on the day it shows.
 * A well is a message whose `wants` is OPEN; until it is told, only who has thrown a coin leaves the server.
 */
class WellService {
	public const OPEN = 2;
	/** A coin may be changed for this long, then it has sunk. */
	private const SINKS = 3600;

	public function __construct(
		private Db $db,
		private ChatService $chat,
		private Notifier $notifier,
	) {
	}

	public function dig(array $room, Actor $me, string $body, int $due, int $moment, int $thread): int {
		$body = RoomService::clean($body, 500);
		if ($body === '') {
			throw new Refused('empty', 400);
		}
		$this->day($due);
		if ($moment > 0 && $this->db->one('rtv_moments', ['id' => $moment, 'room_id' => $room['id']]) === null) {
			$moment = 0;
		}
		$id = $this->chat->say($room, $me, 'text', $body, ['well' => ['due' => $due, 'moment' => $moment]], 0, $thread);
		$this->db->update('rtv_messages', ['wants' => self::OPEN, 'expires_at' => 0], ['id' => $id]); // it has to be there on its day
		$root = $thread > 0 ? ($this->db->one('rtv_messages', ['id' => $id])['thread_id'] ?? 0) : 0;
		if ($root > 0) {
			$this->db->update('rtv_messages', ['expires_at' => 0], ['id' => $root]); // and so does what it hangs on
		}
		$this->rise($room, $id, $due);
		$this->db->bump($room['id']);
		return $id;
	}

	public function throw(array $room, Actor $me, array $m, int $pct, string $why): void {
		if ($pct < 0 || $pct > 100) {
			throw new Refused('empty', 400);
		}
		if (!$me->isMember() && $this->db->one('rtv_guests', ['room_id' => $room['id'], 'actor' => $me->id]) === null) {
			throw new Refused('well_known', 403); // with the open link somebody could come back as somebody else
		}
		$well = $this->open($m);
		if ($well['due'] <= time()) {
			throw new Refused('well_over', 409);
		}
		$this->db->transaction(function () use ($room, $me, $m, $pct, $why): void {
			$this->hold($m);
			$who = ['message_id' => $m['id'], 'actor' => $me->id];
			$coin = ['pct' => $pct, 'why' => RoomService::clean($why, 300), 'actor_name' => mb_substr($me->name, 0, 128)];
			if ($this->db->insertNew('rtv_coins', $who + $coin + ['room_id' => $room['id'], 'created_at' => time()])) {
				return;
			}
			$old = $this->db->one('rtv_coins', $who);
			if ($old === null || $old['created_at'] < time() - self::SINKS) {
				throw new Refused('well_sunk', 409);
			}
			$this->db->update('rtv_coins', $coin, ['id' => $old['id']]);
		});
		$this->db->touch($m['id']);
		$this->stir($room);
	}

	/** It has shown. Whoever told it, or somebody who looks after the room, may put a mistake right. */
	public function tell(array $room, Actor $me, array $m, bool $came): void {
		$meta = json_decode($m['meta'], true) ?: [];
		$well = $meta['well'] ?? null;
		if ($well === null || $m['deleted']) {
			throw new Refused('not_found', 404);
		}
		if ($m['wants'] !== self::OPEN && ($well['by'] ?? '') !== $me->id && !($me->isModerator() && $room['kind'] !== 'direct')) {
			throw new Refused('well_over', 409);
		}
		$meta['well'] = ['came' => $came, 'by' => $me->id, 'told' => $well['told'] ?? time()] + $well;
		$this->db->transaction(function () use ($m, $meta, $room): void {
			if ($m['wants'] === self::OPEN) {
				$this->hold($m);
			}
			$this->db->update('rtv_messages', ['wants' => 0, 'meta' => json_encode($meta, JSON_THROW_ON_ERROR), 'expires_at' => $room['expire'] > 0 ? time() + $room['expire'] : 0], ['id' => $m['id']]);
		});
		$this->db->delete('rtv_later', ['message_id' => $m['id'], 'body' => 'rise']);
		$this->notifier->withdraw($room, 'well', (string)$m['id']);
		$this->db->touch($m['id']);
		$this->stir($room);
	}

	/** Not decided yet: the coins stay down for a while longer. */
	public function wait(array $room, Actor $me, array $m, int $due): void {
		$well = $this->open($m);
		if ($m['actor'] !== $me->id && $well['due'] > time() && !($me->isModerator() && $room['kind'] !== 'direct')) {
			throw new Refused('not_yours');
		}
		$this->day($due);
		$this->db->transaction(function () use ($room, $m, $due): void {
			$this->hold($m);
			$meta = json_decode($this->db->one('rtv_messages', ['id' => $m['id']])['meta'] ?? '', true) ?: [];
			$meta['well']['due'] = $due;
			$this->db->update('rtv_messages', ['meta' => json_encode($meta, JSON_THROW_ON_ERROR)], ['id' => $m['id']]);
			$this->db->delete('rtv_later', ['message_id' => $m['id'], 'body' => 'rise']);
			$this->rise($room, $m['id'], $due); // in here, or two who say so at once leave two bells
		});
		$this->notifier->withdraw($room, 'well', (string)$m['id']);
		$this->db->touch($m['id']);
		$this->stir($room);
	}

	/** One's own coin; nobody else can ask for it. */
	public function mine(Actor $me, array $m): ?array {
		$c = $this->db->one('rtv_coins', ['message_id' => $m['id'], 'actor' => $me->id]);
		return $c === null ? null : ['pct' => $c['pct'], 'why' => $c['why'], 'until' => $c['created_at'] + self::SINKS];
	}

	/** Every well of a room, and how well one's own feeling has served. */
	public function all(array $room, Actor $me): array {
		$rows = array_values(array_filter($this->db->all('rtv_messages', ['id' => array_values(array_unique(array_column($this->db->all('rtv_coins', ['room_id' => $room['id']], 'id', true, 3000), 'message_id')))], 'id', true), fn ($m) => !$m['deleted']));
		$told = [];
		foreach ($rows as $m) {
			$w = (json_decode($m['meta'], true) ?: [])['well'] ?? null;
			if ($w !== null && isset($w['came'])) {
				$told[$m['id']] = (bool)$w['came'];
			}
		}
		$sure = $right = $n = 0;
		foreach ($this->db->all('rtv_coins', ['message_id' => array_keys($told), 'actor' => $me->id]) as $c) {
			$n++;
			if ($c['pct'] >= 75 || $c['pct'] <= 25) {
				$sure++;
				$right += ($c['pct'] >= 75) === $told[$c['message_id']] ? 1 : 0;
			}
		}
		return ['told' => $n, 'sure' => $sure, 'right' => $right];
	}

	private function day(int $due): void {
		if ($due < time() + 60 || $due > time() + 5 * 366 * 86400) {
			throw new Refused('bad_time', 400);
		}
	}

	private function open(array $m): array {
		$well = (json_decode($m['meta'], true) ?: [])['well'] ?? null;
		if ($well === null || $m['deleted'] || $m['wants'] !== self::OPEN) {
			throw new Refused('well_over', 409);
		}
		return $well;
	}

	/** One after the other; some databases do not count a row that stays the same. */
	private function hold(array $m): void {
		if ($this->db->update('rtv_messages', ['wants' => self::OPEN], ['id' => $m['id'], 'wants' => self::OPEN]) === 0
			&& $this->db->one('rtv_messages', ['id' => $m['id'], 'wants' => self::OPEN]) === null) {
			throw new Refused('well_over', 409);
		}
	}

	private function rise(array $room, int $id, int $due): void {
		$this->db->insert('rtv_later', ['room_id' => $room['id'], 'thread_id' => 0, 'uid' => '-', 'body' => 'rise', 'at' => $due, 'message_id' => $id]);
	}

	private function stir(array $room): void {
		$this->db->bump($room['id']);
		$this->chat->wave($room, array_column($this->db->all('rtv_members', ['room_id' => $room['id']]), 'uid'));
	}
}
