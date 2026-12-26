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
		private \OCP\App\IAppManager $apps,
		private \OCP\L10N\IFactory $languages,
		private \OCP\IDateTimeZone $zone,
		private \Psr\Container\ContainerInterface $box,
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
			'shortcuts' => [['name' => 'Round Table', 'url' => $this->urls->linkToRoute('roundtable.page.index') . '#tables']],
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

	/** Where the app lives, for a page that starts before Nextcloud's own scripts. */
	private function place(): array {
		return ['api' => rtrim($this->urls->linkToRoute('roundtable.page.index'), '/'), 'web' => $this->urls->getWebroot()];
	}

	/** The door of the app and the parts it asks for first, so that a browser fetches them side by side. */
	private function scripts(): array {
		$js = __DIR__ . '/../../js/';
		$v = '?v=' . substr(md5($this->apps->getAppVersion(Application::APP_ID) . filemtime($js . 'roundtable-l10n-main.mjs')), 0, 8);
		$at = dirname($this->urls->linkTo(Application::APP_ID, 'js/roundtable-l10n-main.mjs')) . '/';
		$lang = substr($this->languages->findLanguage(Application::APP_ID), 0, 2);
		if (is_file($js . 'words/l10n-' . $lang . '.mjs')) {
			Util::addInitScript(Application::APP_ID, 'words/l10n-' . $lang);
		}
		Util::addInitScript(Application::APP_ID, 'roundtable-l10n-main');
		$soon = array_map(fn ($f) => 'parts/' . basename($f), glob($js . 'parts/app-*.mjs') ?: []);
		return ['main' => $at . 'roundtable-l10n-main.mjs' . $v, 'soon' => array_map(fn ($f) => $at . $f, $soon)];
	}

	/** What the page shows first travels inside it. If that fails, the app asks for it as it always could. */
	private function first(string $token, bool $chat): array {
		try {
			if ($token !== '') {
				$r = $this->box->get(RoomController::class)->state($token, '0');
				return $r->getStatus() === 200 ? ['state' => $r->getData()] : [];
			}
			if ($chat) {
				return [];
			}
			$today = new \DateTimeImmutable('today', $this->zone->getTimeZone());
			$from = $today->getTimestamp();
			$r = $this->box->get(HomeController::class)->home($from, $today->modify('+1 day')->getTimestamp()); // a day may have 23 or 25 hours
			return $r->getStatus() === 200 ? ['home' => ['from' => $from, 'data' => $r->getData()]] : [];
		} catch (\Throwable) {
			return [];
		}
	}

	private function app(string $token, bool $chat = false): Response {
		$u = $this->session->getUser();
		$this->state->provideInitialState('boot', $this->place() + ['token' => $token, 'uid' => $u?->getUID(), 'name' => $u?->getDisplayName(), 'chat' => $chat, 'max' => \OCA\RoundTable\Service\FileService::limit(), 'chats' => $chat && $u !== null ? $this->list($u->getUID()) : null] + ($u !== null ? $this->first($token, $chat) : []));
		Util::addStyle(Application::APP_ID, 'roundtable');
		return $this->prepare(new TemplateResponse(Application::APP_ID, 'main', $this->scripts()));
	}

	/** The scroll of one person. Whose it is stands behind the #, which no server ever gets to see; the page asks for it itself. */
	#[PublicPage]
	#[NoCSRFRequired]
	public function herald(string $token): Response {
		$this->state->provideInitialState('boot', $this->place() + ['token' => $token, 'uid' => null, 'name' => '', 'herald' => true]);
		Util::addStyle(Application::APP_ID, 'roundtable');
		Util::addStyle(Application::APP_ID, 'scroll');
		$r = new PublicTemplateResponse(Application::APP_ID, 'main', $this->scripts());
		$r->setHeaderTitle('Round Table');
		$r->setFooterVisible(false);
		$r->addHeader('Referrer-Policy', 'no-referrer');
		$r->addHeader('X-Robots-Tag', 'noindex, nofollow');
		return $this->prepare($r);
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
		$this->state->provideInitialState('boot', $this->place() + ['token' => $token, 'uid' => null, 'name' => '']);
		Util::addStyle(Application::APP_ID, 'roundtable');
		$r = new PublicTemplateResponse(Application::APP_ID, 'main', $this->scripts());
		$r->setHeaderTitle('Round Table');
		$r->setFooterVisible(false);
		return $this->prepare($r);
	}
}
