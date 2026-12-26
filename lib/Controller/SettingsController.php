<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Controller;

use OCA\RoundTable\AppInfo\Application;
use OCA\RoundTable\Exception\Refused;
use OCA\RoundTable\Service\Ai;
use OCA\RoundTable\Service\MediaService;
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
	public function save(bool $useTalk = true, string $stun = '', string $turnHost = '', ?string $turnSecret = null, string $hpbUrl = '', ?string $hpbSecret = null, ?string $live = null): JSONResponse {
		return $this->answer(function () use ($useTalk, $stun, $turnHost, $turnSecret, $hpbUrl, $hpbSecret, $live): void {
			// "cloud.example.org/…" means https, as everywhere else. What is no address at all must not silently throw away the working one.
			$hpb = trim($hpbUrl);
			if ($hpb !== '' && !str_contains($hpb, '://')) {
				$hpb = 'https://' . $hpb;
			}
			if ($hpb !== '' && (!preg_match('#^(https?|wss?)://[^/\s]+#', $hpb) || preg_match('/\s/', $hpb))) {
				throw new Refused('bad_address', 400);
			}
			$stuns = preg_split('/[\s,]+/', $stun, -1, PREG_SPLIT_NO_EMPTY) ?: [];
			$hosts = array_map(MediaService::host(...), $stuns);
			$turn = trim($turnHost) === '' ? '' : MediaService::host(trim($turnHost));
			if (in_array('', $hosts, true) || ($turn === '' && trim($turnHost) !== '')) {
				throw new Refused('bad_host', 400); // with a wrong one no browser would begin a call at all
			}
			if ($live !== null) { // the choice is only on the page while it matters
				$this->config->setAppValueString('live_provider', mb_substr(trim($live), 0, 200));
			}
			$this->config->setAppValueBool('use_talk', $useTalk);
			$this->config->setAppValueString('stun', implode(',', $hosts));
			$this->config->setAppValueString('turn_host', $turn);
			$this->config->setAppValueString('hpb_url', (string)preg_replace('#^ws#', 'http', $hpb));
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
