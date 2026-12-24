<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Controller;

use OCA\RoundTable\AppInfo\Application;
use OCA\RoundTable\Exception\Refused;
use OCA\RoundTable\Service\Ai;
use OCP\AppFramework\Http\Attribute\PasswordConfirmationRequired;
use OCP\AppFramework\Http\JSONResponse;
use OCP\AppFramework\Services\IAppConfig;
use OCP\IRequest;

class SettingsController extends Base {
	public function __construct(
		IRequest $request,
		private IAppConfig $config,
		private Ai $ai,
	) {
		parent::__construct(Application::APP_ID, $request);
	}

	/** Admins only, like everything here. */
	#[PasswordConfirmationRequired]
	public function ais(#[\SensitiveParameter] array $ais = [], string $speech = '', string $text = '', bool $minutes = true, string $voice = ''): JSONResponse {
		return $this->answer(function () use ($ais, $speech, $text, $minutes, $voice): array {
			$this->config->setAppValueBool('auto_minutes', $minutes);
			$this->ai->save($ais, $speech, $text, $voice);
			return $this->ai->view();
		});
	}

	#[PasswordConfirmationRequired]
	public function models(#[\SensitiveParameter] array $ai = []): JSONResponse {
		return $this->answer(function () use ($ai): array {
			try {
				return ['models' => $this->ai->models($ai)];
			} catch (Refused $e) {
				throw $e;
			} catch (\Throwable $e) {
				return ['models' => [], 'problem' => mb_substr($e->getMessage(), 0, 300)];
			}
		});
	}

	/** Admins only: no NoAdminRequired attribute on purpose. */
	#[PasswordConfirmationRequired]
	public function save(bool $useTalk = true, string $stun = '', string $turnHost = '', ?string $turnSecret = null, string $hpbUrl = '', ?string $hpbSecret = null, string $live = ''): JSONResponse {
		return $this->answer(function () use ($useTalk, $stun, $turnHost, $turnSecret, $hpbUrl, $hpbSecret, $live): void {
			$this->config->setAppValueString('live_provider', mb_substr(trim($live), 0, 200));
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
