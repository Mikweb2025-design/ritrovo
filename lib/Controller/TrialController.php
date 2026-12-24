<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Controller;

use OCA\RoundTable\AppInfo\Application;
use OCA\RoundTable\Exception\Refused;
use OCA\RoundTable\Service\Access;
use OCA\RoundTable\Service\KnightService;
use OCA\RoundTable\Service\MeetingService;
use OCA\RoundTable\Service\QuestService;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\UserRateLimit;
use OCP\AppFramework\Http\JSONResponse;
use OCP\IRequest;

/** The black knight and the promises of earlier meetings. Only members act; visitors at the table look on. */
class TrialController extends Base {
	public function __construct(
		IRequest $request,
		private Access $access,
		private MeetingService $meetings,
		private KnightService $knights,
		private QuestService $quests,
	) {
		parent::__construct(Application::APP_ID, $request);
	}

	private function call(array $room): array {
		return $this->meetings->call($room) ?? throw new Refused('not_now', 409);
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 20, period: 300)]
	public function summon(string $token, int $moment = 0, string $body = ''): JSONResponse {
		return $this->answer(function () use ($token, $moment, $body): array {
			[$room, $me] = $this->access->member($token);
			return ['id' => $this->knights->summon($room, $this->call($room), $me, $moment, $body)];
		});
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 40, period: 300)]
	public function parry(string $token, int $id, int $blow = 0, string $text = ''): JSONResponse {
		return $this->answer(function () use ($token, $id, $blow, $text): void {
			[$room, $me] = $this->access->member($token);
			$this->knights->answer($room, $this->call($room), $me, $id, $blow, $text);
		});
	}

	#[NoAdminRequired]
	public function settle(string $token, int $id, int $blow = 0, bool $right = false): JSONResponse {
		return $this->answer(function () use ($token, $id, $blow, $right): void {
			[$room, $me] = $this->access->member($token);
			$this->knights->settle($room, $this->call($room), $me, $id, $blow, $right);
		});
	}

	#[NoAdminRequired]
	public function dismiss(string $token, int $id): JSONResponse {
		return $this->answer(function () use ($token, $id): void {
			[$room, $me] = $this->access->member($token);
			$this->knights->dismiss($room, $this->call($room), $me, $id);
		});
	}

	#[NoAdminRequired]
	public function quests(string $token, bool $on = true): JSONResponse {
		return $this->answer(function () use ($token, $on): void {
			[$room, $me] = $this->access->member($token);
			$this->quests->show($room, $this->call($room), $me, $on);
		});
	}

	#[NoAdminRequired]
	public function fate(string $token, int $id, string $what = '', string $due = ''): JSONResponse {
		return $this->answer(function () use ($token, $id, $what, $due): void {
			[$room, $me] = $this->access->member($token);
			$this->quests->fate($room, $this->call($room), $me, $id, $what, $due);
		});
	}
}
