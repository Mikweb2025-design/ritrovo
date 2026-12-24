<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Service;

use OCA\RoundTable\Exception\Refused;
use OCP\Files\IAppData;
use OCP\Files\NotFoundException;
use OCP\Files\SimpleFS\ISimpleFile;
use OCP\Files\SimpleFS\ISimpleFolder;

/** The picture of a group or a meeting. It is painted anew here, so that nothing but the picture itself is kept. */
class PictureService {
	private const MAX = 12 * 1024 * 1024;
	private const SIDE = 384;

	public function __construct(
		private IAppData $data,
		private Db $db,
	) {
	}

	private function folder(): ISimpleFolder {
		try {
			return $this->data->getFolder('pictures');
		} catch (NotFoundException) {
			return $this->data->newFolder('pictures');
		}
	}

	/** @param array<string,mixed> $up what PHP knows about the upload */
	public function set(array $room, array $up): string {
		if (($up['error'] ?? 1) !== 0 || !is_uploaded_file((string)($up['tmp_name'] ?? ''))) {
			throw new Refused('upload_failed', 400);
		}
		if ((int)$up['size'] > self::MAX) {
			throw new Refused('too_big', 413);
		}
		$raw = (string)file_get_contents($up['tmp_name']);
		$is = @getimagesizefromstring($raw);
		if ($is === false || !in_array($is[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP, IMAGETYPE_GIF], true) || $is[0] * $is[1] > 40_000_000) {
			throw new Refused('no_picture', 400);
		}
		$from = @imagecreatefromstring($raw);
		if ($from === false) {
			throw new Refused('no_picture', 400);
		}
		$side = min($is[0], $is[1]);
		$to = imagecreatetruecolor(self::SIDE, self::SIDE);
		imagefill($to, 0, 0, (int)imagecolorallocate($to, 255, 255, 255));
		imagecopyresampled($to, $from, 0, 0, intdiv($is[0] - $side, 2), intdiv($is[1] - $side, 2), self::SIDE, self::SIDE, $side, $side);
		ob_start();
		imagejpeg($to, null, 86);
		$jpeg = (string)ob_get_clean();
		$mark = substr(hash('sha256', $jpeg . random_bytes(8)), 0, 16);
		$this->folder()->newFile($room['id'] . '-' . $mark . '.jpg', $jpeg);
		// Somebody else may have been quicker, or the room may be gone: then this one is not kept.
		if ($this->db->update('rtv_rooms', ['picture' => $mark], ['id' => $room['id'], 'picture' => $room['picture'] ?? '']) === 0) {
			$this->drop(['picture' => $mark] + $room);
			throw new Refused('upload_failed', 409);
		}
		$this->drop($room);
		return $mark;
	}

	public function clear(array $room): void {
		for ($i = 0; $i < 3 && $room !== null; $i++) {
			if ($this->db->update('rtv_rooms', ['picture' => ''], ['id' => $room['id'], 'picture' => $room['picture'] ?? '']) > 0) {
				$this->drop($room);
				return;
			}
			$room = $this->db->one('rtv_rooms', ['id' => $room['id']]);
		}
	}

	public function get(array $room): ISimpleFile {
		if (($room['picture'] ?? '') === '') {
			throw new NotFoundException();
		}
		return $this->folder()->getFile($room['id'] . '-' . $room['picture'] . '.jpg');
	}

	/** Forgets the file this room had until now. */
	public function drop(array $room): void {
		if (($room['picture'] ?? '') !== '') {
			try {
				$this->folder()->getFile($room['id'] . '-' . $room['picture'] . '.jpg')->delete();
			} catch (\Throwable) {
				// it is gone already
			}
		}
	}
}
