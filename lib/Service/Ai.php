<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Service;

use OCA\RoundTable\Exception\Refused;
use OCP\AppFramework\Services\IAppConfig;
use OCP\Http\Client\IClientService;

/**
 * The AI services the administrator connected to Round Table itself, next to those of Nextcloud.
 * Two ways of talking are known: the one of OpenAI, which nearly everybody understands, and the one of Claude.
 */
class Ai {
	/** @var list<array>|null */
	private ?array $all = null;

	public function __construct(
		private IAppConfig $config,
		private IClientService $http,
	) {
	}

	/** @return list<array{id:string,name:string,kind:string,url:string,key:string,speech:string,text:string}> */
	private function all(): array {
		return $this->all ??= json_decode($this->config->getAppValueString('ais', '[]'), true) ?: [];
	}

	private function get(string $id): ?array {
		foreach ($this->all() as $a) {
			if ($a['id'] === $id && $id !== '') {
				return $a;
			}
		}
		return null;
	}

	public function forSpeech(): ?array {
		$a = $this->get($this->config->getAppValueString('ai_speech'));
		return $a !== null && $a['speech'] !== '' ? $a : null;
	}

	public function forText(): ?array {
		$a = $this->get($this->config->getAppValueString('ai_text'));
		return $a !== null && $a['text'] !== '' ? $a : null;
	}

	public function forVoice(): ?array {
		$a = $this->get($this->config->getAppValueString('ai_voice'));
		return $a !== null && ($a['voice'] ?? '') !== '' ? $a : null;
	}

	/**
	 * What the administrator wrote about voices: "tts-1@alloy/nova" for every language, or one model for each,
	 * "it=voice-it-paola-medium, de=voice-de-thorsten-medium".
	 * @return array<string,array{0:string,1:list<string>}> by language, "*" for all others
	 */
	public static function voices(string $spec): array {
		$out = [];
		foreach (explode(',', $spec) as $part) {
			if (preg_match('/^\s*(?:([a-z]{2,3}|\*)\s*=\s*)?([^\s=@]+)(?:@(\S+))?\s*$/', $part, $m)) {
				$out[($m[1] ?? '') ?: '*'] = [$m[2], array_values(array_filter(explode('/', $m[3] ?? '')))];
			}
		}
		return $out;
	}

	/** Reads words aloud. `who` keeps the same voice for the same person. */
	public function say(#[\SensitiveParameter] array $a, string $text, string $lang, int $who): string {
		$all = self::voices($a['voice']);
		[$model, $voices] = $all[$lang] ?? $all['*'] ?? throw new Refused('no_ai', 409);
		$sound = $this->fetch($a, 'POST', '/audio/speech', ['json' => ['model' => $model, 'input' => $text, 'response_format' => 'wav'] + ($voices ? ['voice' => $voices[$who % count($voices)]] : [])], 20);
		if (strlen($sound) < 100 || strlen($sound) > 8_000_000 || !(str_starts_with($sound, 'RIFF') || str_starts_with($sound, 'ID3') || str_starts_with($sound, 'OggS') || $sound[0] === "\xFF")) {
			throw new \RuntimeException('AI service sent no sound');
		}
		return $sound;
	}

	/** For the settings page. A key never leaves the server again. */
	public function view(): array {
		return ['ais' => array_map(fn ($a) => ['key' => '', 'hasKey' => $a['key'] !== ''] + $a, $this->all()), 'speech' => $this->config->getAppValueString('ai_speech'), 'text' => $this->config->getAppValueString('ai_text'), 'voice' => $this->config->getAppValueString('ai_voice')];
	}

	private function clean(#[\SensitiveParameter] array $a): array {
		$url = rtrim(trim((string)($a['url'] ?? '')), '/');
		if (!preg_match('#^https?://[^\s/?\#@]+(/[^\s?\#]*)?$#', $url)) {
			throw new Refused('bad_address', 400);
		}
		$id = preg_match('/^[a-z0-9]{4,20}$/', (string)($a['id'] ?? '')) ? $a['id'] : bin2hex(random_bytes(5));
		$old = $this->get($id);
		$key = trim((string)($a['key'] ?? ''));
		// A stored key only ever goes to the address it was entered for.
		return ['id' => $id, 'name' => mb_substr(trim((string)($a['name'] ?? '')), 0, 60) ?: (string)parse_url($url, PHP_URL_HOST), 'kind' => ($a['kind'] ?? '') === 'claude' ? 'claude' : 'openai', 'url' => $url,
			'key' => $key !== '' ? $key : ($old !== null && $old['url'] === $url ? $old['key'] : ''),
			'speech' => ($a['kind'] ?? '') === 'claude' ? '' : mb_substr(trim((string)($a['speech'] ?? '')), 0, 120), 'text' => mb_substr(trim((string)($a['text'] ?? '')), 0, 120),
			'voice' => ($a['kind'] ?? '') === 'claude' ? '' : mb_substr(trim((string)($a['voice'] ?? '')), 0, 600)];
	}

	public function save(#[\SensitiveParameter] array $ais, string $speech, string $text, string $voice = ''): void {
		$all = array_map(fn ($a) => $this->clean((array)$a), array_slice(array_values($ais), 0, 20));
		$this->config->setAppValueString('ais', json_encode($all, JSON_THROW_ON_ERROR), sensitive: true);
		$ids = array_column($all, 'id');
		$this->config->setAppValueString('ai_speech', in_array($speech, $ids, true) ? $speech : '');
		$this->config->setAppValueString('ai_text', in_array($text, $ids, true) ? $text : '');
		$this->config->setAppValueString('ai_voice', in_array($voice, $ids, true) ? $voice : '');
		$this->all = $all;
	}

	/** Asks a service, saved or not yet, which models it has. */
	public function models(#[\SensitiveParameter] array $raw): array {
		$a = $this->clean($raw);
		$r = $this->ask($a, 'GET', '/models', ['query' => $a['kind'] === 'claude' ? ['limit' => 100] : []], 15);
		$ids = array_values(array_filter(array_map(fn ($m) => (string)($m['id'] ?? ''), $r['data'] ?? [])));
		sort($ids);
		return $ids;
	}

	private function ask(#[\SensitiveParameter] array $a, string $method, string $path, #[\SensitiveParameter] array $o, int $timeout): array {
		$data = json_decode($this->fetch($a, $method, $path, $o, $timeout), true);
		return is_array($data) ? $data : throw new \RuntimeException('AI service answered something else than expected');
	}

	private function fetch(#[\SensitiveParameter] array $a, string $method, string $path, #[\SensitiveParameter] array $o, int $timeout): string {
		$base = $a['url'];
		if ($a['kind'] === 'claude' && !str_ends_with($base, '/v1')) {
			$base .= '/v1';
		}
		$head = $a['kind'] === 'claude' ? ['x-api-key' => $a['key'], 'anthropic-version' => '2023-06-01'] : ($a['key'] !== '' ? ['Authorization' => 'Bearer ' . $a['key']] : []);
		// The administrator chose the address; a service in the own network is as welcome as any other.
		try {
			$r = $this->http->newClient()->request($method, $base . $path, $o + ['headers' => $head, 'timeout' => $timeout, 'connect_timeout' => 5, 'http_errors' => false, 'allow_redirects' => false, 'nextcloud' => ['allow_local_address' => true]]);
		} catch (\Throwable $e) {
			// The original error carries the request with its key; that must not reach the log.
			throw new \RuntimeException('AI service not reachable (' . (new \ReflectionClass($e))->getShortName() . ')');
		}
		$body = $r->getBody();
		$body = is_resource($body) ? (string)stream_get_contents($body) : (string)$body;
		if ($r->getStatusCode() !== 200) {
			$data = json_decode($body, true);
			$why = $data['error']['message'] ?? $data['messages'][0]['message'] ?? $data['message'] ?? '';
			throw new \RuntimeException('AI service answered ' . $r->getStatusCode() . (is_string($why) && $why !== '' ? ': ' . mb_substr($why, 0, 200) : ''));
		}
		return $body;
	}

	public function hear(#[\SensitiveParameter] array $a, #[\SensitiveParameter] string $sound, string $ext, string $lang, string $hint = ''): string {
		$parts = [['name' => 'model', 'contents' => $a['speech']], ['name' => 'file', 'contents' => $sound, 'filename' => 'speech.' . $ext]];
		if ($lang !== '') {
			$parts[] = ['name' => 'language', 'contents' => $lang];
		}
		if ($hint !== '') {
			$parts[] = ['name' => 'prompt', 'contents' => $hint]; // names and topics, so that they are spelled right
		}
		return (string)($this->ask($a, 'POST', '/audio/transcriptions', ['multipart' => $parts], 60)['text'] ?? '');
	}

	public function write(#[\SensitiveParameter] array $a, string $task, #[\SensitiveParameter] string $text, int $timeout = 60, int $room = 0): string {
		if ($a['kind'] === 'claude') {
			// These jobs are short; from generation 5 on, low effort answers fastest.
			$quick = preg_match('/^claude-[a-z]+-[5-9]/', $a['text']) ? ['output_config' => ['effort' => 'low']] : [];
			$r = $this->ask($a, 'POST', '/messages', ['json' => ['model' => $a['text'], 'max_tokens' => max(8000, $room * 2), 'system' => $task, 'messages' => [['role' => 'user', 'content' => $text]]] + $quick], $timeout);
			if (($r['stop_reason'] ?? '') === 'refusal') {
				throw new \RuntimeException('AI service declined');
			}
			return trim(implode('', array_map(fn ($b) => ($b['type'] ?? '') === 'text' ? (string)$b['text'] : '', $r['content'] ?? [])));
		}
		$r = $this->ask($a, 'POST', '/chat/completions', ['json' => ['model' => $a['text'], 'messages' => [['role' => 'system', 'content' => $task], ['role' => 'user', 'content' => $text]]] + ($room > 0 ? ['max_tokens' => $room] : [])], $timeout);
		return trim((string)preg_replace('#^.*</think>#s', '', (string)($r['choices'][0]['message']['content'] ?? '')));
	}
}
