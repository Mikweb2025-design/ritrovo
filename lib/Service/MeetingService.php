<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Service;

use OCA\RoundTable\Exception\Refused;
use OCA\UserStatus\Service\StatusService;
use OCP\Server;
use OCP\UserStatus\IManager as IStatusManager;
use OCP\UserStatus\IUserStatus;
use Psr\Log\LoggerInterface;

/** Calls, points, moments and silent rounds. */
class MeetingService {
	public const MOMENTS = ['decision', 'task', 'question', 'note'];

	public function __construct(
		private Db $db,
		private RoomService $rooms,
		private CalendarService $calendar,
		private Notifier $notifier,
		private InviteService $invites,
		private MinutesService $minutes,
		private GroupService $groups,
		private CastService $cast,
		private MediaService $media,
		private KnightService $knights,
		private MirrorService $mirrors,
		private RavenService $ravens,
		private IStatusManager $status,
		private LoggerInterface $logger,
	) {
	}

	// ------------------------------------------------------------------ calls

	public function call(array $room): ?array {
		return $this->db->running($room['id']);
	}

	public function enterCall(array $room, Actor $actor): array {
		$call = $this->db->one('rtv_calls', ['room_id' => $room['id'], 'ended_at' => 0]); // two may begin at the same moment
		if ($call === null) {
			$last = $this->db->one('rtv_calls', ['room_id' => $room['id']], 'id', true);
			$call = ['room_id' => $room['id'], 'started_at' => time(), 'ended_at' => 0, 'starter' => $actor->id, 'starter_name' => $actor->name, 'people' => '[]', 'minutes_file' => 0];
			$call['id'] = $this->db->insert('rtv_calls', $call);
			$first = $this->db->one('rtv_calls', ['room_id' => $room['id'], 'ended_at' => 0], 'id') ?? $call;
			$mine = $first['id'] === $call['id'];
			if ($mine) {
				$this->cast->adopt($room, $call['id']);
				$this->rooms->system($room, $actor, 'call_started');
			} else { // somebody else was a blink faster: there is only one call
				$this->db->delete('rtv_calls', ['id' => $call['id']]);
				$call = $first;
			}
			// Do not ring twice when a call is restarted right away.
			if ($mine && ($last === null || $last['ended_at'] < time() - 300)) {
				$later = [];
				$open = array_column($this->db->all('rtv_points', ['room_id' => $room['id'], 'state' => ['open', 'active']]), 'id');
				foreach ($this->db->all('rtv_stances', ['room_id' => $room['id'], 'call_me' => 1]) as $s) {
					if (in_array($s['point_id'], $open, true)) {
						$later[] = $s['uid'];
					}
				}
				$ring = array_diff($this->cast->on($room) ? array_map('strval', array_keys($this->cast->hosts($room))) : $this->rooms->memberIds($room), $later, [$actor->id]);
				$this->notifier->send($ring, 'call', $room, ['by' => $actor->uid ?? '', 'byName' => $actor->name]);
			}
		}
		for ($i = 0; $i < 12; $i++) {
			$was = $this->db->one('rtv_calls', ['id' => $call['id']])['people'] ?? '[]';
			$people = json_decode($was, true) ?: [];
			if (in_array($actor->name, $people, true) || $this->db->update('rtv_calls', ['people' => json_encode([...$people, $actor->name])], ['id' => $call['id'], 'people' => $was]) === 1) {
				break;
			}
			usleep(random_int(1000, 9000)); // several come in at once, and nobody may be missing in the notes
		}
		if ($actor->isMember()) {
			$this->notifier->withdraw($room, 'room', '', $actor->uid);
			$this->notifier->withdraw($room, 'horn', '', $actor->uid);
			$this->ravens->home($room, $actor->uid);
			$this->db->delete('rtv_horns', ['call_id' => $call['id'], 'uid' => $actor->uid]);
			try {
				$this->status->setUserStatus($actor->uid, IUserStatus::MESSAGE_CALL, IUserStatus::BUSY, true);
			} catch (\Throwable $e) {
				$this->logger->debug('No user status', ['app' => 'roundtable', 'exception' => $e]);
			}
		}
		$this->db->bump($room['id']);
		return $call;
	}

	/** On air: now the audience is called, not while the people on stage still get ready. */
	public function goLive(array $room, Actor $actor): void {
		if ($this->call($room) === null || !$this->cast->air($room, true)) {
			throw new Refused('not_found', 404);
		}
		$here = array_column(array_filter($this->rooms->sessions($room), fn ($s) => $s['in_call'] === 1), 'actor');
		$this->notifier->send(array_diff($this->rooms->memberIds($room), $here, [$actor->id]), 'call', $room, ['by' => $actor->uid ?? '', 'byName' => $actor->name]);
	}

	public function leftCall(array $room, string $actorId): void {
		// With another device they may still be in it.
		if ($this->db->count('rtv_sessions', ['actor' => $actorId, 'in_call' => 1, 'seen_at' => ['>', time() - RoomService::SESSION_TTL]]) === 0) {
			$this->freeStatus($actorId);
		}
		$this->endIfEmpty($room);
		$this->db->bump($room['id']);
	}

	/** Whoever is taken out of a room is out of its call as well, also where the voices come from. */
	public function expel(array $room, array $who): void {
		$gone = $this->db->all('rtv_sessions', ['room_id' => $room['id']] + $who);
		if (!$gone) {
			return;
		}
		$this->db->delete('rtv_sessions', ['id' => array_column($gone, 'id')]);
		$this->db->delete('rtv_signals', ['to_sid' => array_column($gone, 'sid')]);
		$in = array_filter($gone, fn ($s) => $s['in_call'] === 1);
		$all = $who === []; // the room goes: every group is emptied at once, and there is no call to finish
		try {
			foreach ($all ? array_unique(array_column($in, 'grp')) : [] as $g) {
				$this->media->parted($this->media->place($room['token'], $g));
			}
			$by = [];
			foreach ($all ? [] : $in as $s) {
				$by[$s['grp']][] = $s['sid'];
			}
			foreach ($by as $g => $sids) { // one letter for each table, however many leave it
				$this->media->parted($this->media->place($room['token'], $g), ...$sids);
			}
		} catch (\Exception $e) { // it does not answer, then it would not answer for the next one either
			$this->logger->warning('Round Table: the media server did not let somebody go', ['app' => 'roundtable', 'exception' => $e]);
		}
		foreach ($in as $s) {
			$this->freeStatus($s['actor']);
		}
		if ($in && !$all) {
			$this->endIfEmpty($room);
			$this->db->bump($room['id']);
		}
	}

	/** Notes that could not be saved when the call ended. */
	public function notesAgain(array $room, array $call): void {
		if ($this->db->update('rtv_calls', ['minutes_file' => 0], ['id' => $call['id'], 'minutes_file' => MinutesService::FAILED]) === 1) {
			$this->saveNotes($room, ['minutes_file' => 0] + $call);
			$this->db->bump($room['id']);
		}
	}

	private function saveNotes(array $room, array $call): void {
		$file = $this->minutes->store($room, $call);
		if ($file !== null) {
			$this->db->update('rtv_calls', ['minutes_file' => $file['fileId']], ['id' => $call['id']]);
			$owner = new Actor($file['uid'], $this->rooms->name($file['uid']), $file['uid'], 'member');
			$this->rooms->post($room, $owner, 'file', $file['name'], $file + ['minutes' => true]);
		}
	}

	/** Gives people the status back they had before the call. */
	public function freeStatus(string $actorId): void {
		if (str_starts_with($actorId, 'guest:')) {
			return;
		}
		try {
			$this->status->revertUserStatus($actorId, IUserStatus::MESSAGE_CALL, IUserStatus::BUSY);
			// Without an earlier status there is nothing to go back to, and "In a call" would stay forever.
			if (class_exists(StatusService::class)) {
				$service = Server::get(StatusService::class);
				if ($service->findByUserId($actorId)->getMessageId() === IUserStatus::MESSAGE_CALL) {
					$service->removeUserStatus($actorId);
				}
			}
		} catch (\Throwable $e) {
			$this->logger->debug('No user status', ['app' => 'roundtable', 'exception' => $e]);
		}
	}

	/** Removes sessions that went silent and closes a call nobody is in any more. */
	public function sweep(array $room): void {
		$old = $this->db->all('rtv_sessions', ['room_id' => $room['id'], 'seen_at' => ['<', time() - RoomService::SESSION_TTL]]);
		if ($old) {
			$this->db->delete('rtv_sessions', ['id' => array_column($old, 'id')]);
			$this->db->delete('rtv_signals', ['to_sid' => array_column($old, 'sid')]);
			foreach ($old as $s) {
				if ($s['in_call'] === 1) {
					$this->leftCall($room, $s['actor']);
				}
			}
		}
		$this->endIfEmpty($room);
	}

	private function endIfEmpty(array $room): void {
		$call = $this->call($room);
		if ($call !== null && $call['started_at'] < time() - 5 && !$this->cast->stage($room, $this->db->all('rtv_sessions', ['room_id' => $room['id'], 'in_call' => 1]))) {
			$this->endCall($room, $call);
		}
	}

	public function endCall(array $room, array $call): void {
		$this->groups->close($room, $call);
		// Only one request may close a call, even if several clients notice at once.
		if ($this->db->update('rtv_calls', ['ended_at' => time()], ['id' => $call['id'], 'ended_at' => 0]) !== 1) {
			return;
		}
		if ($this->cast->air($room, false)) {
			try {
				// Nobody stays in the hall unseen until the next stream.
				$this->media->parted($this->media->place($room['token'], 0));
			} catch (\Exception $e) {
				$this->logger->warning('Round Table: the media server did not empty a room', ['app' => 'roundtable', 'exception' => $e]);
			}
		}
		$now = time();
		$call['ended_at'] = $now;
		foreach ($this->db->all('rtv_points', ['room_id' => $room['id'], 'state' => 'active']) as $p) {
			$this->db->update('rtv_points', ['state' => 'done', 'spent' => $p['spent'] + $now - $p['started_at']], ['id' => $p['id']]);
		}
		foreach ($this->db->all('rtv_sessions', ['room_id' => $room['id'], 'in_call' => 1]) as $s) {
			$this->freeStatus($s['actor']);
		}
		$this->db->update('rtv_sessions', ['in_call' => 0, 'live' => ''], ['room_id' => $room['id']]);
		$this->db->update('rtv_rounds', ['state' => 'revealed'], ['room_id' => $room['id'], 'state' => 'open']);
		foreach ($this->db->all('rtv_jousts', ['call_id' => $call['id'], 'state' => ['first', 'second']]) as $j) {
			// Not decided: no half result, and nothing of what was chosen in secret stays behind.
			$this->db->delete('rtv_lances', ['joust_id' => $j['id']]);
			$this->db->delete('rtv_jousts', ['id' => $j['id']]);
		}
		$this->db->update('rtv_calls', ['jousting' => 0], ['id' => $call['id']]);
		$this->knights->close($room, $call);
		$this->mirrors->close($room, $call);
		$by = new Actor($call['starter'], $call['starter_name'], null, 'member');
		$this->rooms->system($room, $by, 'call_ended', ['seconds' => $now - $call['started_at'], 'people' => count(json_decode($call['people'], true) ?: [])]);
		$this->notifier->withdraw($room);
		$this->notifier->withdraw($room, 'horn');
		$this->rooms->hush($room, null, false);
		$this->ravens->over($room);
		$this->saveNotes($room, $call);
		$this->db->bump($room['id']);
	}

	// ----------------------------------------------------------------- points

	/** @return list<array> in agenda order */
	public function points(array $room): array {
		return $this->db->all('rtv_points', ['room_id' => $room['id']], 'ord');
	}

	public function stance(array $room, Actor $actor, array $point, ?string $stance, ?bool $callMe, ?string $remark): void {
		$old = $this->db->one('rtv_stances', ['point_id' => $point['id'], 'uid' => $actor->id]);
		// Only what was sent: a remark and an answer may arrive in the same moment.
		$set = ($stance === null ? [] : ['stance' => in_array($stance, ['ok', 'talk'], true) ? $stance : ''])
			+ ($callMe === null ? [] : ['call_me' => (int)$callMe]) + ($remark === null ? [] : ['remark' => RoomService::clean($remark, 1000)]) + ['updated_at' => time()];
		if ($old) {
			$this->db->update('rtv_stances', $set, ['id' => $old['id']]);
		} elseif (!$this->db->insertNew('rtv_stances', $set + ['stance' => '', 'call_me' => 0, 'remark' => '', 'room_id' => $room['id'], 'point_id' => $point['id'], 'uid' => $actor->id])) {
			$this->stance($room, $actor, $point, $stance, $callMe, $remark); // two clicks at the same moment: now there is a row to change
			return;
		}
		$settled = $this->settle($room, $actor, $point, $this->rooms->awakeIds($room));
		// Somebody who came later has not answered yet; that alone does not bring a settled topic back.
		if (!$settled && $point['state'] === 'settled' && $stance !== null && $set['stance'] !== 'ok') {
			$this->db->update('rtv_points', ['state' => 'open'], ['id' => $point['id']]);
			$this->reshape($room, $actor);
		}
		$this->db->bump($room['id']);
	}

	/** All agree: then the topic needs no meeting any more. */
	private function settle(array $room, Actor $actor, array $point, array $members): bool {
		if (!Shrink::isSettled($this->db->all('rtv_stances', ['point_id' => $point['id']]), $members)) {
			return false;
		}
		// The last two may agree in the same moment; one of them says so.
		if ($point['state'] === 'open' && $this->db->update('rtv_points', ['state' => 'settled'], ['id' => $point['id'], 'state' => 'open']) === 1) {
			$this->rooms->system($room, $actor, 'settled', ['title' => $point['title'], 'minutes' => $point['minutes']]);
			$this->reshape($room, $actor);
		}
		return true;
	}

	/** Somebody has gone. Perhaps it was only their answer that was missing. */
	public function resettle(array $room, Actor $actor): void {
		if ($room['kind'] !== 'meeting' || $room['state'] !== 'open') {
			return;
		}
		$members = $this->rooms->awakeIds($room);
		foreach ($this->db->all('rtv_points', ['room_id' => $room['id'], 'state' => 'open']) as $p) {
			$this->settle($room, $actor, $p, $members);
		}
	}

	/** Minutes of everything on the agenda, agreed beforehand or not. */
	public function agenda(array $room): int {
		return array_sum(array_column($this->points($room), 'minutes'));
	}

	/**
	 * Somebody changed the agenda itself: the planned length follows, longer as well as shorter.
	 * Time that was booked beyond the topics stays booked.
	 */
	public function replan(array $room, Actor $actor, int $before): void {
		$room = $this->db->one('rtv_rooms', ['id' => $room['id']]);
		$sum = max(Shrink::MIN_MINUTES, $this->agenda($room));
		if ($room['starts_at'] > time() && $room['state'] === 'open') {
			$planned = intdiv($room['planned_end'] - $room['starts_at'], 60);
			$new = $planned === max(Shrink::MIN_MINUTES, $before) && $this->agenda($room) > 0 ? $sum : max($planned, $sum);
			if ($new !== $planned) {
				$end = $room['starts_at'] + $new * 60;
				$this->db->update('rtv_rooms', ['planned_end' => $end], ['id' => $room['id']]);
				if ($room['auto_shrink'] !== 1) {
					// Time that was given back before stays given back.
					$end = $new > $planned ? $room['ends_at'] + ($new - $planned) * 60 : min($room['ends_at'], $end);
					$this->db->update('rtv_rooms', ['ends_at' => $end, 'saved_min' => intdiv($room['starts_at'] + $new * 60 - $end, 60)], ['id' => $room['id']]);
					if ($end !== $room['ends_at']) {
						$ok = $this->calendar->change($room, $end);
						$this->rooms->system($room, $actor, 'reshaped', ['minutes' => intdiv($end - $room['starts_at'], 60), 'before' => intdiv($room['ends_at'] - $room['starts_at'], 60), 'calendar' => $ok]);
					}
				}
			}
		}
		$this->reshape($room, $actor);
	}

	/** Recalculates the end of a planned meeting and tells the calendar. */
	public function reshape(array $room, Actor $actor): void {
		$room = $this->db->one('rtv_rooms', ['id' => $room['id']]);
		if ($room['starts_at'] === 0 || $room['starts_at'] <= time() || $room['state'] !== 'open' || $room['auto_shrink'] !== 1) {
			return;
		}
		$points = $this->points($room);
		$end = Shrink::newEnd($room['starts_at'], $room['planned_end'], $points);
		$empty = $end === $room['starts_at'];
		if ($empty) {
			$end = $room['starts_at'] + Shrink::MIN_MINUTES * 60;
		}
		$end = min($end, $room['planned_end']);
		if ($end === $room['ends_at']) {
			if ($empty && !$this->notifier->told($room['owner'], 'dissolved', $room, 'invite')) { // it was as short as it can be already
				$this->notifier->send([$room['owner']], 'dissolved', $room, [], 'invite');
			}
			return;
		}
		$saved = intdiv($room['planned_end'] - $end, 60);
		if ($this->db->update('rtv_rooms', ['ends_at' => $end, 'saved_min' => $saved], ['id' => $room['id'], 'ends_at' => $room['ends_at']]) !== 1) {
			return; // somebody else is just doing it
		}
		if ($empty) {
			$this->notifier->send([$room['owner']], 'dissolved', $room, [], 'invite');
		}
		$ok = $this->calendar->change($room, $end);
		$this->rooms->system($room, $actor, 'reshaped', ['minutes' => intdiv($end - $room['starts_at'], 60), 'before' => intdiv($room['ends_at'] - $room['starts_at'], 60), 'calendar' => $ok]);
	}

	/** @param string[]|null $told the addresses the calendar tells by itself, when it was called off there */
	public function cancel(array $room, Actor $actor, ?array $told = null): void {
		$planned = intdiv($room['planned_end'] - $room['starts_at'], 60);
		if ($this->db->update('rtv_rooms', ['state' => 'cancelled', 'saved_min' => max(0, $planned)], ['id' => $room['id'], 'state' => 'open']) !== 1) {
			return; // it is off already, and everybody knows
		}
		if ($told === null) {
			$told = $this->calendar->attendees($room);
			$told = $this->calendar->change($room, null, true) ? $told : [];
		}
		if ($room['guests'] === 1) { // whoever the calendar does not know was invited by us and hears it from us
			$this->invites->off($room, array_filter($this->db->all('rtv_guests', ['room_id' => $room['id']]), fn ($g) => $g['rsvp'] !== 'no' && !in_array(strtolower($g['email']), $told, true)));
		}
		$this->rooms->system($room, $actor, 'cancelled', ['minutes' => $planned]);
		$this->notifier->withdraw($room, 'invite');
		$this->notifier->send(array_diff($this->rooms->memberIds($room), [$actor->id]), 'cancelled', $room, ['by' => $actor->id, 'minutes' => $planned], 'off');
		$this->db->bump($room['id']);
	}

	/** Moves the running meeting to a point, finishing whatever ran before. */
	/** Who only watches a livestream does not steer it, whatever way the request comes. */
	public function steers(array $room, Actor $me): void {
		if ($this->call($room) !== null && !$this->cast->onStage($room, $me->id, $me->session)) {
			throw new Refused('not_now', 409);
		}
	}

	public function go(array $room, ?array $point): void {
		$now = time();
		foreach ($this->db->all('rtv_points', ['room_id' => $room['id'], 'state' => 'active']) as $p) {
			if ($point === null || $p['id'] !== $point['id']) {
				$this->db->update('rtv_points', ['state' => 'done', 'spent' => $p['spent'] + $now - $p['started_at']], ['id' => $p['id']]);
			}
		}
		if ($point !== null && $point['state'] !== 'active') {
			$this->db->update('rtv_points', ['state' => 'active', 'started_at' => $now], ['id' => $point['id']]);
			$this->ringTopic($room, $point, 2, 0);
			$this->ravens->topic($room, $point);
		}
		$points = $this->points($room);
		$in = Shrink::startsIn($points, $now);
		foreach ($points as $p) {
			if ($p['state'] === 'open') {
				$this->ringTopic($room, $p, 1, intdiv($in[$p['id']] + 30, 60));
				break;
			}
		}
		$this->db->bump($room['id']);
	}

	private function ringTopic(array $room, array $point, int $level, int $minutes): void {
		if ($point['rung'] >= $level || $this->db->update('rtv_points', ['rung' => $level], ['id' => $point['id'], 'rung' => $point['rung']]) !== 1) {
			return;
		}
		$here = array_column(array_filter($this->rooms->sessions($room), fn ($s) => $s['in_call'] === 1), 'actor');
		$who = array_column($this->db->all('rtv_stances', ['point_id' => $point['id'], 'call_me' => 1]), 'uid');
		$who = array_values(array_diff(array_intersect($who, $this->rooms->memberIds($room)), $here));
		if ($who) {
			$this->notifier->withdraw($room, 'point', (string)$point['id']);
			$this->notifier->send($who, $level === 2 ? 'topic' : 'topic_soon', $room, ['title' => $point['title'], 'minutes' => $minutes], 'point', (string)$point['id']);
		}
	}

	// ---------------------------------------------------------------- moments

	public function moment(array $room, Actor $actor, string $kind, string $body, string $assignee, string $due): int {
		$body = RoomService::clean($body, 2000);
		if (!in_array($kind, self::MOMENTS, true) || $body === '') {
			throw new Refused('bad_moment', 400);
		}
		if ($assignee !== '' && ($kind !== 'task' || !in_array($assignee, $this->rooms->takers($room), true))) {
			$assignee = '';
		}
		$active = $this->db->one('rtv_points', ['room_id' => $room['id'], 'state' => 'active']);
		$row = ['room_id' => $room['id'], 'call_id' => $this->call($room)['id'] ?? 0, 'point_id' => $active['id'] ?? 0, 'kind' => $kind, 'body' => $body,
			'assignee' => $assignee, 'due' => preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $due, $d) && checkdate((int)$d[2], (int)$d[3], (int)$d[1]) ? $due : '', 'actor' => $actor->id, 'actor_name' => $actor->name,
			'created_at' => time(), 'task_uri' => ''];
		$row['id'] = $this->db->insert('rtv_moments', $row);
		if ($kind === 'decision') {
			$this->ravens->decided($room, $actor->id, $actor->name, $body);
		}
		if ($assignee !== '' && !str_starts_with($assignee, 'guest:')) { // they hear of it from the herald
			if ($assignee === $actor->uid) {
				$this->takeTask($row, $room, $assignee);
			} else {
				$this->notifier->send([$assignee], 'task', $room, ['title' => $body, 'by' => $actor->uid ?? '', 'byName' => $actor->name, 'id' => $row['id']], 'task', (string)$row['id']);
			}
		}
		$this->db->bump($room['id']);
		return $row['id'];
	}

	/** The assignee takes a task into the own task list. Nobody else can write there. */
	public function takeTask(array $moment, array $room, string $uid): bool {
		if ($moment['kind'] !== 'task' || $moment['assignee'] !== $uid) {
			throw new Refused('not_yours');
		}
		if ($moment['task_uri'] !== '') {
			return true;
		}
		if ($this->db->update('rtv_moments', ['task_uri' => '-'], ['id' => $moment['id'], 'task_uri' => '']) !== 1) {
			return true; // clicked twice
		}
		$uri = $this->calendar->addTask($uid, $moment['body'], $moment['due'], $room['name'] . "\n" . $this->rooms->link($room));
		if ($uri === null) {
			$this->db->update('rtv_moments', ['task_uri' => ''], ['id' => $moment['id']]);
			return false;
		}
		$this->db->update('rtv_moments', ['task_uri' => $uri], ['id' => $moment['id']]);
		$this->notifier->withdraw($room, 'task', (string)$moment['id'], $uid);
		$this->db->bump($room['id']);
		return true;
	}
}
