<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Controller;

use OCA\RoundTable\AppInfo\Application;
use OCA\RoundTable\Exception\Refused;
use OCA\RoundTable\Service\Access;
use OCA\RoundTable\Service\CastService;
use OCA\RoundTable\Service\ChairService;
use OCA\RoundTable\Service\MeetingService;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\PublicPage;
use OCP\AppFramework\Http\Attribute\UserRateLimit;
use OCP\AppFramework\Http\ContentSecurityPolicy;
use OCP\AppFramework\Http\DataResponse;
use OCP\AppFramework\Http\JSONResponse;
use OCP\AppFramework\Http\Response;
use OCP\AppFramework\Http\StreamResponse;
use OCP\IRequest;

/** Being heard without being there: messages for a topic and the answers to them. */
class ChairController extends Base {
	public function __construct(
		IRequest $request,
		private Access $access,
		private CastService $cast,
		private ChairService $chairs,
		private MeetingService $meetings,
	) {
		parent::__construct(Application::APP_ID, $request);
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 20, period: 300)]
	public function leave(string $token, int $id, int $seconds = 0, string $lang = ''): JSONResponse {
		return $this->answer(function () use ($token, $id, $seconds, $lang): array {
			[$room, $me] = $this->access->member($token);
			return ['id' => $this->chairs->leave($room, $me, $this->access->owned('rtv_points', $id, $room), $seconds, $this->request->getUploadedFile('film') ?? [], $this->request->getUploadedFile('voice') ?? [], $lang)];
		});
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 20, period: 300)]
	public function reply(string $token, int $id, int $seconds = 0, string $lang = ''): JSONResponse {
		return $this->answer(function () use ($token, $id, $seconds, $lang): array {
			[$room, $me] = $this->access->member($token);
			return ['id' => $this->chairs->answer($room, $me, $this->access->owned('rtv_chairs', $id, $room), $seconds, $this->request->getUploadedFile('film') ?? [], $this->request->getUploadedFile('voice') ?? [], $lang)];
		});
	}

	#[PublicPage]
	public function play(string $token, int $id): JSONResponse {
		return $this->answer(function () use ($token, $id): void {
			[$room, $me] = $this->access->enter($token);
			$call = $this->meetings->call($room);
			if ($call === null || ($me->session['in_call'] ?? 0) !== 1 || !$this->cast->onStage($room, $me->id, $me->session)) {
				throw new Refused('not_yours');
			}
			$this->chairs->play($room, $this->access->owned('rtv_chairs', $id, $room), $call);
		});
	}

	#[PublicPage]
	public function film(string $token, int $id): Response {
		try {
			[$room, $me] = $this->access->enter($token, false, true);
			$chair = $this->access->owned('rtv_chairs', $id, $room);
			// An audience sees what was played to it, nothing else.
			if (!$me->isMember() && !$this->cast->onStage($room, $me->id, $me->session)
				&& (!$this->cast->live($room) || $chair['call_id'] !== ($this->meetings->call($room)['id'] ?? -1) || $chair['played_at'] < $room['cast_on'])) {
				throw new Refused('not_found', 404);
			}
			$f = $this->chairs->film($chair);
		} catch (Refused $e) {
			return new DataResponse(['error' => $e->getMessage()], $e->getCode());
		}
		$r = new StreamResponse($f->fopen('rb'));
		$r->addHeader('Content-Type', 'application/octet-stream');
		$r->addHeader('Content-Length', (string)$f->getSize());
		$r->addHeader('Content-Disposition', 'attachment');
		$r->addHeader('X-Content-Type-Options', 'nosniff');
		$r->setContentSecurityPolicy(new ContentSecurityPolicy());
		return $r;
	}

	#[NoAdminRequired]
	public function remove(string $token, int $id): JSONResponse {
		return $this->answer(function () use ($token, $id): void {
			[$room, $me] = $this->access->member($token);
			$this->chairs->remove($room, $me, $this->access->owned('rtv_chairs', $id, $room));
		});
	}
}
