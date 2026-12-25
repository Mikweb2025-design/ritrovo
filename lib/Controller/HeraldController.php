<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Controller;

use OCA\RoundTable\AppInfo\Application;
use OCA\RoundTable\Service\Access;
use OCA\RoundTable\Service\HeraldService;
use OCP\AppFramework\Http\Attribute\AnonRateLimit;
use OCP\AppFramework\Http\Attribute\BruteForceProtection;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\PublicPage;
use OCP\AppFramework\Http\Attribute\UserRateLimit;
use OCP\AppFramework\Http\JSONResponse;
use OCP\IRequest;

/** The herald: sending the scrolls, and the few things one can do with one's own. */
class HeraldController extends Base {
	public function __construct(
		IRequest $request,
		private Access $access,
		private HeraldService $herald,
	) {
		parent::__construct(Application::APP_ID, $request);
	}

	#[NoAdminRequired]
	public function view(string $token): JSONResponse {
		return $this->answer(fn () => ['scroll' => $this->herald->view($this->access->moderator($token)[0])]);
	}

	/** @param string[] $to */
	#[NoAdminRequired]
	#[UserRateLimit(limit: 12, period: 600)]
	public function send(string $token, array $to = []): JSONResponse {
		return $this->answer(function () use ($token, $to): array {
			[$room, $me] = $this->access->moderator($token);
			return $this->herald->send($room, $me, $to);
		});
	}

	#[PublicPage]
	#[AnonRateLimit(limit: 40, period: 60)]
	#[UserRateLimit(limit: 60, period: 60)]
	#[BruteForceProtection(action: 'roundtable')]
	public function open(string $token, #[\SensitiveParameter] string $code = ''): JSONResponse {
		return $this->answer(fn () => $this->herald->open($token, $code));
	}

	#[PublicPage]
	#[AnonRateLimit(limit: 60, period: 60)]
	#[UserRateLimit(limit: 60, period: 60)]
	#[BruteForceProtection(action: 'roundtable')]
	public function vow(string $token, #[\SensitiveParameter] string $code = '', int $id = 0, string $say = ''): JSONResponse {
		return $this->answer(function () use ($token, $code, $id, $say): void {
			$this->herald->vow($token, $code, $id, $say);
		});
	}

	#[PublicPage]
	#[AnonRateLimit(limit: 20, period: 60)]
	#[UserRateLimit(limit: 20, period: 60)]
	#[BruteForceProtection(action: 'roundtable')]
	public function seal(string $token, #[\SensitiveParameter] string $code = '', string $remark = ''): JSONResponse {
		return $this->answer(fn () => $this->herald->seal($token, $code, $remark));
	}
}
