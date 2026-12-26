<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Listener;

use OCA\RoundTable\Service\Db;
use OCA\RoundTable\Service\RoomService;
use OCA\RoundTable\Service\SpeechService;
use OCP\EventDispatcher\Event;
use OCP\EventDispatcher\IEventListener;
use OCP\User\Events\UserDeletedEvent;

/** A deleted account leaves no memberships behind. Rooms pass to the next member, empty rooms go. */
class UserDeletedListener implements IEventListener {
	public function __construct(
		private Db $db,
		private RoomService $rooms,
		private SpeechService $speech,
	) {
	}

	public function handle(Event $event): void {
		if (!$event instanceof UserDeletedEvent) {
			return;
		}
		$uid = $event->getUser()->getUID();
		// Who gets this account name later must not find the old private conversations.
		$this->db->update('rtv_rooms', ['pair' => null], ['kind' => 'direct', 'id' => array_column($this->db->all('rtv_members', ['uid' => $uid]), 'room_id') ?: [0]]);
		$this->db->delete('rtv_members', ['uid' => $uid]);
		$this->db->delete('rtv_stances', ['uid' => $uid]);
		$this->db->delete('rtv_stars', ['uid' => $uid]);
		$this->db->delete('rtv_later', ['uid' => $uid]);
		$this->db->delete('rtv_push', ['uid' => $uid]);
		$this->db->delete('rtv_ravens', ['uid' => $uid]);
		$this->db->delete('rtv_horns', ['uid' => $uid]);
		$this->db->delete('rtv_shards', ['actor' => $uid]);
		$this->db->delete('rtv_coins', ['actor' => $uid]);
		$this->db->delete('rtv_scrolls', ['who' => $uid]);
		$this->db->delete('rtv_chairs', ['answer_to' => array_column($this->db->all('rtv_chairs', ['uid' => $uid]), 'id')]);
		$this->db->delete('rtv_chairs', ['uid' => $uid]);
		$this->db->delete('rtv_sessions', ['actor' => $uid]);
		$this->db->update('rtv_points', ['owner' => ''], ['owner' => $uid]);
		$this->db->update('rtv_moments', ['assignee' => '', 'task_uri' => ''], ['assignee' => $uid]);
		foreach ($this->db->all('rtv_rooms', ['owner' => $uid]) as $room) {
			$next = $this->db->one('rtv_members', ['room_id' => $room['id'], 'role' => 'moderator']) ?? $this->db->one('rtv_members', ['room_id' => $room['id']]);
			if ($next === null) {
				$this->speech->forgetRoom($room['id']);
				$this->rooms->delete($room);
				continue;
			}
			$this->db->update('rtv_members', ['role' => 'owner'], ['id' => $next['id']]);
			$this->db->update('rtv_rooms', ['owner' => $next['uid'], 'cal_uri' => '', 'cal_object' => ''], ['id' => $room['id']]);
		}
	}
}
