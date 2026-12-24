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
use OCA\RoundTable\Service\PictureService;
use OCA\RoundTable\Service\RoomService;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\Attribute\UserRateLimit;
use OCP\AppFramework\Http\DataResponse;
use OCP\AppFramework\Http\FileDisplayResponse;
use OCP\AppFramework\Http\JSONResponse;
use OCP\AppFramework\Http\Response;
use OCP\Files\NotFoundException;
use OCP\IRequest;

class PictureController extends Base {
	public function __construct(
		IRequest $request,
		private Access $access,
		private Db $db,
		private RoomService $rooms,
		private PictureService $pictures,
	) {
		parent::__construct(Application::APP_ID, $request);
	}

	#[NoAdminRequired]
	#[NoCSRFRequired]
	public function get(string $token): Response {
		try {
			[$room] = $this->access->member($token);
			$r = new FileDisplayResponse($this->pictures->get($room), Http::STATUS_OK, ['Content-Type' => 'image/jpeg', 'X-Content-Type-Options' => 'nosniff']);
			$r->cacheFor(90 * 86400, false, true); // a new picture has a new address
			return $r;
		} catch (Refused|NotFoundException) {
			return new DataResponse([], Http::STATUS_NOT_FOUND);
		}
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 30, period: 600)]
	public function set(string $token): JSONResponse {
		return $this->answer(function () use ($token): array {
			[$room, $me] = $this->access->moderator($token);
			if ($room['kind'] === 'direct') {
				throw new Refused('between_two');
			}
			$mark = $this->pictures->set($room, $this->request->getUploadedFile('file') ?? []);
			$this->rooms->system($room, $me, 'picture');
			$this->db->bump($room['id']);
			return ['picture' => $mark];
		});
	}

	#[NoAdminRequired]
	public function clear(string $token): JSONResponse {
		return $this->answer(function () use ($token): void {
			[$room] = $this->access->moderator($token);
			$this->pictures->clear($room);
			$this->db->bump($room['id']);
		});
	}
}
