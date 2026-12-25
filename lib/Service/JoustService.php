<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Service;

use OCA\RoundTable\Exception\Refused;

/**
 * Two proposals ride against each other. First everybody takes a side in secret and may say why. Then all read the reasons,
 * without names, and choose once more. Nobody sees a number before the end, so nobody follows the crowd; what shows in the end is also how many were convinced.
 */
class JoustService {
	/** Whoever only reloads the page is back within this time; so long nothing goes on without them. */
	private const GRACE = 25;

	public function __construct(
		private Db $db,
		private RiteService $rites,
	) {
	}

	private function running(array $call, int $id): array {
		$j = $id > 0 && $call['jousting'] === $id ? $this->db->one('rtv_jousts', ['id' => $id, 'call_id' => $call['id']]) : null;
		return $j !== null && $j['state'] !== 'done' ? $j : throw new Refused('not_now', 409);
	}

	public function open(array $room, array $call, Actor $me, string $a, string $b): int {
		$table = $this->rites->seated($room, $me);
		$a = RoomService::clean($a, 160);
		$b = RoomService::clean($b, 160);
		if ($a === '' || $b === '' || mb_strtolower($a) === mb_strtolower($b)) {
			throw new Refused('two_sides', 400);
		}
		if ((string)($call['grps'] ?? '') !== '') {
			throw new Refused('not_now', 409);
		}
		if (count($table) < 2) {
			throw new Refused('joust_alone', 409);
		}
		$id = $this->db->insert('rtv_jousts', ['room_id' => $room['id'], 'call_id' => $call['id'], 'state' => 'first', 'side_a' => $a, 'side_b' => $b, 'actor' => $me->id, 'actor_name' => $me->name, 'created_at' => time(), 'ended_at' => 0, 'crowd' => count($table), 'short_at' => 0, 'turn' => 0]);
		if ($this->db->update('rtv_calls', ['jousting' => $id], ['id' => $call['id'], 'jousting' => 0, 'ended_at' => 0]) !== 1) {
			$this->db->delete('rtv_jousts', ['id' => $id]);
			throw new Refused('joust_running', 409);
		}
		$this->db->bump($room['id']);
		return $id;
	}

	/** `$state` is the round this person sees; a click that arrives late never counts for the next one. */
	public function pick(array $room, array $call, Actor $me, int $id, string $state, int $side, string $why): void {
		$this->rites->seated($room, $me);
		$j = $this->running($call, $id);
		if ($j['state'] !== $state || !in_array($side, [1, 2], true)) {
			throw new Refused('not_now', 409);
		}
		$who = ['joust_id' => $id, 'actor' => $me->id];
		$why = $state === 'first' ? RoomService::clean($why, 240) : '';
		$set = ($state === 'first' ? ['before_side' => $side, 'why' => $why] : ['after_side' => $side]) + ['at' => time()];
		$this->db->transaction(function () use ($id, $state, $who, $set, $room): void {
			// Holds the round open while the choice is written, so that none slips in after it was counted.
			if ($this->db->update('rtv_jousts', ['turn' => random_int(1, 2000000000)], ['id' => $id, 'state' => $state]) !== 1) {
				throw new Refused('not_now', 409);
			}
			if ($this->db->one('rtv_lances', $who) === null) {
				$this->db->insert('rtv_lances', $who + $set + ['room_id' => $room['id']]);
			} else {
				$this->db->update('rtv_lances', $set, $who);
			}
		});
		$this->settle($room, $call);
		$this->db->bump($room['id']);
	}

	/** Whoever called for it, and moderators. When that one has gone, anybody at the table: otherwise it would stand there until the call ends. */
	private function leads(array $room, array $j, Actor $me): bool {
		if ($j['actor'] === $me->id || $me->isModerator()) {
			return true;
		}
		$table = $this->rites->table($room);
		return isset($table[$me->id]) && !isset($table[$j['actor']]);
	}

	/** Goes on although somebody has not chosen. For whoever called for it, and for moderators. */
	public function next(array $room, array $call, Actor $me, int $id, string $state): void {
		$this->rites->seated($room, $me);
		$j = $this->running($call, $id);
		if ($j['state'] !== $state) {
			throw new Refused('not_now', 409);
		}
		if (!$this->leads($room, $j, $me)) {
			throw new Refused('not_allowed', 403);
		}
		if (!array_filter($this->db->all('rtv_lances', ['joust_id' => $id]), fn ($l) => $l['before_side'] > 0 || $l['after_side'] > 0)) {
			throw new Refused('nobody_chose', 409);
		}
		$this->forward($room, $call, $j);
	}

	public function drop(array $room, array $call, Actor $me, int $id): void {
		$this->rites->seated($room, $me);
		$j = $this->running($call, $id);
		if (!$this->leads($room, $j, $me)) {
			throw new Refused('not_allowed', 403);
		}
		if ($this->db->update('rtv_calls', ['jousting' => 0], ['id' => $call['id'], 'jousting' => $id]) === 1) {
			$this->db->delete('rtv_lances', ['joust_id' => $id]);
			$this->db->delete('rtv_jousts', ['id' => $id]);
			$this->db->bump($room['id']);
		}
	}

	private function forward(array $room, array $call, array $j): void {
		$to = $j['state'] === 'first' ? 'second' : 'done';
		$this->db->transaction(function () use ($room, $call, $j, $to): void {
			if ($this->db->update('rtv_jousts', ['state' => $to] + ($to === 'done' ? ['ended_at' => time()] : []), ['id' => $j['id'], 'state' => $j['state']]) !== 1) {
				return;
			}
			if ($to === 'done') {
				if ($this->db->update('rtv_calls', ['jousting' => 0], ['id' => $call['id'], 'jousting' => $j['id'], 'ended_at' => 0]) !== 1) {
					throw new Refused('not_now', 409);
				}
				$table = $this->rites->table($room);
				foreach ($this->db->all('rtv_lances', ['joust_id' => $j['id']]) as $l) {
					// A visitor who reloads comes back as somebody new; only the one at the table counts. And from now on nobody can tell who chose what.
					$this->db->update('rtv_lances', ['away' => (int)(str_starts_with($l['actor'], 'guest:') && !isset($table[$l['actor']])), 'actor' => 'x' . bin2hex(random_bytes(12)), 'at' => 0], ['id' => $l['id']]);
				}
			}
			$this->db->bump($room['id']);
		});
	}

	/** Goes on by itself once everybody at the table has chosen; also when the last one missing has left. */
	public function settle(array $room, ?array $call): void {
		if ($call === null || $call['jousting'] === 0) {
			return;
		}
		$j = $this->db->one('rtv_jousts', ['id' => $call['jousting']]);
		if ($j === null || $j['state'] === 'done') {
			return;
		}
		$side = $j['state'] === 'first' ? 'before_side' : 'after_side';
		$chose = array_column(array_filter($this->db->all('rtv_lances', ['joust_id' => $j['id']]), fn ($l) => $l[$side] > 0), 'id', 'actor');
		$table = $this->rites->table($room);
		$n = count($table);
		if ($n < $j['crowd']) {
			if ($j['short_at'] === 0) {
				$this->db->update('rtv_jousts', ['short_at' => time()], ['id' => $j['id'], 'short_at' => 0]);
				return;
			}
			if ($j['short_at'] > time() - self::GRACE) {
				return;
			}
		}
		if ($n !== $j['crowd'] || $j['short_at'] > 0) {
			$this->db->update('rtv_jousts', ['crowd' => $n, 'short_at' => 0], ['id' => $j['id']]);
		}
		if ($n > 1 && !array_diff_key($table, $chose)) {
			$this->forward($room, $call, $j);
		}
	}

	/** @return array{before:array{int,int},after:array{int,int},moved:int,winner:int} */
	public static function count(array $lances): array {
		$before = $after = [0, 0];
		$moved = 0;
		foreach ($lances as $l) {
			if (($l['away'] ?? 0) > 0) {
				continue;
			}
			$last = $l['after_side'] ?: $l['before_side']; // who did not choose again stays where they were
			if ($l['before_side'] > 0) {
				$before[$l['before_side'] - 1]++;
			}
			if ($last > 0) {
				$after[$last - 1]++;
			}
			$moved += (int)($l['before_side'] > 0 && $last !== $l['before_side']);
		}
		return ['before' => $before, 'after' => $after, 'moved' => $moved, 'winner' => $after[0] === $after[1] ? 0 : ($after[0] > $after[1] ? 1 : 2)];
	}

	/** The running one, or the last one of this call. */
	public function view(array $room, array $call, Actor $me): ?array {
		$j = $call['jousting'] > 0 ? $this->db->one('rtv_jousts', ['id' => $call['jousting']]) : $this->db->one('rtv_jousts', ['room_id' => $room['id'], 'call_id' => $call['id'], 'state' => 'done'], 'id', true);
		if ($j === null) {
			return null;
		}
		$lances = $this->db->all('rtv_lances', ['joust_id' => $j['id']]);
		$mine = array_values(array_filter($lances, fn ($l) => $l['actor'] === $me->id))[0] ?? null;
		$side = $j['state'] === 'first' ? 'before_side' : 'after_side';
		$table = $j['state'] === 'done' ? [] : $this->rites->table($room);
		$whys = $j['state'] === 'first' ? [] : array_map(fn ($l) => ['side' => $l['before_side'], 'why' => (string)$l['why']], array_filter($lances, fn ($l) => (string)$l['why'] !== '' && $l['before_side'] > 0));
		// In the order of the words, so that the order tells nobody who wrote what.
		usort($whys, fn ($x, $y) => strcmp($x['why'], $y['why']));
		return ['id' => $j['id'], 'state' => $j['state'], 'a' => (string)$j['side_a'], 'b' => (string)$j['side_b'], 'by' => (string)$j['actor_name'], 'mayGo' => $j['state'] !== 'done' && $this->leads($room, $j, $me),
			'first' => $mine['before_side'] ?? 0, 'second' => $mine['after_side'] ?? 0, 'why' => (string)($mine['why'] ?? ''), 'whys' => $whys,
			'chose' => count(array_filter($lances, fn ($l) => $l[$side] > 0 && isset($table[$l['actor']]))), 'of' => count($table),
			'end' => $j['state'] === 'done' ? self::count($lances) : null];
	}
}
