<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Settings;

use OCA\RoundTable\AppInfo\Application;
use OCA\RoundTable\Service\Ai;
use OCA\RoundTable\Service\MediaService;
use OCA\RoundTable\Service\SpeechService;
use OCP\App\IAppManager;
use OCP\AppFramework\Http\ContentSecurityPolicy;
use OCP\AppFramework\Http\TemplateResponse;
use OCP\AppFramework\Services\IAppConfig;
use OCP\Security\IContentSecurityPolicyManager;
use OCP\Settings\ISettings;
use OCP\Util;

class Admin implements ISettings {
	public function __construct(
		private IAppConfig $config,
		private MediaService $media,
		private SpeechService $speech,
		private Ai $ai,
		private IAppManager $apps,
		private IContentSecurityPolicyManager $policies,
	) {
	}

	public function getForm(): TemplateResponse {
		Util::addScript(Application::APP_ID, 'admin', 'core');
		Util::addStyle(Application::APP_ID, 'ring');
		$server = $this->media->server()['url'] ?? '';
		if ($server !== '') {
			// The test button talks to the media server from this page.
			$policy = new ContentSecurityPolicy();
			$policy->addAllowedConnectDomain((string)preg_replace('#^http(s?)://([^/]+).*$#', 'ws$1://$2', $server));
			$this->policies->addDefaultPolicy($policy);
		}
		return new TemplateResponse(Application::APP_ID, 'admin', [
			'ai' => $this->ai->view(),
			'autoMinutes' => $this->config->getAppValueBool('auto_minutes', true),
			'quick' => $this->speech->quickOnes(),
			'live' => $this->config->getAppValueString('live_provider'),
			'isLive' => $this->speech->isLive(),
			'useTalk' => $this->config->getAppValueBool('use_talk', true),
			'talk' => $this->apps->isEnabledForAnyone('spreed'),
			'server' => $server,
			'backend' => $this->media->backendUrl(),
			'ice' => count($this->media->ice(time())),
			'stun' => $this->config->getAppValueString('stun'),
			'turnHost' => $this->config->getAppValueString('turn_host'),
			'hasTurn' => $this->config->getAppValueString('turn_secret') !== '',
			'hpbUrl' => $this->config->getAppValueString('hpb_url'),
			'hasHpb' => $this->config->getAppValueString('hpb_secret') !== '',
		]);
	}

	public function getSection(): string {
		return Application::APP_ID;
	}

	public function getPriority(): int {
		return 50;
	}
}
