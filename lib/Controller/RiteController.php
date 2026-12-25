<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Controller;

use OCA\RoundTable\AppInfo\Application;
use OCA\RoundTable\Exception\Refused;
use OCA\RoundTable\Service\Access;
use OCA\RoundTable\Service\Db;
use OCA\RoundTable\Service\HornService;
use OCA\RoundTable\Service\JoustService;
use OCA\RoundTable\Service\MeetingService;
use OCA\RoundTable\Service\RavenService;
use OCA\RoundTable\Service\RealmService;
use OCA\RoundTable\Service\RiteService;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\PublicPage;
use OCP\AppFramework\Http\Attribute\UserRateLimit;
use OCP\AppFramework\Http\JSONResponse;
use OCP\IRequest;

/** The grail, the seal and the horn. Visitors at the table have a hand too; only members set the goal and call for a seal. */
class RiteController extends Base {
	public function __construct(
		IRequest $request,
		private Access $access,
		private MeetingService $meetings,
		private RiteService $rites,
		private HornService $horns,
		private RavenService $ravens,
		private JoustService $jousts,
		private RealmService $realm,
		private Db $db,
	) {
		parent::__construct(Application::APP_ID, $request);
	}

	private function call(array $room): array {
		return $this->meetings->call($room) ?? throw new Refused('not_now', 409);
	}

	#[NoAdminRequired]
	public function grail(string $token, string $text = ''): JSONResponse {
		return $this->answer(function () use ($token, $text): void {
			[$room, $me] = $this->access->member($token);
			$this->rites->setGrail($room, $this->call($room), $me, $text);
		});
	}

	#[PublicPage]
	public function drink(string $token, bool $yes = true, string $goal = ''): JSONResponse {
		return $this->answer(function () use ($token, $yes, $goal): void {
			[$room, $me] = $this->access->enter($token);
			$this->rites->drink($room, $this->call($room), $me, $yes, $goal);
		});
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 40, period: 300)]
	public function look(string $token): JSONResponse {
		return $this->answer(function () use ($token): array {
			[$room] = $this->access->member($token);
			return ['looked' => $this->rites->look($room, $this->call($room))];
		});
	}

	#[NoAdminRequired]
	public function lay(string $token, int $id = 0): JSONResponse {
		return $this->answer(function () use ($token, $id): void {
			[$room, $me] = $this->access->member($token);
			$this->rites->lay($room, $this->call($room), $me, $id);
		});
	}

	#[PublicPage]
	public function hand(string $token, int $id, bool $yes = true, string $why = ''): JSONResponse {
		return $this->answer(function () use ($token, $id, $yes, $why): void {
			[$room, $me] = $this->access->enter($token);
			$this->rites->hand($room, $this->call($room), $me, $id, $yes, $why);
		});
	}

	#[NoAdminRequired]
	public function lift(string $token): JSONResponse {
		return $this->answer(function () use ($token): void {
			[$room, $me] = $this->access->member($token);
			$this->rites->takeOff($room, $this->call($room), $me);
		});
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 20, period: 300)]
	public function horn(string $token, string $uid = '', string $why = ''): JSONResponse {
		return $this->answer(function () use ($token, $uid, $why): void {
			[$room, $me] = $this->access->member($token);
			$this->horns->blow($room, $this->call($room), $me, $uid, $why);
		});
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 30, period: 300)]
	public function raven(string $token, bool $name = true, bool $topic = true, bool $decision = false, string $words = ''): JSONResponse {
		return $this->answer(function () use ($token, $name, $topic, $decision, $words): void {
			[$room, $me] = $this->access->member($token);
			$this->ravens->send($room, $me, $name, $topic, $decision, $words);
		});
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 20, period: 300)]
	public function ravenSay(string $token, string $text = ''): JSONResponse {
		return $this->answer(function () use ($token, $text): void {
			[$room, $me] = $this->access->member($token);
			$this->ravens->say($room, $me, $text);
		});
	}

	#[NoAdminRequired]
	public function ravenHome(string $token): JSONResponse {
		return $this->answer(function () use ($token): void {
			[$room, $me] = $this->access->member($token);
			$this->ravens->away($room, (string)$me->uid);
		});
	}

	#[NoAdminRequired]
	public function ravenOut(string $token, string $uid): JSONResponse {
		return $this->answer(function () use ($token, $uid): void {
			[$room] = $this->access->moderator($token);
			$this->ravens->away($room, $uid);
		});
	}

	#[NoAdminRequired]
	public function coming(string $token, int $minutes): JSONResponse {
		return $this->answer(function () use ($token, $minutes): void {
			[$room, $me] = $this->access->member($token);
			$this->horns->answer($room, $this->call($room), (string)$me->uid, $minutes);
		});
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 30, period: 300)]
	public function joust(string $token, string $a = '', string $b = ''): JSONResponse {
		return $this->answer(function () use ($token, $a, $b): array {
			[$room, $me] = $this->access->member($token);
			return ['id' => $this->jousts->open($room, $this->call($room), $me, $a, $b)];
		});
	}

	#[PublicPage]
	public function pick(string $token, int $id, string $state = '', int $side = 0, string $why = ''): JSONResponse {
		return $this->answer(function () use ($token, $id, $state, $side, $why): void {
			[$room, $me] = $this->access->enter($token);
			$this->jousts->pick($room, $this->call($room), $me, $id, $state, $side, $why);
		});
	}

	#[NoAdminRequired]
	public function ride(string $token, int $id, string $state = ''): JSONResponse {
		return $this->answer(function () use ($token, $id, $state): void {
			[$room, $me] = $this->access->member($token);
			$this->jousts->next($room, $this->call($room), $me, $id, $state);
		});
	}

	#[NoAdminRequired]
	public function drop(string $token, int $id): JSONResponse {
		return $this->answer(function () use ($token, $id): void {
			[$room, $me] = $this->access->member($token);
			$this->jousts->drop($room, $this->call($room), $me, $id);
		});
	}

	/** Draws the map further, of this call or of the last one that was written down. */
	#[NoAdminRequired]
	#[UserRateLimit(limit: 40, period: 300)]
	public function realm(string $token): JSONResponse {
		return $this->answer(function () use ($token): array {
			[$room] = $this->access->member($token);
			$call = $this->meetings->call($room);
			return ['looked' => $this->realm->look($room, $call !== null && $call['transcript'] > 0 ? $call : $this->db->one('rtv_calls', ['room_id' => $room['id'], 'transcript' => [1, 2]], 'id', true))];
		});
	}
}
