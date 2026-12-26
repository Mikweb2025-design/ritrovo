<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Service;

use OCA\RoundTable\Exception\Refused;
use OCP\IRequest;
use OCP\IUserSession;

/** The only place that decides who may see or change a room. */
class Access {
	/** So many messages come with the state of a room. */
	private const PAST = 120;

	public function __construct(
		private Db $db,
		private IUserSession $userSession,
		private IRequest $request,
		private CastService $cast,
	) {
	}

	public function room(string $token): array {
		$room = preg_match('/^[A-Za-z0-9]{8,24}$/', $token) ? $this->db->one('rtv_rooms', ['token' => $token]) : null;
		return $room ?? throw new Refused('not_found', 404);
	}

	public function memberRole(array $room, string $uid): ?string {
		return $this->db->one('rtv_members', ['room_id' => $room['id'], 'uid' => $uid])['role'] ?? null;
	}

	/** The live session proven by the secret key only its owner knows. */
	public function session(array $room): ?array {
		$sid = $this->request->getHeader('X-RoundTable-Sid');
		$key = $this->request->getHeader('X-RoundTable-Key');
		if ($sid === '' || $key === '') {
			return null;
		}
		$s = $this->db->one('rtv_sessions', ['sid' => $sid, 'room_id' => $room['id']]);
		return $s && hash_equals($s['key_hash'], hash('sha256', $key)) ? $s : null;
	}

	/**
	 * @param bool $waiting also accept somebody who still waits in the lobby
	 * @param bool $seat also accept a guest who only watches a livestream; everything else is closed to them
	 * @return array{0:array,1:Actor}
	 */
	public function enter(string $token, bool $waiting = false, bool $seat = false): array {
		$room = $this->room($token);
		$session = $this->session($room);
		$user = $this->userSession->getUser();
		if ($user !== null) {
			$role = $this->memberRole($room, $user->getUID());
			if ($role !== null) {
				$own = $session !== null && $session['actor'] === $user->getUID() ? $session : null;
				return [$room, new Actor($user->getUID(), $user->getDisplayName(), $user->getUID(), $role, $own)];
			}
		}
		// Visitors live only as long as the link is open and their session is admitted.
		if ($session === null || $room['guests'] !== 1) {
			throw new Refused($room['guests'] === 1 ? 'join_first' : 'not_found', $room['guests'] === 1 ? 401 : 404);
		}
		if ($user !== null ? $session['actor'] !== $user->getUID() : !str_starts_with($session['actor'], 'guest:')) {
			throw new Refused('join_first', 401);
		}
		if ($session['admitted'] !== 1 && !$waiting) {
			throw new Refused('lobby', 403);
		}
		if (!$seat && !$this->cast->onStage($room, $session['actor'], $session)) {
			throw new Refused('audience', 403);
		}
		return [$room, new Actor($session['actor'], $session['actor_name'], $user?->getUID(), 'guest', $session)];
	}

	/** @return array{0:array,1:Actor} */
	public function member(string $token): array {
		[$room, $actor] = $this->enter($token);
		if (!$actor->isMember()) {
			throw new Refused('members_only');
		}
		return [$room, $actor];
	}

	/** @return array{0:array,1:Actor} */
	public function moderator(string $token): array {
		[$room, $actor] = $this->enter($token);
		if (!$actor->isModerator()) {
			throw new Refused('moderators_only');
		}
		return [$room, $actor];
	}

	/** The last messages, as many as every visitor is shown. @return list<array> newest first */
	private function latest(array $room): array {
		return $this->db->all('rtv_messages', ['room_id' => $room['id'], 'thread_id' => 0], 'id', true, self::PAST);
	}

	/** Visitors see the latest, what is pinned and what is still open, not the whole past. */
	public function reads(array $room, Actor $me, array $m): array {
		if ($me->isMember()) {
			return $m;
		}
		$root = $m['thread_id'] > 0 ? $this->owned('rtv_messages', $m['thread_id'], $room) : $m;
		if ($root['pinned'] === 0 && $root['wants'] === 0 && $m['pinned'] === 0
			&& $root['created_at'] < ($me->session['joined_at'] ?? PHP_INT_MAX) // what was written since they came in they have seen
			&& $this->db->count('rtv_messages', ['room_id' => $room['id'], 'thread_id' => 0, 'id' => ['>', $root['id']]]) >= self::PAST) {
			throw new Refused('not_found', 404);
		}
		return $m;
	}

	/** What was said in earlier calls is for members. Visitors have the call that runs, the last one, and those whose recording they are shown. */
	public function hears(array $room, Actor $me, int $callId): void {
		if ($me->isMember()) {
			return;
		}
		$now = $this->db->one('rtv_calls', ['room_id' => $room['id'], 'ended_at' => 0]);
		$last = $this->db->one('rtv_calls', ['room_id' => $room['id'], 'transcript' => [1, 2]], 'id', true);
		if ($callId === ($now['id'] ?? 0) || $callId === ($last['id'] ?? 0)) {
			return;
		}
		foreach ([...$this->latest($room), ...$this->db->all('rtv_messages', ['room_id' => $room['id'], 'pinned' => 1], 'id', true, 30)] as $m) {
			if ($m['kind'] === 'file' && !$m['deleted'] && (int)((json_decode($m['meta'], true) ?: [])['call'] ?? 0) === $callId) {
				return;
			}
		}
		throw new Refused('not_found', 404);
	}

	/** A row that must belong to the room, whatever id the client sent. */
	public function owned(string $table, int $id, array $room): array {
		$row = $this->db->one($table, ['id' => $id, 'room_id' => $room['id']]);
		if ($row === null || (($row['expires_at'] ?? 0) > 0 && $table === 'rtv_messages' && $row['expires_at'] <= time())) {
			throw new Refused('not_found', 404);
		}
		return $row;
	}
}
