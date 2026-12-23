<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Ritrovo\Controller;

use OCA\Ritrovo\AppInfo\Application;
use OCA\Ritrovo\Exception\Refused;
use OCA\Ritrovo\Service\Access;
use OCA\Ritrovo\Service\Db;
use OCA\Ritrovo\Service\MediaService;
use OCA\Ritrovo\Service\RoomService;
use OCP\AppFramework\Http\Attribute\BruteForceProtection;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\Attribute\PublicPage;
use OCP\AppFramework\Http\JSONResponse;
use OCP\IRequest;

class MediaController extends Base {
	public function __construct(
		IRequest $request,
		private Access $access,
		private Db $db,
		private MediaService $media,
	) {
		parent::__construct(Application::APP_ID, $request);
	}

	#[PublicPage]
	public function config(string $token): JSONResponse {
		return $this->answer(function () use ($token): array {
			[$room, $me] = $this->access->enter($token);
			$s = $me->session ?? throw new Refused('join_first', 401);
			$server = $this->media->server();
			return ['ice' => $this->media->ice(time()), 'server' => $server ? [
				'url' => preg_replace('#^http#', 'ws', $server['url']) . '/spreed',
				'backend' => $this->media->backendUrl(),
				'ticket' => $this->media->ticket($s['sid'], $room['token'], $server['secret'], time()),
				'room' => 'ritrovo-' . $room['token'],
			] : null];
		});
	}

	/** Called by the media server, never by a browser. Every request is signed with the shared secret. */
	#[PublicPage]
	#[NoCSRFRequired]
	#[BruteForceProtection(action: 'ritrovoMedia')]
	public function backend(): JSONResponse {
		$server = $this->media->server();
		$body = (string)file_get_contents('php://input');
		if ($server === null || !$this->media->checksumOk($this->request->getHeader('Spreed-Signaling-Random'), $this->request->getHeader('Spreed-Signaling-Checksum'), $body, $server['secret'])) {
			$r = new JSONResponse(['type' => 'error', 'error' => ['code' => 'invalid_request', 'message' => 'The request could not be authenticated.']]);
			$r->throttle();
			return $r;
		}
		$in = json_decode($body, true) ?: [];
		$no = fn (string $code) => new JSONResponse(['type' => 'error', 'error' => ['code' => $code, 'message' => $code]]);
		switch ($in['type'] ?? '') {
			case 'auth':
				$t = $this->media->readTicket((string)($in['auth']['params']['ticket'] ?? ''), $server['secret'], time());
				$s = $t ? $this->db->one('rtv_sessions', ['sid' => $t[0], 'admitted' => 1]) : null;
				if ($s === null) {
					return $no('invalid_ticket');
				}
				return new JSONResponse(['type' => 'auth', 'auth' => ['version' => '1.0', 'userid' => 'ritrovo:' . $s['sid'], 'user' => ['sid' => $s['sid']]]]);
			case 'room':
				$q = $in['room'] ?? [];
				if (($q['action'] ?? 'join') === 'leave') {
					return new JSONResponse(['type' => 'room', 'room' => ['version' => '1.0', 'roomid' => $q['roomid'] ?? '']]);
				}
				$token = preg_replace('/^ritrovo-/', '', (string)($q['roomid'] ?? ''));
				$room = $this->db->one('rtv_rooms', ['token' => $token]);
				$s = $room ? $this->db->one('rtv_sessions', ['sid' => (string)($q['sessionid'] ?? ''), 'room_id' => $room['id'], 'admitted' => 1, 'seen_at' => ['>', time() - RoomService::SESSION_TTL]]) : null;
				if ($s === null || ($q['userid'] ?? '') !== 'ritrovo:' . $s['sid']) {
					return $no('no_such_room');
				}
				return new JSONResponse(['type' => 'room', 'room' => ['version' => '1.0', 'roomid' => $q['roomid'], 'properties' => ['name' => ''],
					'permissions' => ['publish-audio', 'publish-video', 'publish-screen', 'transient-data'], 'session' => ['sid' => $s['sid']]]]);
			case 'ping':
				return new JSONResponse(['type' => 'room', 'room' => ['version' => '1.0', 'roomid' => $in['ping']['roomid'] ?? '']]);
			case 'session':
				return new JSONResponse(['type' => 'session', 'session' => ['version' => '1.0', 'roomid' => $in['session']['roomid'] ?? '']]);
		}
		return $no('unknown_type');
	}
}
