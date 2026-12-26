<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Controller;

use OCA\RoundTable\Exception\Refused;
use OCA\RoundTable\AppInfo\Application;
use OCA\RoundTable\Service\Access;
use OCA\RoundTable\Service\RoomService;
use OCA\RoundTable\Service\WellService;
use OCP\AppFramework\Http\Attribute\AnonRateLimit;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\PublicPage;
use OCP\AppFramework\Http\Attribute\UserRateLimit;
use OCP\AppFramework\Http\JSONResponse;
use OCP\IRequest;

class WellController extends Base {
	public function __construct(
		IRequest $request,
		private Access $access,
		private WellService $wells,
		private RoomService $rooms,
	) {
		parent::__construct(Application::APP_ID, $request);
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 30, period: 300)]
	public function dig(string $token, string $body = '', int $due = 0, int $moment = 0, int $thread = 0): JSONResponse {
		return $this->answer(function () use ($token, $body, $due, $moment, $thread): array {
			[$room, $me] = $this->access->member($token);
			return ['id' => $this->wells->dig($room, $me, $body, $due, $moment, $thread)];
		});
	}

	/** Guests at the table throw a coin like everybody else. */
	#[PublicPage]
	#[AnonRateLimit(limit: 60, period: 60)]
	#[UserRateLimit(limit: 60, period: 60)]
	public function coin(string $token, int $id, int $pct = -1, string $why = ''): JSONResponse {
		return $this->answer(function () use ($token, $id, $pct, $why): void {
			[$room, $me] = $this->access->enter($token);
			$this->wells->throw($room, $me, $this->access->owned('rtv_messages', $id, $room), $pct, $why);
		});
	}

	#[PublicPage]
	#[AnonRateLimit(limit: 120, period: 60)]
	#[UserRateLimit(limit: 240, period: 60)]
	public function mine(string $token, int $id): JSONResponse {
		return $this->answer(function () use ($token, $id): array {
			[$room, $me] = $this->access->enter($token);
			$m = $this->access->reads($room, $me, $this->access->owned('rtv_messages', $id, $room));
			if (!isset((json_decode($m['meta'], true) ?: [])['well'])) {
				throw new Refused('not_found', 404);
			}
			return ['m' => $this->rooms->views([$m])[0] ?? null, 'coin' => $this->wells->mine($me, $m), 'record' => $this->wells->all($room, $me)];
		});
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 60, period: 300)]
	public function tell(string $token, int $id, bool $came = false): JSONResponse {
		return $this->answer(function () use ($token, $id, $came): void {
			[$room, $me] = $this->access->member($token);
			$this->wells->tell($room, $me, $this->access->owned('rtv_messages', $id, $room), $came);
		});
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 60, period: 300)]
	public function wait(string $token, int $id, int $due = 0): JSONResponse {
		return $this->answer(function () use ($token, $id, $due): void {
			[$room, $me] = $this->access->member($token);
			$this->wells->wait($room, $me, $this->access->owned('rtv_messages', $id, $room), $due);
		});
	}
}
