<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Service;

use OCA\RoundTable\Exception\Refused;

/**
 * Splits a running call into groups and brings them back together. The media server only lets a browser
 * into the group its session belongs to, so groups can not hear each other.
 */
class GroupService {
	public const MOST = 20;

	public function __construct(
		private Db $db,
		private RoomService $rooms,
	) {
	}

	/** @return array{n:int,ends:int,task:string,free:bool,who:array<string,int>,res:array<string,array{body:string,name:string}>,help:list<int>}|null */
	public function read(?array $call): ?array {
		$g = $call !== null && !empty($call['grps']) ? json_decode((string)$call['grps'], true) : null;
		return is_array($g) && ($g['n'] ?? 0) > 0 ? $g : null;
	}

	/** Two groups may save in the same moment, so a change is only written over the state it was made from. */
	private function change(array $room, int $callId, \Closure $edit): void {
		for ($i = 0; $i < 12; $i++) {
			$call = $this->db->one('rtv_calls', ['id' => $callId, 'ended_at' => 0]);
			$g = $edit($this->read($call) ?? throw new Refused('not_found', 404));
			$new = json_encode($g, JSON_THROW_ON_ERROR);
			if ($new === $call['grps'] || $this->db->update('rtv_calls', ['grps' => $new], ['id' => $callId, 'grps' => $call['grps']]) === 1) {
				$this->db->bump($room['id']);
				return;
			}
			usleep(random_int(2000, 20000));
		}
		throw new Refused('busy', 409);
	}

	public function open(array $room, Actor $actor, array $call, int $n, int $minutes, string $task, bool $free): void {
		if ($this->read($call) !== null) {
			throw new Refused('groups_running', 409);
		}
		if ($call['mirror'] > 0) {
			throw new Refused('mirror_here', 409);
		}
		$here = array_values(array_filter($this->rooms->sessions($room), fn ($s) => $s['in_call'] === 1 && $s['admitted'] === 1));
		$n = max(2, min(self::MOST, $n));
		$g = ['n' => $n, 'ends' => $minutes > 0 ? time() + 60 * min(240, $minutes) : 0, 'task' => RoomService::clean($task, 300), 'free' => $free, 'who' => [], 'res' => [], 'help' => []];
		if (!$free) {
			// One person with two windows stays in one group.
			$people = array_values(array_unique(array_column($here, 'actor')));
			for ($i = count($people) - 1; $i > 0; $i--) {
				$j = random_int(0, $i);
				[$people[$i], $people[$j]] = [$people[$j], $people[$i]];
			}
			foreach ($people as $i => $who) {
				$g['who'][$who] = $i % $n + 1;
			}
		}
		$this->db->transaction(function () use ($call, $here, $g): void {
			// Held first, then looked at again: two who open groups at once would mix two ways of sharing out.
			$this->db->update('rtv_calls', ['ended_at' => 0], ['id' => $call['id'], 'ended_at' => 0]);
			$now = $this->db->one('rtv_calls', ['id' => $call['id'], 'ended_at' => 0]) ?? throw new Refused('not_found', 404);
			if ($now['mirror'] > 0) {
				throw new Refused('mirror_here', 409);
			}
			if ($this->read($now) !== null) {
				throw new Refused('groups_running', 409);
			}
			$this->db->update('rtv_calls', ['grps' => json_encode($g, JSON_THROW_ON_ERROR)], ['id' => $call['id']]);
			foreach ($here as $s) {
				$this->db->update('rtv_sessions', ['grp' => $g['who'][$s['actor']] ?? 0], ['id' => $s['id']]);
			}
		});
		$this->rooms->system($room, $actor, 'groups_on', ['n' => $n]);
		$this->db->bump($room['id']);
	}

	/** Moderators place anybody, everybody else only themselves and only where that was allowed. */
	public function move(array $room, Actor $actor, array $call, string $sid, int $to): void {
		$s = $this->db->one('rtv_sessions', ['sid' => $sid, 'room_id' => $room['id'], 'in_call' => 1]) ?? throw new Refused('not_found', 404);
		$this->change($room, $call['id'], function (array $g) use ($actor, $s, &$to): array {
			if (!$actor->isModerator() && ($s['actor'] !== $actor->id || !$g['free'])) {
				throw new Refused('moderators_only');
			}
			$to = max(0, min($g['n'], $to));
			$g['who'][$s['actor']] = $to;
			if ($actor->isModerator() && $s['actor'] === $actor->id) {
				$g['help'] = array_values(array_diff($g['help'], [$to]));
			}
			return $g;
		});
		$this->db->update('rtv_sessions', ['grp' => $to], ['room_id' => $room['id'], 'actor' => $s['actor']]);
		// The groups were closed in this very moment: nobody stays behind in one that is gone.
		if ($this->read($this->db->one('rtv_calls', ['id' => $call['id']])) === null) {
			$this->db->update('rtv_sessions', ['grp' => 0], ['room_id' => $room['id']]);
		}
		$this->db->bump($room['id']);
	}

	private function own(Actor $actor, array $g): int {
		$n = $actor->session['grp'] ?? 0;
		return $n > 0 && $n <= $g['n'] ? $n : throw new Refused('not_found', 404);
	}

	public function result(array $room, Actor $actor, array $call, string $body): void {
		$this->change($room, $call['id'], function (array $g) use ($actor, $body): array {
			$g['res'][(string)$this->own($actor, $g)] = ['body' => RoomService::clean($body, 1000), 'name' => $actor->name];
			return $g;
		});
	}

	public function help(array $room, Actor $actor, array $call, bool $on): void {
		$this->change($room, $call['id'], function (array $g) use ($actor, $on): array {
			$n = $this->own($actor, $g);
			$g['help'] = array_values(array_unique($on ? [...$g['help'], $n] : array_diff($g['help'], [$n])));
			return $g;
		});
	}

	/** Who comes back after a lost connection finds the own group again. */
	public function place(array $room, array $session, array $call): void {
		$g = $this->read($call);
		$n = $g['who'][$session['actor']] ?? 0;
		if ($n !== $session['grp']) {
			$this->db->update('rtv_sessions', ['grp' => $n], ['id' => $session['id']]);
		}
	}

	public function tick(array $room, ?array $call): void {
		$g = $this->read($call);
		if ($g !== null && $g['ends'] > 0 && $g['ends'] <= time()) {
			$this->close($room, $call);
		}
	}

	/** Everybody back to one table, each group with what it found. */
	public function close(array $room, array $call): void {
		do { // a result saved in this very moment still counts
			$call = $this->db->one('rtv_calls', ['id' => $call['id']]);
			$g = $this->read($call);
			if ($g === null) {
				return;
			}
		} while ($this->db->update('rtv_calls', ['grps' => ''], ['id' => $call['id'], 'grps' => $call['grps']]) !== 1);
		$this->db->update('rtv_sessions', ['grp' => 0], ['room_id' => $room['id']]);
		ksort($g['res']);
		foreach ($g['res'] as $n => $r) {
			if ($r['body'] !== '') {
				$point = $this->db->one('rtv_points', ['room_id' => $room['id'], 'state' => 'active']);
				$this->db->insert('rtv_moments', ['room_id' => $room['id'], 'call_id' => $call['id'], 'point_id' => $point['id'] ?? 0, 'kind' => 'note', 'body' => '#' . $n . ': ' . $r['body'],
					'assignee' => '', 'due' => '', 'actor' => '', 'actor_name' => $r['name'], 'created_at' => time(), 'task_uri' => '']);
			}
		}
		$this->db->bump($room['id']);
	}

	/** What the browsers see. */
	public function view(?array $call): ?array {
		$g = $this->read($call);
		return $g === null ? null : ['count' => $g['n'], 'endsAt' => $g['ends'], 'task' => $g['task'], 'free' => $g['free'], 'help' => $g['help'],
			'results' => array_map(fn ($k, $r) => ['group' => (int)$k, 'body' => $r['body'], 'name' => $r['name']], array_keys($g['res']), array_values($g['res']))];
	}
}
