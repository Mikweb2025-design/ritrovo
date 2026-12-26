<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Controller;

use OCA\RoundTable\AppInfo\Application;
use OCA\RoundTable\Exception\Refused;
use OCA\RoundTable\Service\CalendarService;
use OCA\RoundTable\Service\Db;
use OCA\RoundTable\Service\FileService;
use OCA\RoundTable\Service\MeetingService;
use OCA\RoundTable\Service\RoomService;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\UserRateLimit;
use OCP\AppFramework\Http\JSONResponse;
use OCP\Collaboration\Collaborators\ISearch;
use OCP\IRequest;
use OCP\Share\IShare;

class HomeController extends Base {
	public function __construct(
		IRequest $request,
		private Db $db,
		private RoomService $rooms,
		private MeetingService $meetings,
		private CalendarService $calendar,
		private FileService $files,
		private ISearch $search,
		private \OCP\Contacts\IManager $contacts,
		private ?string $userId,
	) {
		parent::__construct(Application::APP_ID, $request);
	}

	#[NoAdminRequired]
	public function home(int $from = 0, int $to = 0): JSONResponse {
		return $this->answer(function () use ($from, $to): array {
			$now = time();
			$from = $from ?: $now - 3600;
			$to = min($to ?: $now + 86400, $from + 8 * 86400);
			$mine = array_column($this->db->all('rtv_members', ['uid' => $this->userId]), null, 'room_id');
			// Conversations between two people live in the chat, not among the tables.
			$rows = $this->db->all('rtv_rooms', ['id' => array_keys($mine), 'kind' => ['space', 'meeting']], 'active_at', true, 200);
			$ids = array_column($rows, 'id');
			$unread = $this->db->unread($this->userId, $ids);
			$calls = array_column($this->db->all('rtv_calls', ['room_id' => $ids, 'ended_at' => 0]), null, 'room_id');
			foreach ($rows as $r) {
				if (isset($calls[$r['id']])) {
					$this->meetings->sweep($r);
				}
			}
			$calls = array_column($this->db->all('rtv_calls', ['room_id' => array_keys($calls), 'ended_at' => 0]), null, 'room_id');
			$points = [];
			$soon = array_column(array_filter($rows, fn ($r) => $r['kind'] !== 'meeting' || $r['ends_at'] > $now - 3600), 'id');
			$stances = [];
			foreach ($this->db->all('rtv_stances', ['room_id' => $soon, 'uid' => $this->userId]) as $s) {
				$stances[$s['point_id']] = $s;
			}
			foreach ($this->db->all('rtv_points', ['room_id' => $soon], 'ord') as $p) {
				$points[$p['room_id']][] = ['id' => $p['id'], 'title' => $p['title'], 'minutes' => $p['minutes'], 'state' => $p['state'],
					'mine' => $stances[$p['id']]['stance'] ?? '', 'callMe' => ($stances[$p['id']]['call_me'] ?? 0) === 1];
			}
			$saved = 0;
			$out = [];
			foreach ($rows as $r) {
				$saved += $r['saved_min'];
				$out[] = ['token' => $r['token'], 'name' => $r['name'], 'kind' => $r['kind'], 'hue' => $r['hue'], 'picture' => $r['picture'] ?? '', 'state' => $r['state'], 'startsAt' => $r['starts_at'],
					'endsAt' => $r['ends_at'], 'plannedEnd' => $r['planned_end'], 'savedMin' => $r['saved_min'], 'unread' => $unread[$r['id']] ?? 0,
					'live' => isset($calls[$r['id']]) ? ['since' => $calls[$r['id']]['started_at'], 'people' => json_decode($calls[$r['id']]['people'], true) ?: []] : null,
					'points' => $points[$r['id']] ?? [], 'activeAt' => $r['active_at'], 'role' => $mine[$r['id']]['role']];
			}
			$names = array_column($rows, null, 'id');
			$tasks = [];
			foreach ($this->db->all('rtv_moments', ['assignee' => $this->userId, 'kind' => 'task', 'task_uri' => '', 'fate' => ''], 'id', true, 20) as $m) {
				if (isset($names[$m['room_id']])) {
					$tasks[] = ['id' => $m['id'], 'title' => $m['body'], 'due' => $m['due'], 'room' => $names[$m['room_id']]['name'], 'token' => $names[$m['room_id']]['token']];
				}
			}
			return ['now' => $now, 'rooms' => $out, 'day' => $this->calendar->agendaSoon($this->userId, $from, $to, md5(json_encode(array_map(fn ($r) => [$r['id'], $r['state'], $r['name'], $r['starts_at'], $r['ends_at']], $rows), JSON_THROW_ON_ERROR))), 'savedMinutes' => $saved, 'tasks' => $tasks];
		});
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 60, period: 3600)]
	public function create(): JSONResponse {
		return $this->answer(function (): array {
			$room = $this->rooms->create($this->userId, $this->request->getParams());
			return ['token' => $room['token'], 'unsent' => $this->db->count('rtv_guests', ['room_id' => $room['id'], 'post' => 'failed'])];
		});
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 240, period: 60)]
	public function people(string $q = '', bool $mail = false): JSONResponse {
		return $this->answer(function () use ($q, $mail): array {
			$q = trim($q);
			// The normal sharing search respects every privacy setting of the server.
			[$res] = $this->search->search($q, [IShare::TYPE_USER, IShare::TYPE_GROUP], false, 12, 0);
			$out = [];
			foreach ([...($res['exact']['users'] ?? []), ...($res['users'] ?? [])] as $u) {
				if ($u['value']['shareWith'] !== $this->userId) {
					$out[$u['value']['shareWith']] = ['id' => $u['value']['shareWith'], 'name' => $u['label'], 'group' => false];
				}
			}
			foreach ([...($res['exact']['groups'] ?? []), ...($res['groups'] ?? [])] as $g) {
				$out['group:' . $g['value']['shareWith']] = ['id' => 'group:' . $g['value']['shareWith'], 'name' => $g['label'], 'group' => true];
			}
			if ($mail && mb_strlen($q) > 1 && $this->contacts->isEnabled()) { // people from the own address books who have no account here
				foreach ($this->contacts->search($q, ['FN', 'EMAIL'], ['limit' => 12]) as $c) {
					foreach (empty($c['isLocalSystemBook']) ? (array)($c['EMAIL'] ?? []) : [] as $a) {
						$a = is_array($a) ? (string)($a['value'] ?? '') : (string)$a;
						if (count($out) < 18 && RoomService::emails([$a])) {
							$name = RoomService::clean((string)($c['FN'] ?? ''), 60);
							$out['mail:' . strtolower($a)] = ['id' => trim('mail:' . strtolower($a) . ' ' . $name), 'name' => $name ?: $a, 'mail' => strtolower($a)];
						}
					}
				}
			}
			return array_values($out);
		});
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 60, period: 300)]
	public function slots(array $members = [], int $minutes = 30, string $tz = 'UTC'): JSONResponse {
		return $this->answer(fn () => $this->calendar->slots($this->userId, array_slice($this->rooms->expand($members, $this->userId), 0, 25), max(5, min(480, $minutes)), $tz, time()));
	}

	#[NoAdminRequired]
	public function files(string $path = '/'): JSONResponse {
		return $this->answer(fn () => $path === '' ? ['path' => '', 'items' => $this->files->recent($this->userId)] : $this->files->listing($this->userId, $path));
	}

	#[NoAdminRequired]
	public function task(int $id): JSONResponse {
		return $this->answer(function () use ($id): array {
			$m = $this->db->one('rtv_moments', ['id' => $id, 'assignee' => $this->userId]) ?? throw new Refused('not_found', 404);
			if ((string)$m['fate'] !== '') {
				throw new Refused('not_now', 409);
			}
			$room = $this->db->one('rtv_rooms', ['id' => $m['room_id']]);
			return ['added' => $this->meetings->takeTask($m, $room, $this->userId)];
		});
	}
}
