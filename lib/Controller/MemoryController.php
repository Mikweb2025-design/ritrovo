<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Controller;

use OCA\RoundTable\AppInfo\Application;
use OCA\RoundTable\Exception\Refused;
use OCA\RoundTable\Service\Access;
use OCA\RoundTable\Service\MeetingService;
use OCA\RoundTable\Service\MemoryService;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\UserRateLimit;
use OCP\AppFramework\Http\JSONResponse;
use OCP\IRequest;

/** What was decided before. For members only: a visitor has no memory here. */
class MemoryController extends Base {
	public function __construct(
		IRequest $request,
		private Access $access,
		private MeetingService $meetings,
		private MemoryService $memory,
	) {
		parent::__construct(Application::APP_ID, $request);
	}

	/** @param list<int> $not */
	#[NoAdminRequired]
	#[UserRateLimit(limit: 40, period: 300)]
	public function recall(string $token, array $not = []): JSONResponse {
		return $this->answer(function () use ($token, $not): array {
			[$room, $me] = $this->access->member($token);
			$call = $this->meetings->call($room);
			// Groups are not written down, and what is switched off does not listen.
			if ($call === null || $call['transcript'] !== 1 || ($me->session['in_call'] ?? 0) !== 1 || ($me->session['grp'] ?? 0) !== 0) {
				throw new Refused('not_now', 409);
			}
			return ['hit' => $this->memory->recall($room, $me, $call, array_map(fn ($i) => (int)(is_scalar($i) ? $i : 0), array_slice($not, 0, 300)))];
		});
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 60, period: 60)]
	public function search(string $token, string $q = ''): JSONResponse {
		return $this->answer(function () use ($token, $q): array {
			[, $me] = $this->access->member($token);
			return ['found' => $this->memory->search($me, mb_substr($q, 0, 200))];
		});
	}

	#[NoAdminRequired]
	public function renew(string $token, int $id, string $body = ''): JSONResponse {
		return $this->answer(function () use ($token, $id, $body): void {
			[$room, $me] = $this->access->member($token);
			$this->memory->renew($room, $me, $this->meetings, $id, $body);
		});
	}
}
