<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Ritrovo\Controller;

use OCA\Ritrovo\AppInfo\Application;
use OCA\Ritrovo\Service\Access;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http\Attribute\BruteForceProtection;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\Attribute\PublicPage;
use OCP\AppFramework\Http\ContentSecurityPolicy;
use OCP\AppFramework\Http\FeaturePolicy;
use OCP\AppFramework\Http\Response;
use OCP\AppFramework\Http\Template\PublicTemplateResponse;
use OCP\AppFramework\Http\TemplateResponse;
use OCP\AppFramework\Services\IInitialState;
use OCP\IRequest;
use OCP\IUserSession;
use OCP\Util;

class PageController extends Controller {
	public function __construct(
		IRequest $request,
		private Access $access,
		private IInitialState $state,
		private IUserSession $session,
		private \OCA\Ritrovo\Service\MediaService $media,
	) {
		parent::__construct(Application::APP_ID, $request);
	}

	private function prepare(Response $r): Response {
		$csp = new ContentSecurityPolicy();
		$csp->addAllowedMediaDomain('blob:')->addAllowedMediaDomain('mediastream:')->addAllowedImageDomain('blob:')->addAllowedWorkerSrcDomain('blob:');
		$csp->allowEvalWasm();
		$server = $this->media->server();
		if ($server !== null) {
			$host = preg_replace('#^http#', 'ws', $server['url']);
			$csp->addAllowedConnectDomain((string)preg_replace('#^(wss?://[^/]+).*$#', '$1', $host));
		}
		$r->setContentSecurityPolicy($csp);
		$fp = new FeaturePolicy();
		$fp->addAllowedCameraDomain('\'self\'')->addAllowedMicrophoneDomain('\'self\'')->addAllowedAutoplayDomain('\'self\'')->addAllowedFullScreenDomain('\'self\'');
		$r->setFeaturePolicy($fp);
		return $r;
	}

	#[NoAdminRequired]
	#[NoCSRFRequired]
	public function index(): Response {
		return $this->app('');
	}

	private function app(string $token): Response {
		$u = $this->session->getUser();
		$this->state->provideInitialState('boot', ['token' => $token, 'uid' => $u?->getUID(), 'name' => $u?->getDisplayName()]);
		Util::addStyle(Application::APP_ID, 'ritrovo');
		Util::addScript(Application::APP_ID, 'ritrovo-main');
		return $this->prepare(new TemplateResponse(Application::APP_ID, 'main'));
	}

	#[PublicPage]
	#[NoCSRFRequired]
	#[BruteForceProtection(action: 'ritrovo')]
	public function room(string $token): Response {
		if ($this->session->isLoggedIn()) {
			return $this->app($token);
		}
		try {
			$room = $this->access->room($token);
			$ok = $room['guests'] === 1;
		} catch (\OCA\Ritrovo\Exception\Refused) {
			$ok = false;
		}
		if (!$ok) {
			// The same answer for a closed and an unknown room, so links cannot be probed.
			$r = new PublicTemplateResponse(Application::APP_ID, 'closed');
			$r->setStatus(404);
			$r->throttle(['action' => 'ritrovo']);
			return $r;
		}
		$this->state->provideInitialState('boot', ['token' => $token, 'uid' => null, 'name' => '']);
		Util::addStyle(Application::APP_ID, 'ritrovo');
		Util::addScript(Application::APP_ID, 'ritrovo-main');
		$r = new PublicTemplateResponse(Application::APP_ID, 'main');
		$r->setHeaderTitle('Round Table');
		$r->setFooterVisible(false);
		return $this->prepare($r);
	}
}
