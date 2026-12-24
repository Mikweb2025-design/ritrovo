<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Service;

use OCA\RoundTable\Exception\Refused;

/** Somebody is needed at the table: they are told why, and the others see whether and when they come. */
class HornService {
	private const REST = 60;

	public function __construct(
		private Db $db,
		private RoomService $rooms,
		private Notifier $notifier,
		private CastService $cast,
	) {
	}

	/** @return array<string,mixed> who is in the call and not only watching, by id */
	private function present(array $room): array {
		return array_column($this->cast->stage($room, $this->db->all('rtv_sessions', ['room_id' => $room['id'], 'in_call' => 1])), 'id', 'actor');
	}

	public function blow(array $room, array $call, Actor $me, string $uid, string $why): void {
		$here = $this->present($room);
		if (!isset($here[$me->id])) {
			throw new Refused('not_now', 409);
		}
		if (isset($here[$uid]) || !in_array($uid, $this->rooms->memberIds($room), true)) {
			throw new Refused('not_found', 404);
		}
		$why = RoomService::clean($why, 160);
		$row = ['actor' => $me->id, 'why' => $why, 'at' => time(), 'reply' => -1, 'reply_at' => 0];
		// Nobody is rung twice within a minute, whoever asks.
		if (!$this->db->insertNew('rtv_horns', $row + ['room_id' => $room['id'], 'call_id' => $call['id'], 'uid' => $uid])
			&& $this->db->update('rtv_horns', $row, ['call_id' => $call['id'], 'uid' => $uid, 'at' => ['<', time() - self::REST]]) !== 1) {
			throw new Refused('horn_rest', 409);
		}
		$this->notifier->withdraw($room, 'horn', '', $uid);
		$this->notifier->send([$uid], 'horn', $room, ['by' => $me->uid ?? '', 'byName' => $me->name, 'why' => $why], 'horn');
		$this->db->bump($room['id']);
	}

	/** 0: not now. Otherwise the minutes until they are there. */
	public function answer(array $room, array $call, string $uid, int $minutes): void {
		if ($this->db->update('rtv_horns', ['reply' => max(0, min(30, $minutes)), 'reply_at' => time()], ['call_id' => $call['id'], 'uid' => $uid]) !== 1) {
			throw new Refused('not_now', 409);
		}
		$this->notifier->withdraw($room, 'horn', '', $uid); // answered: it must not ring again on the next page
		$this->db->bump($room['id']);
	}

	/** @return list<array<string,mixed>> */
	public function view(array $room, array $call): array {
		$horns = $this->db->all('rtv_horns', ['call_id' => $call['id']], 'at');
		$here = $horns ? $this->present($room) : [];
		return array_values(array_map(fn ($h) => ['uid' => $h['uid'], 'name' => $this->rooms->name($h['uid']), 'why' => (string)$h['why'], 'at' => $h['at'], 'reply' => $h['reply'], 'replyAt' => $h['reply_at']],
			array_filter($horns, fn ($h) => !isset($here[$h['uid']]))));
	}
}
