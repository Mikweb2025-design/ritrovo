<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Service;

use OCA\RoundTable\Exception\Refused;

/** What was promised in earlier meetings hangs in the hall as banners, until it is done, put off or dropped. */
class QuestService {
	private const MOST = 12;

	public function __construct(
		private Db $db,
		private RiteService $rites,
		private RoomService $rooms,
		private MeetingService $meetings,
		private CalendarService $calendar,
	) {
	}

	/** @return list<array<string,mixed>> */
	private function open(array $room, int $callId): array {
		return array_values(array_filter($this->db->all('rtv_moments', ['room_id' => $room['id'], 'kind' => 'task', 'fate' => '', 'replaced_by' => 0], 'id', true, 200), fn ($m) => $m['call_id'] !== $callId));
	}

	public function waiting(array $room, ?array $call): int {
		if ($call === null) {
			return 0;
		}
		$open = ['room_id' => $room['id'], 'kind' => 'task', 'fate' => '', 'replaced_by' => 0];
		return min(200, $this->db->count('rtv_moments', $open) - $this->db->count('rtv_moments', $open + ['call_id' => $call['id']]));
	}

	public function show(array $room, array $call, Actor $me, bool $on): void {
		$this->rites->seated($room, $me);
		if ($on) {
			if ((string)($call['grps'] ?? '') !== '') {
				throw new Refused('not_now', 409);
			}
			foreach (array_slice($this->open($room, $call['id']), 0, self::MOST) as $m) {
				// Ticked off in the task list in the meantime: nobody has to say it twice.
				if ($m['task_uri'] !== '' && $m['assignee'] !== '' && $this->calendar->taskDone($m['assignee'], $m['task_uri']) > $m['fate_at']) {
					$this->db->update('rtv_moments', ['fate' => 'done', 'fate_at' => time(), 'fate_by' => $this->rooms->name($m['assignee'])], ['id' => $m['id'], 'fate' => '']);
				}
			}
		}
		if ($this->db->update('rtv_calls', ['quests' => $on ? time() : 0], ['id' => $call['id'], 'ended_at' => 0] + ($on ? ['quests' => 0] : [])) === 1) {
			$this->db->bump($room['id']);
		}
	}

	private static function may(array $m, Actor $me): bool {
		return $me->isMember() && ($m['assignee'] === '' || $m['assignee'] === $me->uid || $me->isModerator());
	}

	/** `$what`: done, dropped, open (again), later (with a day) or mine. */
	public function fate(array $room, array $call, Actor $me, int $id, string $what, string $due): void {
		$this->rites->seated($room, $me);
		$m = $this->db->one('rtv_moments', ['id' => $id, 'room_id' => $room['id'], 'kind' => 'task']) ?? throw new Refused('not_found', 404);
		if (!self::may($m, $me)) {
			throw new Refused('not_allowed', 403);
		}
		$own = $m['task_uri'] !== '' && $m['assignee'] === $me->uid; // nobody writes into the task list of somebody else
		$by = ['fate_at' => time(), 'fate_by' => $me->name];
		if ($what === 'later') {
			if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $due, $d) || !checkdate((int)$d[2], (int)$d[3], (int)$d[1]) || $due < gmdate('Y-m-d', time() - 86400) || $due > gmdate('Y-m-d', time() + 5 * 366 * 86400)) {
				throw new Refused('bad_moment', 400);
			}
			$this->db->update('rtv_moments', ['due' => $due, 'fate' => ''] + $by, ['id' => $id]);
			if ($own) {
				$this->calendar->changeTask((string)$me->uid, $m['task_uri'], false, $due);
			}
		} elseif ($what === 'mine' && $m['assignee'] === '') {
			if ($this->db->update('rtv_moments', ['assignee' => $me->uid, 'task_uri' => ''] + $by, ['id' => $id, 'assignee' => '']) !== 1) {
				throw new Refused('not_now', 409);
			}
			$this->meetings->takeTask(['assignee' => $me->uid, 'task_uri' => ''] + $m, $room, (string)$me->uid);
		} elseif (in_array($what, ['done', 'dropped', 'open'], true)) {
			$this->db->update('rtv_moments', ['fate' => $what === 'open' ? '' : $what] + $by, ['id' => $id]);
			if ($own && $what !== 'dropped') {
				$this->calendar->changeTask((string)$me->uid, $m['task_uri'], $what === 'done', '');
			}
		} else {
			throw new Refused('bad_moment', 400);
		}
		$this->db->bump($room['id']);
	}

	/** Everything that hangs in the hall while it is open: what is still to do, and what was settled since. */
	public function view(array $room, array $call, Actor $me): ?array {
		if ($call['quests'] === 0) {
			return null;
		}
		$new = $this->db->all('rtv_moments', ['room_id' => $room['id'], 'kind' => 'task', 'replaced_by' => 0, 'fate_at' => ['>', $call['started_at'] - 1]], 'id', true, 200);
		// Asked for by themselves, so that an old promise does not hide behind many newer ones that are settled.
		$all = array_values(array_filter(array_column([...$this->open($room, $call['id']), ...$new], null, 'id'), fn ($m) => $m['call_id'] !== $call['id']));
		// More than fit on the wall: what is still to do comes first, but whatever was settled just now may shine for a moment.
		$rank = fn ($m) => $m['fate'] === '' ? 1 : ($m['fate_at'] > time() - 10 ? 0 : 2);
		usort($all, fn ($a, $b) => $rank($a) <=> $rank($b) ?: $b['id'] <=> $a['id']);
		$all = array_slice($all, 0, self::MOST);
		usort($all, fn ($a, $b) => $b['id'] <=> $a['id']);
		return array_map(fn ($m) => ['id' => $m['id'], 'body' => $m['body'], 'who' => $m['assignee'], 'whoName' => $m['assignee'] !== '' ? $this->rooms->name($m['assignee']) : '', 'due' => $m['due'], 'at' => $m['created_at'],
			'fate' => (string)$m['fate'], 'moved' => $m['fate'] === '' && $m['fate_at'] >= $call['started_at'], 'may' => self::may($m, $me)], $all);
	}
}
