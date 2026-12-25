<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Service;

use OCA\RoundTable\Exception\Refused;

/** A livestream: a few people on stage, everybody else watches. Decides who may be seen and heard, and which question is shown. */
class CastService {
	public const STATES = ['wait', 'open', 'live', 'done', 'no'];
	private const SEATS = 300;

	public function __construct(
		private Db $db,
	) {
	}

	/** cast_on: 0 an ordinary room, 1 a livestream that is not on air yet, above that the time it went on air */
	public function on(array $room): bool {
		return ($room['cast_on'] ?? 0) > 0;
	}

	/** Before that the people on stage are among themselves: an audience hears and sees nothing. */
	public function live(array $room): bool {
		return ($room['cast_on'] ?? 0) !== 1;
	}

	/** @return array<string,true> the members who always speak: those who run the room and those chosen for it */
	public function hosts(array $room): array {
		$out = [];
		foreach ($this->db->all('rtv_members', ['room_id' => $room['id']]) as $m) {
			if ($m['role'] !== 'member' || $m['speaks'] === 1) {
				$out[$m['uid']] = true;
			}
		}
		return $out;
	}

	/** @return list<array> only the sessions of those who may be seen and heard */
	public function stage(array $room, array $sessions): array {
		if (!$this->on($room)) {
			return $sessions;
		}
		$hosts = $this->hosts($room);
		return array_values(array_filter($sessions, fn ($s) => $s['speaks'] === 1 || isset($hosts[$s['actor']])));
	}

	public function onStage(array $room, string $actor, ?array $session): bool {
		return !$this->on($room) || ($session['speaks'] ?? 0) === 1 || isset($this->hosts($room)[$actor]);
	}

	/** What this person needs to know about the livestream; null when there is none. */
	public function view(array $room, Actor $me, array $sessions, ?array $call): ?array {
		if (!$this->on($room)) {
			return null;
		}
		$stage = array_column($this->stage($room, $sessions), 'sid');
		$seat = !$this->onStage($room, $me->id, $me->session);
		$house = array_values(array_filter($sessions, fn ($s) => ($s['in_call'] === 1 || !$this->live($room)) && $s['admitted'] === 1 && !in_array($s['sid'], $stage, true)));
		$asks = $this->db->all('rtv_asks', ['room_id' => $room['id'], 'call_id' => $call['id'] ?? 0], 'id', true, 300);
		$votes = [];
		foreach ($this->db->all('rtv_votes', ['ask_id' => array_column($asks, 'id')]) as $v) {
			$votes[$v['ask_id']][$v['actor']] = true;
		}
		// Only those who moderate see what still waits or was turned down; everybody sees their own.
		$asks = array_filter($asks, fn ($a) => $me->isModerator() || $a['actor'] === $me->id || in_array($a['state'], ['open', 'live', 'done'], true));
		$view = ['live' => $call !== null && $this->live($room), 'since' => $this->live($room) ? $room['cast_on'] : 0, 'seat' => $seat, 'invited' => $seat && ($me->session['speaks'] ?? 0) === 2, 'watching' => count($house),
			'asks' => array_values(array_map(fn ($a) => ['id' => $a['id'], 'body' => $a['body'], 'state' => $a['state'], 'at' => $a['created_at'], 'anon' => $a['anon'] === 1,
				'name' => $a['anon'] === 1 ? '' : $a['actor_name'], 'actor' => $a['anon'] === 1 ? '' : $a['actor'], 'mine' => $a['actor'] === $me->id,
				'up' => count($votes[$a['id']] ?? []), 'voted' => isset($votes[$a['id']][$me->id])], $asks))];
		if (!$seat) {
			$view['seats'] = array_map(function ($s): array {
				$l = json_decode($s['live'], true) ?: [];
				return ['sid' => $s['sid'], 'actor' => $s['actor'], 'name' => $s['actor_name'], 'hand' => (int)($l['hand'] ?? 0), 'asked' => $s['speaks'] === 2];
			}, $house);
			usort($view['seats'], fn ($a, $b) => [$a['hand'] === 0, $a['hand'], $a['name']] <=> [$b['hand'] === 0, $b['hand'], $b['name']]);
			$view['seats'] = array_slice($view['seats'], 0, self::SEATS);
		}
		return $view;
	}

	/** The curtain goes up. False when it was up already. */
	public function air(array $room, bool $on): bool {
		$n = $this->db->update('rtv_rooms', ['cast_on' => $on ? time() : 1], ['id' => $room['id'], 'cast_on' => $on ? 1 : ['>', 1]]);
		$this->db->bump($room['id']);
		return $n === 1;
	}

	/** Whoever has a microphone, camera or screen on keeps the word when a running call becomes a livestream; the others watch. */
	public function turn(array $room, bool $on, array $sessions): void {
		if ($on === $this->on($room)) {
			return;
		}
		if ($on) {
			foreach ($sessions as $s) {
				$l = json_decode($s['live'], true) ?: [];
				if ($s['in_call'] === 1 && $s['admitted'] === 1 && (!empty($l['mic']) || !empty($l['cam']) || !empty($l['screen']))) {
					$this->db->update('rtv_sessions', ['speaks' => 1], ['id' => $s['id']]);
				}
			}
		} else {
			$this->db->update('rtv_sessions', ['speaks' => 0], ['room_id' => $room['id']]);
		}
		$this->db->update('rtv_rooms', ['cast_on' => (int)$on], ['id' => $room['id']]);
		$this->db->bump($room['id']);
	}

	/**
	 * A moderator invites, the invited person decides; nobody is put on stage without a yes.
	 * @return array{0:array,1:bool} the session, and whether it may be seen and heard from now on
	 */
	public function move(array $room, Actor $me, string $sid, bool $on): array {
		if (!$this->on($room)) {
			throw new Refused('not_found', 404); // in an ordinary meeting everybody speaks anyway
		}
		$s = $this->db->one('rtv_sessions', ['room_id' => $room['id'], 'sid' => $sid, 'admitted' => 1]) ?? throw new Refused('not_found', 404);
		$own = $me->session !== null && $me->session['id'] === $s['id'];
		$member = $this->db->one('rtv_members', ['room_id' => $room['id'], 'uid' => $s['actor']]);
		if ($member !== null && $member['role'] !== 'member') {
			throw new Refused('not_yours'); // whoever runs the room always speaks
		}
		if ($on && $own && $s['speaks'] === 2) {
			$speaks = 1;
		} elseif ($on && $me->isModerator()) {
			$speaks = $this->onStage($room, $s['actor'], $s) ? 1 : 2;
		} elseif (!$on && ($own || $me->isModerator())) {
			$speaks = 0;
		} else {
			throw new Refused('moderators_only');
		}
		// An invitation taken back in this very moment is no invitation any more.
		if ($this->db->update('rtv_sessions', ['speaks' => $speaks], ['id' => $s['id']] + ($own && $on ? ['speaks' => 2] : [])) !== 1 && $own && $on) {
			throw new Refused('not_found', 404);
		}
		if ($s['invite_id'] > 0 && $speaks !== 2) {
			$this->db->update('rtv_guests', ['speaks' => $speaks], ['id' => $s['invite_id']]);
		}
		if ($member !== null && $speaks !== 2) {
			$this->db->update('rtv_members', ['speaks' => $speaks], ['id' => $member['id']]); // stays so after a lost connection
		}
		$this->db->bump($room['id']);
		return [$s, $speaks === 1];
	}

	public function ask(array $room, Actor $me, int $callId, string $body, bool $anon): int {
		$body = RoomService::clean($body, 400);
		if (!$this->on($room) || $body === '') {
			throw new Refused('empty', 400);
		}
		if ($this->db->count('rtv_asks', ['room_id' => $room['id'], 'call_id' => $callId, 'actor' => $me->id, 'state' => 'wait']) >= 3) {
			throw new Refused('asks_wait', 409);
		}
		return $this->db->insert('rtv_asks', ['room_id' => $room['id'], 'call_id' => $callId, 'actor' => $me->id, 'actor_name' => $me->name, 'anon' => (int)$anon,
			'state' => 'wait', 'body' => $body, 'created_at' => time(), 'updated_at' => time()]);
	}

	public function vote(Actor $me, array $ask): void {
		if ($ask['actor'] === $me->id || !in_array($ask['state'], ['open', 'live'], true)) {
			throw new Refused('not_yours');
		}
		$w = ['ask_id' => $ask['id'], 'actor' => $me->id];
		if ($this->db->delete('rtv_votes', $w) === 0) {
			$this->db->insertNew('rtv_votes', $w + ['room_id' => $ask['room_id']]);
		}
	}

	public function judge(array $ask, string $state): void {
		if (!in_array($state, self::STATES, true)) {
			throw new Refused('empty', 400);
		}
		if ($state === 'live') {
			// One question at a time stands on the stage.
			$this->db->update('rtv_asks', ['state' => 'done', 'updated_at' => time()], ['room_id' => $ask['room_id'], 'call_id' => $ask['call_id'], 'state' => 'live']);
		}
		$this->db->update('rtv_asks', ['state' => $state, 'updated_at' => time()], ['id' => $ask['id']]);
	}

	/** Questions sent in before the beginning belong to the call that begins now. */
	public function adopt(array $room, int $callId): void {
		$this->db->update('rtv_asks', ['call_id' => $callId], ['room_id' => $room['id'], 'call_id' => 0]);
	}
}
