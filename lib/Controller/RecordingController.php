<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Controller;

use OCA\RoundTable\AppInfo\Application;
use OCA\RoundTable\Service\Access;
use OCA\RoundTable\Service\MeetingService;
use OCA\RoundTable\Service\RecordingService;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\UserRateLimit;
use OCP\AppFramework\Http\JSONResponse;
use OCP\IRequest;

/** A film of the meeting on its way to the server, part by part. */
class RecordingController extends Base {
	public function __construct(
		IRequest $request,
		private Access $access,
		private MeetingService $meetings,
		private RecordingService $tapes,
	) {
		parent::__construct(Application::APP_ID, $request);
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 40, period: 60)]
	public function begin(string $token, bool $auto = false): JSONResponse {
		return $this->answer(function () use ($token, $auto): array {
			[$room, $me] = $this->access->member($token);
			return $this->tapes->begin($room, $me, $this->meetings->call($room), $auto);
		});
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 300, period: 60)]
	public function append(string $token, int $id, int $seq = -1): JSONResponse {
		return $this->answer(function () use ($token, $id, $seq): array {
			[$room, $me] = $this->access->member($token);
			return $this->tapes->append($room, $me, $id, $this->request->getHeader('X-RoundTable-Tape'), $seq, $this->request->getUploadedFile('file') ?? []);
		});
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 40, period: 60)]
	public function stop(string $token, int $id): JSONResponse {
		return $this->answer(function () use ($token, $id): array {
			[$room, $me] = $this->access->member($token);
			return ['file' => $this->tapes->stop($room, $me, $id, $this->request->getHeader('X-RoundTable-Tape'))];
		});
	}

	/** Any member's browser may ask for the films whose recorder is gone; the server decides which those are. */
	#[NoAdminRequired]
	#[UserRateLimit(limit: 20, period: 60)]
	public function due(string $token): JSONResponse {
		return $this->answer(function () use ($token): void {
			[$room] = $this->access->member($token);
			$this->tapes->due($room);
		});
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 30, period: 60)]
	public function off(string $token, bool $off = true): JSONResponse {
		return $this->answer(function () use ($token, $off): void {
			[$room] = $this->access->moderator($token);
			$this->tapes->off($room, $this->meetings->call($room), $off);
		});
	}
}
