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
use OCA\RoundTable\Service\MirrorService;
use OCP\AppFramework\Http\Attribute\AnonRateLimit;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\PublicPage;
use OCP\AppFramework\Http\Attribute\UserRateLimit;
use OCP\AppFramework\Http\JSONResponse;
use OCP\IRequest;

/** Members hold up the mirror and mend it. Everybody at the table looks into it, visitors too. */
class MirrorController extends Base {
	public function __construct(
		IRequest $request,
		private Access $access,
		private MeetingService $meetings,
		private MirrorService $mirrors,
	) {
		parent::__construct(Application::APP_ID, $request);
	}

	private function call(array $room): array {
		return $this->meetings->call($room) ?? throw new Refused('not_now', 409);
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 20, period: 300)]
	public function hold(string $token, int $moment = 0, string $body = ''): JSONResponse {
		return $this->answer(function () use ($token, $moment, $body): array {
			[$room, $me] = $this->access->member($token);
			return ['id' => $this->mirrors->hold($room, $this->call($room), $me, $moment, $body)];
		});
	}

	#[PublicPage]
	#[AnonRateLimit(limit: 20, period: 60)]
	#[UserRateLimit(limit: 30, period: 60)]
	public function write(string $token, int $id, #[\SensitiveParameter] string $text = ''): JSONResponse {
		return $this->answer(function () use ($token, $id, $text): void {
			[$room, $me] = $this->access->enter($token);
			$this->mirrors->write($room, $this->call($room), $me, $id, $text);
		});
	}

	#[NoAdminRequired]
	public function turn(string $token, int $id): JSONResponse {
		return $this->answer(function () use ($token, $id): void {
			[$room, $me] = $this->access->member($token);
			$this->mirrors->turn($room, $this->call($room), $me, $id);
		});
	}

	#[NoAdminRequired]
	public function mend(string $token, int $id, int $crack = 0, int $version = -1, string $text = ''): JSONResponse {
		return $this->answer(function () use ($token, $id, $crack, $version, $text): void {
			[$room, $me] = $this->access->member($token);
			$this->mirrors->mend($room, $this->call($room), $me, $id, $crack, $version, $text);
		});
	}

	#[NoAdminRequired]
	public function judge(string $token, int $id, bool $same = false): JSONResponse {
		return $this->answer(function () use ($token, $id, $same): void {
			[$room, $me] = $this->access->member($token);
			$this->mirrors->judge($room, $this->call($room), $me, $id, $same);
		});
	}

	#[NoAdminRequired]
	public function dismiss(string $token, int $id): JSONResponse {
		return $this->answer(function () use ($token, $id): void {
			[$room, $me] = $this->access->member($token);
			$this->mirrors->dismiss($room, $this->call($room), $me, $id);
		});
	}
}
