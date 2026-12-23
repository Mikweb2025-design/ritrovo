<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Ritrovo\Service;

use OCP\App\IAppManager;
use OCP\AppFramework\Services\IAppConfig;
use OCP\IAppConfig as IGlobalConfig;
use OCP\Exceptions\AppConfigTypeConflictException;
use OCP\Http\Client\IClientService;
use OCP\IURLGenerator;

/**
 * Finds out how browsers can reach each other: STUN/TURN and, when available, the media server
 * that Nextcloud Talk already uses. Settings of Talk are only read, never written.
 */
class MediaService {
	public function __construct(
		private IAppConfig $config,
		private IGlobalConfig $global,
		private IAppManager $apps,
		private IURLGenerator $urls,
		private IClientService $http,
	) {
	}

	/** Talk's own settings, read each time so that a change there counts here at once. The fallback is Talk's own default. */
	private function talk(string $key, array $default = []): array {
		if (!$this->config->getAppValueBool('use_talk', true) || !$this->apps->isEnabledForAnyone('spreed')) {
			return [];
		}
		try {
			return json_decode($this->global->getValueString('spreed', $key, ''), true) ?? $default;
		} catch (AppConfigTypeConflictException) {
			// Newer versions of Talk declare some of their settings as lists.
			return $this->global->getValueArray('spreed', $key, $default);
		}
	}

	/** @return array{url:string,secret:string,verify:bool}|null */
	public function server(): ?array {
		$url = $this->config->getAppValueString('hpb_url');
		$secret = $this->config->getAppValueString('hpb_secret');
		$verify = true;
		if ($url === '' || $secret === '') {
			$t = $this->talk('signaling_servers');
			$url = (string)($t['servers'][0]['server'] ?? '');
			$secret = (string)($t['secret'] ?? '');
			$verify = !empty($t['servers'][0]['verify']);
		}
		return $url !== '' && $secret !== '' ? ['url' => rtrim($url, '/'), 'secret' => $secret, 'verify' => $verify] : null;
	}

	/** @return list<array{urls:list<string>,username?:string,credential?:string}> */
	public function ice(int $now): array {
		$out = [];
		$stun = array_values(array_filter(array_map('trim', explode(',', $this->config->getAppValueString('stun'))))) ?: $this->talk('stun_servers', ['stun.nextcloud.com:443']);
		foreach ($stun as $s) {
			$out[] = ['urls' => ['stun:' . preg_replace('/^stuns?:/', '', (string)$s)]];
		}
		$turn = $this->talk('turn_servers');
		if ($this->config->getAppValueString('turn_host') !== '') {
			$turn = [['schemes' => 'turn', 'server' => $this->config->getAppValueString('turn_host'), 'secret' => $this->config->getAppValueString('turn_secret'), 'protocols' => 'udp,tcp']];
		}
		foreach ($turn as $t) {
			if (empty($t['server']) || empty($t['secret'])) {
				continue;
			}
			$user = ($now + 86400) . ':' . bin2hex(random_bytes(8));
			$urls = [];
			foreach (explode(',', $t['schemes'] ?? 'turn') as $scheme) {
				foreach (explode(',', $t['protocols'] ?? 'udp') as $proto) {
					$urls[] = trim($scheme) . ':' . $t['server'] . '?transport=' . trim($proto);
				}
			}
			$out[] = ['urls' => $urls, 'username' => $user, 'credential' => base64_encode(hash_hmac('sha1', $user, (string)$t['secret'], true))];
		}
		return $out;
	}

	public function backendUrl(): string {
		// With index.php on purpose: that way every web server set-up finds it.
		return $this->urls->getAbsoluteURL('/index.php/apps/ritrovo/api/signaling/backend');
	}

	/** Every group of a call is a room of its own there. */
	public function place(string $token, int $group): string {
		return 'ritrovo-' . $token . ($group > 0 ? '-g' . $group : '');
	}

	/** Only who is known to be in the call may hear the others; the media server learns it from here. */
	public function entered(string $place, string $sid): void {
		$server = $this->server();
		if ($server === null) {
			return;
		}
		$one = [['sessionId' => $sid, 'nextcloudSessionId' => $sid, 'inCall' => 7, 'lastPing' => time()]];
		$body = json_encode(['type' => 'incall', 'incall' => ['incall' => 7, 'changed' => $one, 'users' => $one]], JSON_THROW_ON_ERROR);
		$random = bin2hex(random_bytes(32));
		$this->http->newClient()->post($server['url'] . '/api/v1/room/' . $place, [
			'body' => $body,
			'headers' => ['Content-Type' => 'application/json', 'Spreed-Signaling-Random' => $random, 'Spreed-Signaling-Checksum' => hash_hmac('sha256', $random . $body, $server['secret']), 'Spreed-Signaling-Backend' => $this->backendUrl()],
			'verify' => $server['verify'],
			'timeout' => 8,
			'nextcloud' => ['allow_local_address' => true], // the administrator chose this address, often one in the own network
		]);
	}

	/** A short-lived proof that this browser session may enter this room on the media server. */
	public function ticket(string $sid, string $token, string $secret, int $now): string {
		$body = $sid . '.' . $token . '.' . ($now + 3600);
		return $body . '.' . hash_hmac('sha256', 'ritrovo|' . $body, $secret);
	}

	/** @return array{0:string,1:string}|null session id and room token */
	public function readTicket(string $ticket, string $secret, int $now): ?array {
		$p = explode('.', $ticket);
		if (count($p) !== 4 || (int)$p[2] < $now || !hash_equals(hash_hmac('sha256', "ritrovo|$p[0].$p[1].$p[2]", $secret), $p[3])) {
			return null;
		}
		return [$p[0], $p[1]];
	}

	public function checksumOk(string $random, string $checksum, string $body, string $secret): bool {
		return strlen($random) >= 32 && hash_equals(hash_hmac('sha256', $random . $body, $secret), strtolower($checksum));
	}
}
