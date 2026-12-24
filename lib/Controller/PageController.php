<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Controller;

use OCA\RoundTable\AppInfo\Application;
use OCA\RoundTable\Service\Access;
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
		private \OCA\RoundTable\Service\MediaService $media,
		private \OCP\IURLGenerator $urls,
		private \OCA\RoundTable\Service\ChatService $chats,
	) {
		parent::__construct(Application::APP_ID, $request);
	}

	private function prepare(Response $r): Response {
		$csp = new ContentSecurityPolicy();
		$csp->addAllowedMediaDomain('blob:')->addAllowedMediaDomain('mediastream:')->addAllowedImageDomain('blob:')->addAllowedWorkerSrcDomain('blob:')->addAllowedWorkerSrcDomain('\'self\'')->addAllowedMediaDomain('\'self\'');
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

	#[NoAdminRequired]
	#[NoCSRFRequired]
	public function chat(): Response {
		return $this->app('', true);
	}

	#[NoAdminRequired]
	#[NoCSRFRequired]
	public function chatRoom(string $token): Response {
		return $this->app($token, true);
	}

	/** What makes a browser offer to install the chat. */
	#[PublicPage]
	#[NoCSRFRequired]
	public function manifest(): Response {
		$home = $this->urls->linkToRoute('roundtable.page.chat');
		$icon = fn (int $size, string $purpose) => ['src' => $this->urls->imagePath(Application::APP_ID, 'pwa-' . ($purpose === 'maskable' ? 'mask-' : '') . $size . '.png'), 'sizes' => $size . 'x' . $size, 'type' => 'image/png', 'purpose' => $purpose];
		$r = new \OCP\AppFramework\Http\DataDisplayResponse(json_encode([
			'id' => $home, 'name' => 'Round Table Chat', 'short_name' => 'Round Table', 'start_url' => $home, 'scope' => ($this->urls->getWebroot() ?: '') . '/', 'display' => 'standalone',
			'background_color' => '#12142b', 'theme_color' => '#12142b', 'categories' => ['productivity', 'social'],
			'icons' => [$icon(192, 'any'), $icon(512, 'any'), $icon(512, 'maskable')],
			// Photos from the gallery of a phone, straight into a conversation. The worker takes them in.
			'share_target' => ['action' => $home . '/shared', 'method' => 'POST', 'enctype' => 'multipart/form-data', 'params' => ['title' => 'title', 'text' => 'text', 'url' => 'url', 'files' => [['name' => 'files', 'accept' => ['*/*']]]]],
			'shortcuts' => [['name' => 'Round Table', 'url' => $this->urls->linkToRoute('roundtable.page.index')]],
		], JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR), 200, ['Content-Type' => 'application/manifest+json']);
		$r->cacheFor(3600);
		return $r;
	}

	/** The worker has to come from the app's own address to be allowed to look after it. */
	#[PublicPage]
	#[NoCSRFRequired]
	public function worker(): Response {
		$r = new \OCP\AppFramework\Http\DataDisplayResponse((string)file_get_contents(__DIR__ . '/../../js/roundtable-worker.js'), 200,
			['Content-Type' => 'text/javascript; charset=utf-8', 'Service-Worker-Allowed' => rtrim($this->urls->linkToRoute('roundtable.page.index'), '/') . '/', 'Cache-Control' => 'no-cache']);
		$r->setContentSecurityPolicy(new ContentSecurityPolicy()); // it fetches the pages of the app itself
		return $r;
	}

	/** The page also opens when the list does not; the app asks again by itself. */
	private function list(string $uid): ?array {
		try {
			return $this->chats->list($uid);
		} catch (\Throwable) {
			return null;
		}
	}

	private function app(string $token, bool $chat = false): Response {
		$u = $this->session->getUser();
		$this->state->provideInitialState('boot', ['token' => $token, 'uid' => $u?->getUID(), 'name' => $u?->getDisplayName(), 'chat' => $chat, 'max' => \OCA\RoundTable\Service\FileService::limit(), 'chats' => $chat && $u !== null ? $this->list($u->getUID()) : null]);
		Util::addStyle(Application::APP_ID, 'roundtable');
		Util::addScript(Application::APP_ID, 'roundtable-main');
		return $this->prepare(new TemplateResponse(Application::APP_ID, 'main'));
	}

	#[PublicPage]
	#[NoCSRFRequired]
	#[BruteForceProtection(action: 'roundtable')]
	public function room(string $token): Response {
		if ($this->session->isLoggedIn()) {
			return $this->app($token);
		}
		try {
			$room = $this->access->room($token);
			$ok = $room['guests'] === 1;
		} catch (\OCA\RoundTable\Exception\Refused) {
			$ok = false;
		}
		if (!$ok) {
			// The same answer for a closed and an unknown room, so links cannot be probed.
			$r = new PublicTemplateResponse(Application::APP_ID, 'closed');
			$r->setStatus(404);
			$r->throttle(['action' => 'roundtable']);
			return $r;
		}
		$this->state->provideInitialState('boot', ['token' => $token, 'uid' => null, 'name' => '']);
		Util::addStyle(Application::APP_ID, 'roundtable');
		Util::addScript(Application::APP_ID, 'roundtable-main');
		$r = new PublicTemplateResponse(Application::APP_ID, 'main');
		$r->setHeaderTitle('Round Table');
		$r->setFooterVisible(false);
		return $this->prepare($r);
	}
}
