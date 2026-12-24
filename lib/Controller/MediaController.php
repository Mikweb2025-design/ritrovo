<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Controller;

use OCA\RoundTable\AppInfo\Application;
use OCA\RoundTable\Exception\Refused;
use OCA\RoundTable\Service\Access;
use OCA\RoundTable\Service\Actor;
use OCA\RoundTable\Service\CastService;
use OCA\RoundTable\Service\Db;
use OCA\RoundTable\Service\MediaService;
use OCA\RoundTable\Service\RoomService;
use OCP\AppFramework\Http\Attribute\AnonRateLimit;
use OCP\AppFramework\Http\Attribute\BruteForceProtection;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\Attribute\PublicPage;
use OCP\AppFramework\Http\Attribute\UserRateLimit;
use OCP\AppFramework\Http\JSONResponse;
use OCP\IRequest;
use OCP\ServerVersion;
use Psr\Log\LoggerInterface;

class MediaController extends Base {
	public function __construct(
		IRequest $request,
		private Access $access,
		private Db $db,
		private MediaService $media,
		private CastService $cast,
		private ServerVersion $version,
		private LoggerInterface $logger,
	) {
		parent::__construct(Application::APP_ID, $request);
	}

	#[PublicPage]
	public function config(string $token): JSONResponse {
		return $this->answer(function () use ($token): array {
			[$room, $me] = $this->access->enter($token, false, true);
			$s = $me->session ?? throw new Refused('join_first', 401);
			$this->seated($room, $me);
			$server = $this->media->server();
			return ['ice' => $this->media->ice(time()), 'server' => $server ? [
				'url' => preg_replace('#^http#', 'ws', $server['url']) . '/spreed',
				'backend' => $this->media->backendUrl(),
				'ticket' => $this->media->ticket($s['sid'], $room['token'], $server['secret'], time()),
				'room' => $this->media->place($room['token'], $s['grp']),
			] : null];
		});
	}

	/** An audience is let in when the stream begins, not before. */
	private function seated(array $room, Actor $me): void {
		if (!$this->cast->live($room) && !$this->cast->onStage($room, $me->id, $me->session)) {
			throw new Refused('not_live', 409);
		}
	}

	/** This browser has arrived on the media server and may now receive the others. */
	#[PublicPage]
	#[UserRateLimit(limit: 30, period: 60)]
	#[AnonRateLimit(limit: 300, period: 60)]
	public function entered(string $token): JSONResponse {
		return $this->answer(function () use ($token): void {
			[$room, $me] = $this->access->enter($token, false, true);
			$s = $me->session ?? throw new Refused('join_first', 401);
			$this->seated($room, $me);
			try {
				$this->media->entered($this->media->place($room['token'], $s['grp']), $s['sid']);
			} catch (\Exception $e) {
				$this->logger->warning('Round Table: the media server did not accept a participant', ['app' => 'roundtable', 'exception' => $e]);
				throw new Refused('media_server', 502);
			}
		});
	}

	/** Called by the media server, never by a browser. Every request is signed with the shared secret. */
	#[PublicPage]
	#[NoCSRFRequired]
	#[BruteForceProtection(action: 'roundtableMedia')]
	public function backend(): JSONResponse {
		$server = $this->media->server();
		$body = (string)file_get_contents('php://input');
		if ($server === null || !$this->media->checksumOk($this->request->getHeader('Spreed-Signaling-Random'), $this->request->getHeader('Spreed-Signaling-Checksum'), $body, $server['secret'])) {
			$r = $this->ocs(['type' => 'error', 'error' => ['code' => 'invalid_request', 'message' => 'The request could not be authenticated.']]);
			$r->throttle();
			return $r;
		}
		$in = json_decode($body, true) ?: [];
		$no = fn (string $code) => $this->ocs(['type' => 'error', 'error' => ['code' => $code, 'message' => $code]]);
		switch ($in['type'] ?? '') {
			case 'auth':
				$t = $this->media->readTicket((string)($in['auth']['params']['ticket'] ?? ''), $server['secret'], time());
				$s = $t ? $this->db->one('rtv_sessions', ['sid' => $t[0], 'admitted' => 1]) : null;
				if ($s === null) {
					return $no('invalid_ticket');
				}
				return $this->ocs(['type' => 'auth', 'auth' => ['version' => '1.0', 'userid' => 'roundtable:' . $s['sid'], 'user' => ['sid' => $s['sid']]]]);
			case 'room':
				$q = $in['room'] ?? [];
				if (($q['action'] ?? 'join') === 'leave') {
					return $this->ocs(['type' => 'room', 'room' => ['version' => '1.0', 'roomid' => $q['roomid'] ?? '']]);
				}
				$token = preg_replace('/^roundtable-|-g\d+$/', '', (string)($q['roomid'] ?? ''));
				$room = $this->db->one('rtv_rooms', ['token' => $token]);
				$s = $room ? $this->db->one('rtv_sessions', ['sid' => (string)($q['sessionid'] ?? ''), 'room_id' => $room['id'], 'admitted' => 1, 'seen_at' => ['>', time() - RoomService::SESSION_TTL]]) : null;
				if ($s === null || (!$this->cast->live($room) && !$this->cast->onStage($room, $s['actor'], $s)) || ($q['userid'] ?? '') !== 'roundtable:' . $s['sid'] || $q['roomid'] !== $this->media->place($token, $s['grp'])) {
					return $no('no_such_room');
				}
				return $this->ocs(['type' => 'room', 'room' => ['version' => '1.0', 'roomid' => $q['roomid'], 'properties' => ['name' => ''],
					'permissions' => $this->media->rights($this->cast->onStage($room, $s['actor'], $s)), 'session' => ['sid' => $s['sid']]]]);
			case 'ping':
				return $this->ocs(['type' => 'room', 'room' => ['version' => '1.0', 'roomid' => $in['ping']['roomid'] ?? '']]);
			case 'session':
				return $this->ocs(['type' => 'session', 'session' => ['version' => '1.0', 'roomid' => $in['session']['roomid'] ?? '']]);
		}
		return $no('unknown_type');
	}

	/** The media server asks this before the first call; there is nothing special to announce. */
	#[PublicPage]
	#[NoCSRFRequired]
	public function capabilities(): JSONResponse {
		return $this->ocs(['version' => ['major' => $this->version->getMajorVersion()], 'capabilities' => ['spreed' => ['features' => [], 'config' => ['signaling' => ['session-ping-limit' => 200]]]]]);
	}

	/** The envelope the media server expects from a Nextcloud. */
	private function ocs(array $data): JSONResponse {
		return new JSONResponse(['ocs' => ['meta' => ['status' => 'ok', 'statuscode' => 200, 'message' => 'OK'], 'data' => $data]]);
	}
}
