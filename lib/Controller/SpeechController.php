<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Ritrovo\Controller;

use OCA\Ritrovo\AppInfo\Application;
use OCA\Ritrovo\Exception\Refused;
use OCA\Ritrovo\Service\Access;
use OCA\Ritrovo\Service\MeetingService;
use OCA\Ritrovo\Service\SpeechService;
use OCP\AppFramework\Http\Attribute\AnonRateLimit;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\PublicPage;
use OCP\AppFramework\Http\Attribute\UserRateLimit;
use OCP\AppFramework\Http\JSONResponse;
use OCP\IRequest;

class SpeechController extends Base {
	public function __construct(
		IRequest $request,
		private Access $access,
		private MeetingService $meetings,
		private SpeechService $speech,
	) {
		parent::__construct(Application::APP_ID, $request);
	}

	#[NoAdminRequired]
	public function turn(string $token, bool $on = true): JSONResponse {
		return $this->answer(function () use ($token, $on): void {
			[$room, $me] = $this->access->member($token);
			$this->speech->turn($room, $me, $this->meetings->call($room) ?? throw new Refused('not_found', 404), $on);
		});
	}

	#[PublicPage]
	#[UserRateLimit(limit: 60, period: 60)]
	#[AnonRateLimit(limit: 60, period: 60)]
	public function hear(string $token, int $callId = 0, int $at = 0, int $seconds = 0, string $lang = ''): JSONResponse {
		return $this->answer(function () use ($token, $callId, $at, $seconds, $lang): void {
			[$room, $me] = $this->access->enter($token);
			if ($me->session === null) {
				throw new Refused('join_first', 401);
			}
			if ($me->session['grp'] > 0) {
				throw new Refused('not_found', 404); // what a group says stays in the group
			}
			$this->speech->hear($room, $me, $callId, $at, $seconds, $this->request->getUploadedFile('file') ?? [], $lang);
		});
	}

	#[PublicPage]
	public function correct(string $token, int $id, string $body = ''): JSONResponse {
		return $this->answer(function () use ($token, $id, $body): void {
			[$room, $me] = $this->access->enter($token);
			$this->speech->correct($room, $me, $this->access->owned('rtv_lines', $id, $room), $body);
		});
	}

	#[PublicPage]
	public function replay(string $token, int $id): JSONResponse {
		return $this->answer(function () use ($token, $id): array {
			[$room] = $this->access->enter($token);
			return $this->speech->replay($room, $id);
		});
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 10, period: 600)]
	public function summary(string $token, int $id): JSONResponse {
		return $this->answer(function () use ($token, $id): void {
			[$room, $me] = $this->access->member($token);
			$this->speech->summarise($room, $me, $id);
		});
	}
}
