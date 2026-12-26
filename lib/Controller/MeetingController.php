<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Controller;

use OCA\RoundTable\AppInfo\Application;
use OCA\RoundTable\Exception\Refused;
use OCA\RoundTable\Service\Access;
use OCA\RoundTable\Service\Db;
use OCA\RoundTable\Service\MeetingService;
use OCA\RoundTable\Service\MinutesService;
use OCA\RoundTable\Service\RoomService;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\PublicPage;
use OCP\AppFramework\Http\Attribute\UserRateLimit;
use OCP\AppFramework\Http\JSONResponse;
use OCP\IRequest;

class MeetingController extends Base {
	public function __construct(
		IRequest $request,
		private Access $access,
		private Db $db,
		private RoomService $rooms,
		private MeetingService $meetings,
		private MinutesService $minutes,
		private \OCA\RoundTable\Service\Notifier $notifier,
	) {
		parent::__construct(Application::APP_ID, $request);
	}

	#[NoAdminRequired]
	public function addPoint(string $token, string $title = '', int $minutes = 5, string $owner = ''): JSONResponse {
		return $this->answer(function () use ($token, $title, $minutes, $owner): void {
			[$room, $me] = $this->access->member($token);
			$title = RoomService::clean($title, 250);
			if ($title === '' || $this->db->count('rtv_points', ['room_id' => $room['id']]) >= 60) {
				throw new Refused('bad_point', 400);
			}
			$before = $this->meetings->agenda($room);
			$last = $this->db->one('rtv_points', ['room_id' => $room['id']], 'ord', true);
			$this->db->insert('rtv_points', ['room_id' => $room['id'], 'ord' => ($last['ord'] ?? -1) + 1, 'title' => $title, 'minutes' => max(1, min(240, $minutes)),
				'owner' => in_array($owner, $this->rooms->memberIds($room), true) ? $owner : '', 'state' => 'open']);
			$this->meetings->replan($room, $me, $before);
			$this->db->bump($room['id']);
		});
	}

	#[NoAdminRequired]
	public function updatePoint(string $token, int $id): JSONResponse {
		return $this->answer(function () use ($token, $id): void {
			[$room, $me] = $this->access->member($token);
			$p = $this->access->owned('rtv_points', $id, $room);
			$before = $this->meetings->agenda($room);
			$in = $this->request->getParams();
			$set = [];
			if (isset($in['title']) && RoomService::clean((string)$in['title'], 250) !== '') {
				$set['title'] = RoomService::clean((string)$in['title'], 250);
			}
			if (isset($in['minutes'])) {
				$set['minutes'] = max(1, min(240, (int)$in['minutes']));
			}
			if (isset($in['owner'])) {
				$set['owner'] = in_array($in['owner'], $this->rooms->memberIds($room), true) ? (string)$in['owner'] : '';
			}
			if (isset($in['state']) && in_array($in['state'], ['open', 'settled'], true) && $p['state'] !== 'active') {
				if (!$me->isModerator()) {
					throw new Refused('moderators_only');
				}
				$set['state'] = $in['state'];
			}
			if (isset($in['move'])) {
				$all = array_column($this->meetings->points($room), 'id');
				$at = (int)array_search($id, $all, true);
				$to = max(0, min(count($all) - 1, $at + (int)$in['move']));
				array_splice($all, $at, 1);
				array_splice($all, $to, 0, [$id]);
				foreach ($all as $i => $pid) {
					$this->db->update('rtv_points', ['ord' => $i], ['id' => $pid]);
				}
			}
			if ($set) {
				$this->db->update('rtv_points', $set, ['id' => $id]);
			}
			$this->meetings->replan($room, $me, $before);
			$this->db->bump($room['id']);
		});
	}

	#[NoAdminRequired]
	public function deletePoint(string $token, int $id): JSONResponse {
		return $this->answer(function () use ($token, $id): void {
			[$room, $me] = $this->access->moderator($token);
			$this->access->owned('rtv_points', $id, $room);
			$before = $this->meetings->agenda($room);
			$this->db->delete('rtv_stances', ['point_id' => $id]);
			$this->db->delete('rtv_chairs', ['point_id' => $id]);
			$this->db->delete('rtv_points', ['id' => $id]);
			$this->notifier->withdraw($room, 'point', (string)$id);
			$this->meetings->replan($room, $me, $before);
			$this->db->bump($room['id']);
		});
	}

	#[NoAdminRequired]
	public function stance(string $token, int $id, ?string $stance = null, ?bool $callMe = null, ?string $remark = null): JSONResponse {
		return $this->answer(function () use ($token, $id, $stance, $callMe, $remark): void {
			[$room, $me] = $this->access->member($token);
			$this->meetings->stance($room, $me, $this->access->owned('rtv_points', $id, $room), $stance, $callMe, $remark);
		});
	}

	/** id 0 finishes the running point without starting another. */
	#[NoAdminRequired]
	public function go(string $token, int $id): JSONResponse {
		return $this->answer(function () use ($token, $id): void {
			[$room, $me] = $this->access->member($token);
			$this->meetings->steers($room, $me);
			$this->meetings->go($room, $id > 0 ? $this->access->owned('rtv_points', $id, $room) : null);
		});
	}

	#[PublicPage]
	public function moment(string $token, string $kind = '', string $body = '', string $assignee = '', string $due = ''): JSONResponse {
		return $this->answer(function () use ($token, $kind, $body, $assignee, $due): void {
			[$room, $me] = $this->access->enter($token);
			$this->meetings->moment($room, $me, $kind, $body, $assignee, $due);
		});
	}

	#[PublicPage]
	public function deleteMoment(string $token, int $id): JSONResponse {
		return $this->answer(function () use ($token, $id): void {
			[$room, $me] = $this->access->enter($token);
			$m = $this->access->owned('rtv_moments', $id, $room);
			if ($m['actor'] !== $me->id && !$me->isModerator()) {
				throw new Refused('not_yours');
			}
			if ($m['sealed'] > 0 && !$me->isModerator()) {
				throw new Refused('sealed'); // others have put their hand on it
			}
			$this->db->delete('rtv_moments', ['id' => $id]);
			$m['assignee'] !== '' && $this->notifier->withdraw($room, 'task', (string)$id);
			$this->db->delete('rtv_hands', ['room_id' => $room['id'], 'moment_id' => $id]);
			$this->db->update('rtv_calls', ['sealing' => 0], ['room_id' => $room['id'], 'sealing' => $id]);
			$this->db->update('rtv_moments', ['replaced_by' => 0], ['room_id' => $room['id'], 'replaced_by' => $id]); // the old decision stands again
			$this->db->bump($room['id']);
		});
	}

	#[NoAdminRequired]
	public function round(string $token, string $question = '', bool $sky = false): JSONResponse {
		return $this->answer(function () use ($token, $question, $sky): void {
			[$room, $me] = $this->access->member($token);
			$this->meetings->steers($room, $me);
			$question = RoomService::clean($question, 250);
			if ($question === '' || $this->db->count('rtv_rounds', ['room_id' => $room['id'], 'state' => 'open']) > 0) {
				throw new Refused('round_running', 409);
			}
			$call = $this->meetings->call($room);
			if ($sky && ($call === null || (string)($call['grps'] ?? '') !== '')) {
				throw new Refused('not_now', 409); // lanterns need everybody at one table
			}
			$id = $this->db->insert('rtv_rounds', ['room_id' => $room['id'], 'call_id' => $call['id'] ?? 0, 'question' => $question, 'sky' => (int)$sky, 'state' => 'open', 'actor' => $me->id, 'created_at' => time()]);
			if (($this->db->one('rtv_rounds', ['room_id' => $room['id'], 'state' => 'open'])['id'] ?? $id) < $id) { // two at the same moment: the first one counts
				$this->db->delete('rtv_rounds', ['id' => $id]);
				throw new Refused('round_running', 409);
			}
			$this->db->bump($room['id']);
		});
	}

	#[PublicPage]
	public function reply(string $token, int $id, string $body = ''): JSONResponse {
		return $this->answer(function () use ($token, $id, $body): void {
			[$room, $me] = $this->access->enter($token);
			$r = $this->access->owned('rtv_rounds', $id, $room);
			$body = RoomService::clean($body, 1000);
			if ($r['state'] !== 'open' || $body === '') {
				throw new Refused('round_closed', 409);
			}
			$w = ['round_id' => $id, 'actor' => $me->id];
			if ($this->db->one('rtv_answers', $w)) {
				$this->db->update('rtv_answers', ['body' => $body], $w);
			} elseif (!$this->db->insertNew('rtv_answers', $w + ['room_id' => $room['id'], 'actor_name' => $me->name, 'body' => $body])) {
				$this->db->update('rtv_answers', ['body' => $body], $w);
			}
			$this->db->bump($room['id']);
		});
	}

	#[NoAdminRequired]
	public function reveal(string $token, int $id): JSONResponse {
		return $this->answer(function () use ($token, $id): void {
			[$room, $me] = $this->access->member($token);
			$r = $this->access->owned('rtv_rounds', $id, $room);
			if ($r['sky'] !== 1 && $r['actor'] !== $me->id && !$me->isModerator()) {
				throw new Refused('not_yours');
			}
			$this->meetings->steers($room, $me);
			$this->db->update('rtv_rounds', ['state' => 'revealed'], ['id' => $id]);
			$this->db->bump($room['id']);
		});
	}

	#[NoAdminRequired]
	public function endCall(string $token): JSONResponse {
		return $this->answer(function () use ($token): void {
			[$room] = $this->access->moderator($token);
			$call = $this->meetings->call($room);
			if ($call !== null) {
				$this->meetings->endCall($room, $call);
			}
		});
	}

	private function lastCall(array $room): ?array {
		return $this->db->one('rtv_calls', ['room_id' => $room['id']], 'id', true);
	}

	#[NoAdminRequired]
	public function minutes(string $token): JSONResponse {
		return $this->answer(function () use ($token): array {
			[$room, $me] = $this->access->member($token);
			return $this->minutes->build($room, $this->lastCall($room), $me->uid);
		});
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 6, period: 600)]
	public function sendMinutes(string $token): JSONResponse {
		return $this->answer(function () use ($token): array {
			[$room] = $this->access->moderator($token);
			return ['sent' => $this->minutes->mail($room, $this->lastCall($room))];
		});
	}

	#[NoAdminRequired]
	public function cancel(string $token): JSONResponse {
		return $this->answer(function () use ($token): void {
			[$room, $me] = $this->access->moderator($token);
			if ($room['kind'] !== 'meeting' || $room['state'] !== 'open' || ($room['starts_at'] > 0 && $room['starts_at'] <= time())) { // what has begun can not be called off
				throw new Refused('not_planned', 409);
			}
			$this->meetings->cancel($room, $me);
		});
	}
}
