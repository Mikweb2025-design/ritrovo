<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Service;

use OCA\RoundTable\AppInfo\Application;
use OCA\RoundTable\Exception\Refused;
use OCP\Http\Client\IClientService;
use OCP\IAppConfig;
use OCP\IURLGenerator;
use Psr\Log\LoggerInterface;

/**
 * Notifications for the installed app while it is closed (Web Push, RFC 8030, 8291 and 8292).
 * The text is encrypted for the one browser it goes to; the browser's push service only passes it on.
 */
class PushService {
	/** Only the push services of the browsers. An address of somebody's choosing is never called. */
	private const HOSTS = '#^https://(fcm\.googleapis\.com|jmt17\.google\.com|[a-z0-9.-]+\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)/[^\s]*$#';
	private const SPKI = '3059301306072a8648ce3d020106082a8648ce3d030107034200';

	/** Which device this browser is, so that signing out can end its messages. */
	public const COOKIE = 'roundtable_push';
	/** @var list<array{0:string,1:array}> */
	private array $queue = [];

	public function __construct(
		private Db $db,
		private IAppConfig $config,
		private IClientService $clients,
		private IURLGenerator $urls,
		private LoggerInterface $log,
		private \OCP\IUserManager $users,
	) {
	}

	public static function b64(string $s): string {
		return rtrim(strtr(base64_encode($s), '+/', '-_'), '=');
	}

	public static function unb64(string $s): string {
		return (string)base64_decode(strtr($s, '-_', '+/'), true);
	}

	/** The key this server signs with; made once. */
	private function key(): \OpenSSLAsymmetricKey {
		$pem = $this->config->getValueString(Application::APP_ID, 'push_key', '', true);
		if ($pem === '') {
			openssl_pkey_export(self::fresh(), $pem);
			$this->config->setValueString(Application::APP_ID, 'push_key', $pem, true, true);
		}
		return openssl_pkey_get_private($pem) ?: throw new \RuntimeException('push key');
	}

	private static function fresh(): \OpenSSLAsymmetricKey {
		return openssl_pkey_new(['curve_name' => 'prime256v1', 'private_key_type' => OPENSSL_KEYTYPE_EC]) ?: throw new \RuntimeException('no elliptic curve keys');
	}

	/** The 65 bytes browsers call a public key. */
	private static function point(\OpenSSLAsymmetricKey $k): string {
		$ec = openssl_pkey_get_details($k)['ec'];
		return "\x04" . str_pad($ec['x'], 32, "\0", STR_PAD_LEFT) . str_pad($ec['y'], 32, "\0", STR_PAD_LEFT);
	}

	public function publicKey(): string {
		return self::b64(self::point($this->key()));
	}

	public function add(string $uid, string $endpoint, string $p256dh, string $auth): void {
		if (strlen($endpoint) > 2000 || !preg_match(self::HOSTS, $endpoint) || strlen(self::unb64($p256dh)) !== 65 || strlen(self::unb64($auth)) !== 16) {
			throw new Refused('bad_push', 400);
		}
		$hash = hash('sha256', $endpoint);
		$this->db->delete('rtv_push', ['hash' => $hash]); // whoever is signed in on this device now
		$this->db->insertNew('rtv_push', ['uid' => $uid, 'hash' => $hash, 'endpoint' => $endpoint, 'p256dh' => $p256dh, 'auth' => $auth, 'created_at' => time()]);
		foreach (array_slice($this->db->all('rtv_push', ['uid' => $uid], 'id', true), 12) as $old) {
			$this->db->delete('rtv_push', ['id' => $old['id']]);
		}
	}

	public function remove(string $uid, string $endpoint): void {
		$this->db->delete('rtv_push', ['uid' => $uid, 'hash' => hash('sha256', $endpoint)]);
	}

	/** After signing out, or with a new password: the open devices sign up again by themselves. */
	public function forget(string $uid, string $hash = ''): void {
		$this->db->delete('rtv_push', ['uid' => $uid] + ($hash !== '' ? ['hash' => $hash] : []));
	}

	/** @param array{title:string,body:string,url:string,tag:string,call?:bool} $what sent when the answer to the browser is out */
	public function later(string $uid, array $what): void {
		if ($this->queue === []) {
			register_shutdown_function(function (): void {
				if (function_exists('fastcgi_finish_request')) {
					fastcgi_finish_request();
				}
				$this->flush();
			});
		}
		$this->queue[] = [$uid, $what];
	}

	public function flush(): void {
		$queue = $this->queue;
		$this->queue = [];
		$until = microtime(true) + 20;
		foreach ($queue as [$uid, $what]) {
			if (!$this->users->get($uid)?->isEnabled()) {
				continue;
			}
			// The number on the icon of the installed app: conversations with something new in them.
			$mine = array_column(array_filter($this->db->all('rtv_members', ['uid' => $uid]), fn ($m) => $m['notify'] !== 'none'), null, 'room_id');
			$new = array_filter($this->db->unread($uid, array_keys($mine)));
			// Put away until something new comes: only then does it count again.
			$last = $this->db->latest(array_keys($new));
			$what['unread'] = count(array_filter(array_keys($new), fn ($r) => $mine[$r]['hidden'] === 0 || ($last[$r]['id'] ?? 0) > $mine[$r]['hidden']));
			// A device that has not been back for two months is no longer in use, or no longer allowed in.
			foreach ($this->db->all('rtv_push', ['uid' => $uid, 'created_at' => ['>', time() - 60 * 86400]]) as $s) {
				if (microtime(true) > $until) {
					return;
				}
				$this->send($s, $what);
			}
		}
	}

	private function send(array $s, array $what): void {
		try {
			$what['body'] = mb_strcut($what['body'], 0, 1200);
			$what['title'] = mb_strcut($what['title'], 0, 300);
			$body = self::seal(json_encode($what, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE), self::unb64($s['p256dh']), self::unb64($s['auth']));
			$r = $this->clients->newClient()->post($s['endpoint'], ['body' => $body, 'timeout' => 5, 'http_errors' => false, 'headers' => [
				'Content-Type' => 'application/octet-stream', 'Content-Encoding' => 'aes128gcm', 'TTL' => !empty($what['call']) ? '60' : '86400',
				'Urgency' => !empty($what['call']) ? 'high' : 'normal', 'Authorization' => $this->vapid($s['endpoint']),
			]]);
			if (in_array($r->getStatusCode(), [401, 403, 404, 410], true)) {
				$this->db->delete('rtv_push', ['id' => $s['id']]);
			} elseif ($r->getStatusCode() >= 400) {
				$this->log->warning('A push service refused a notification: ' . $r->getStatusCode(), ['app' => Application::APP_ID]);
			}
		} catch (\Throwable $e) {
			$this->log->info('A notification could not be pushed', ['app' => Application::APP_ID, 'exception' => $e]);
		}
	}

	private function vapid(string $endpoint): string {
		$claim = self::b64('{"typ":"JWT","alg":"ES256"}') . '.' . self::b64(json_encode(['aud' => 'https://' . parse_url($endpoint, PHP_URL_HOST), 'exp' => time() + 43200, 'sub' => $this->urls->getAbsoluteURL('/')], JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR));
		$key = $this->key();
		openssl_sign($claim, $der, $key, OPENSSL_ALGO_SHA256);
		return 'vapid t=' . $claim . '.' . self::b64(self::raw($der)) . ', k=' . self::b64(self::point($key));
	}

	/** From the two numbers as OpenSSL writes them to 32 bytes each. */
	public static function raw(string $der): string {
		$out = '';
		$at = 2;
		for ($i = 0; $i < 2; $i++) {
			$len = ord($der[$at + 1]);
			$out .= str_pad(ltrim(substr($der, $at + 2, $len), "\0"), 32, "\0", STR_PAD_LEFT);
			$at += 2 + $len;
		}
		return $out;
	}

	public static function seal(string $text, string $to, string $auth): string {
		$own = self::fresh();
		$from = self::point($own);
		$pem = "-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode(hex2bin(self::SPKI) . $to), 64, "\n") . "-----END PUBLIC KEY-----\n";
		$peer = openssl_pkey_get_public($pem) ?: throw new \RuntimeException('bad browser key');
		$shared = openssl_pkey_derive($peer, $own, 32) ?: throw new \RuntimeException('no shared secret');
		$ikm = hash_hkdf('sha256', $shared, 32, "WebPush: info\0" . $to . $from, $auth);
		$salt = random_bytes(16);
		$cipher = openssl_encrypt($text . "\x02", 'aes-128-gcm', hash_hkdf('sha256', $ikm, 16, "Content-Encoding: aes128gcm\0", $salt), OPENSSL_RAW_DATA,
			hash_hkdf('sha256', $ikm, 12, "Content-Encoding: nonce\0", $salt), $tag);
		return $salt . pack('N', 4096) . chr(65) . $from . $cipher . $tag;
	}
}
