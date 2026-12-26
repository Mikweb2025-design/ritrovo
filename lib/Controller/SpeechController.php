<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Controller;

use OCA\RoundTable\AppInfo\Application;
use OCA\RoundTable\Exception\Refused;
use OCA\RoundTable\Service\ProtocolService;
use OCA\RoundTable\Service\Actor;
use OCA\RoundTable\Service\Access;
use OCA\RoundTable\Service\CastService;
use OCA\RoundTable\Service\MeetingService;
use OCA\RoundTable\Service\SpeechService;
use OCP\AppFramework\Http\Attribute\AnonRateLimit;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\PublicPage;
use OCP\AppFramework\Http\Attribute\UserRateLimit;
use OCP\AppFramework\Http\DataDisplayResponse;
use OCP\AppFramework\Http\JSONResponse;
use OCP\AppFramework\Http\Response;
use OCP\IRequest;

class SpeechController extends Base {
	public function __construct(
		IRequest $request,
		private Access $access,
		private CastService $cast,
		private MeetingService $meetings,
		private SpeechService $speech,
		private ProtocolService $protocol,
	) {
		parent::__construct(Application::APP_ID, $request);
	}

	#[NoAdminRequired]
	public function turn(string $token, bool $on = true): JSONResponse {
		return $this->answer(function () use ($token, $on): void {
			[$room, $me] = $this->access->member($token);
			$this->meetings->steers($room, $me);
			$this->speech->turn($room, $me, $this->meetings->call($room) ?? throw new Refused('not_found', 404), $on);
		});
	}

	#[PublicPage]
	#[UserRateLimit(limit: 120, period: 60)]
	#[AnonRateLimit(limit: 120, period: 60)]
	public function hear(string $token, int $callId = 0, int $at = 0, int $seconds = 0, string $lang = '', string $home = ''): JSONResponse {
		return $this->piece($token, function (array $room, Actor $me, array $file) use ($callId, $at, $seconds, $lang, $home): array {
			// What is said behind the curtain is never written down.
			if ($this->cast->on($room) && (!$this->cast->live($room) || $at < $room['cast_on'])) {
				return ['id' => 0, 'body' => '', 'lang' => ''];
			}
			return $this->speech->hear($room, $me, $callId, $at, $seconds, $file, $lang, $home);
		});
	}

	/** What is being said right now. It has a limit of its own, so it can never use up that of the finished sentences. */
	#[PublicPage]
	#[UserRateLimit(limit: 180, period: 60)]
	#[AnonRateLimit(limit: 180, period: 60)]
	public function draft(string $token, int $callId = 0, int $seconds = 0, string $lang = '', string $home = ''): JSONResponse {
		return $this->piece($token, fn (array $room, Actor $me, array $file): array => $this->speech->draft($room, $me, $callId, $seconds, $file, $lang, $home));
	}

	private function piece(string $token, \Closure $do): JSONResponse {
		return $this->answer(function () use ($token, $do): array {
			[$room, $me] = $this->access->enter($token);
			if ($me->session === null) {
				throw new Refused('join_first', 401);
			}
			if (!$this->cast->onStage($room, $me->id, $me->session)) {
				throw new Refused('audience', 403); // only the stage is heard
			}
			if ($me->session['grp'] > 0) {
				throw new Refused('not_found', 404); // what a group says stays in the group
			}
			$file = $this->request->getUploadedFile('file') ?? [];
			return $do($room, $me, $file);
		});
	}

	#[PublicPage]
	#[UserRateLimit(limit: 90, period: 60)]
	#[AnonRateLimit(limit: 60, period: 60)]
	public function translate(string $token, int $id, string $to = ''): JSONResponse {
		return $this->answer(function () use ($token, $id, $to): array {
			[$room, $me] = $this->access->enter($token, false, true);
			$line = $this->access->owned('rtv_lines', $id, $room);
			if (!$me->isMember() && !$this->cast->onStage($room, $me->id, $me->session)
				&& (!$this->cast->live($room) || $line['call_id'] !== ($this->meetings->call($room)['id'] ?? 0) || $line['at'] < $room['cast_on'])) {
				throw new Refused('not_found', 404); // an audience reads what is said to it, nothing else
			}
			$this->access->hears($room, $me, $line['call_id']);
			return ['body' => $this->speech->translate($line, $me, $to, $room['owner'])];
		});
	}

	#[PublicPage]
	#[UserRateLimit(limit: 240, period: 60)]
	#[AnonRateLimit(limit: 120, period: 60)]
	public function words(string $token, string $body = '', string $from = '', string $to = ''): JSONResponse {
		return $this->answer(function () use ($token, $body, $from, $to): array {
			[$room, $me] = $this->access->enter($token, false, true);
			if ($me->session === null) {
				throw new Refused('join_first', 401);
			}
			return ['body' => $this->speech->words($room, $me, $body, $from, $to)];
		});
	}

	#[PublicPage]
	#[UserRateLimit(limit: 120, period: 60)]
	#[AnonRateLimit(limit: 60, period: 60)]
	public function say(string $token, string $body = '', string $to = '', int $who = 0): Response {
		$sound = '';
		$r = $this->answer(function () use ($token, $body, $to, $who, &$sound): void {
			[$room, $me] = $this->access->enter($token, false, true);
			if ($me->session === null) {
				throw new Refused('join_first', 401);
			}
			$sound = $this->speech->say($room, $body, $to, abs($who));
		});
		return $sound === '' ? $r : new DataDisplayResponse($sound, 200, ['Content-Type' => 'application/octet-stream', 'X-Content-Type-Options' => 'nosniff', 'Cache-Control' => 'no-store']);
	}

	#[PublicPage]
	#[UserRateLimit(limit: 30, period: 60)]
	#[AnonRateLimit(limit: 10, period: 60)]
	public function explain(string $token, string $word = '', string $body = '', string $to = ''): JSONResponse {
		return $this->answer(function () use ($token, $word, $body, $to): array {
			[$room, $me] = $this->access->enter($token, false, true);
			if ($me->session === null) {
				throw new Refused('join_first', 401);
			}
			if (!$me->isMember() && !$this->cast->onStage($room, $me->id, $me->session)) {
				throw new Refused('audience', 403);
			}
			return ['body' => $this->speech->explain($room, $word, $body, $to)];
		});
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 20, period: 60)]
	public function ask(string $token, string $question = ''): JSONResponse {
		return $this->answer(function () use ($token, $question): array {
			[$room] = $this->access->member($token);
			return ['body' => $this->speech->ask($room, $question)];
		});
	}

	#[PublicPage]
	public function correct(string $token, int $id, string $body = ''): JSONResponse {
		return $this->answer(function () use ($token, $id, $body): void {
			[$room, $me] = $this->access->enter($token);
			$this->speech->correct($room, $me, $this->access->owned('rtv_lines', $id, $room), $body);
		});
	}

	#[PublicPage]
	#[AnonRateLimit(limit: 60, period: 60)]
	public function replay(string $token, int $id): JSONResponse {
		return $this->answer(function () use ($token, $id): array {
			[$room, $me] = $this->access->enter($token);
			$this->access->hears($room, $me, $id);
			return $this->speech->replay($room, $id);
		});
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 10, period: 600)]
	public function summary(string $token, int $id, bool $auto = false): JSONResponse {
		return $this->answer(function () use ($token, $id, $auto): void {
			[$room, $me] = $this->access->member($token);
			if ($this->protocol->able()) {
				$call = $this->access->owned('rtv_calls', $id, $room);
				if (!$auto || $this->protocol->due($call)) {
					$this->protocol->write($room, $call, $auto);
				}
				return;
			}
			$this->speech->summarise($room, $me, $id);
		});
	}
}
