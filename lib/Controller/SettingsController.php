<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Ritrovo\Controller;

use OCA\Ritrovo\AppInfo\Application;
use OCP\AppFramework\Http\Attribute\PasswordConfirmationRequired;
use OCP\AppFramework\Http\JSONResponse;
use OCP\AppFramework\Services\IAppConfig;
use OCP\IRequest;

class SettingsController extends Base {
	public function __construct(
		IRequest $request,
		private IAppConfig $config,
	) {
		parent::__construct(Application::APP_ID, $request);
	}

	/** Admins only: no NoAdminRequired attribute on purpose. */
	#[PasswordConfirmationRequired]
	public function save(bool $useTalk = true, string $stun = '', string $turnHost = '', ?string $turnSecret = null, string $hpbUrl = '', ?string $hpbSecret = null): JSONResponse {
		return $this->answer(function () use ($useTalk, $stun, $turnHost, $turnSecret, $hpbUrl, $hpbSecret): void {
			$this->config->setAppValueBool('use_talk', $useTalk);
			$this->config->setAppValueString('stun', trim($stun));
			$this->config->setAppValueString('turn_host', trim($turnHost));
			$this->config->setAppValueString('hpb_url', preg_match('#^(https?|wss?)://#', trim($hpbUrl)) ? preg_replace('#^ws#', 'http', trim($hpbUrl)) : '');
			// An empty field keeps the stored secret; the page never shows it.
			if ($turnSecret) {
				$this->config->setAppValueString('turn_secret', $turnSecret, sensitive: true);
			}
			if ($hpbSecret) {
				$this->config->setAppValueString('hpb_secret', $hpbSecret, sensitive: true);
			}
		});
	}
}
