<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Controller;

use OCA\RoundTable\AppInfo\Application;
use OCA\RoundTable\Exception\Refused;
use OCA\RoundTable\Service\Access;
use OCA\RoundTable\Service\GroupService;
use OCA\RoundTable\Service\MeetingService;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\PublicPage;
use OCP\AppFramework\Http\JSONResponse;
use OCP\IRequest;

class GroupController extends Base {
	public function __construct(
		IRequest $request,
		private Access $access,
		private MeetingService $meetings,
		private GroupService $groups,
	) {
		parent::__construct(Application::APP_ID, $request);
	}

	private function call(array $room): array {
		return $this->meetings->call($room) ?? throw new Refused('not_found', 404);
	}

	#[NoAdminRequired]
	public function open(string $token, int $count = 2, int $minutes = 10, string $task = '', bool $free = false): JSONResponse {
		return $this->answer(function () use ($token, $count, $minutes, $task, $free): void {
			[$room, $me] = $this->access->moderator($token);
			if ($room['cast_on'] > 0) {
				throw new Refused('cast_on', 409);
			}
			$this->groups->open($room, $me, $this->call($room), $count, $minutes, $task, $free);
		});
	}

	#[NoAdminRequired]
	public function close(string $token): JSONResponse {
		return $this->answer(function () use ($token): void {
			[$room] = $this->access->moderator($token);
			$this->groups->close($room, $this->call($room));
		});
	}

	#[PublicPage]
	public function move(string $token, string $sid = '', int $to = 0): JSONResponse {
		return $this->answer(function () use ($token, $sid, $to): void {
			[$room, $me] = $this->access->enter($token);
			$this->groups->move($room, $me, $this->call($room), $sid, $to);
		});
	}

	#[PublicPage]
	public function result(string $token, string $body = ''): JSONResponse {
		return $this->answer(function () use ($token, $body): void {
			[$room, $me] = $this->access->enter($token);
			$this->groups->result($room, $me, $this->call($room), $body);
		});
	}

	#[PublicPage]
	public function help(string $token, bool $on = true): JSONResponse {
		return $this->answer(function () use ($token, $on): void {
			[$room, $me] = $this->access->enter($token);
			$this->groups->help($room, $me, $this->call($room), $on);
		});
	}
}
