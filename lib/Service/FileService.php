<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Service;

use OCA\RoundTable\Exception\Refused;
use OCP\Files\File;
use OCP\Files\Folder;
use OCP\Files\IRootFolder;
use OCP\Files\Storage\ISharedStorage;

/** Files shown in a room stay where they are. The room reads them through the person who shared them. */
class FileService {
	private const MAX_UPLOAD = 1024 * 1024 * 1024;

	public function __construct(
		private IRootFolder $root,
		private MinutesService $minutes,
	) {
	}

	/** What this server takes in one piece. */
	public static function limit(): int {
		$php = (int)\OCP\Util::uploadLimit();
		return $php > 0 ? min(self::MAX_UPLOAD, $php) : self::MAX_UPLOAD;
	}

	/** What somebody had in hand last, wherever it lies. @return list<array> */
	public function recent(string $uid): array {
		$items = [];
		foreach ($this->root->getUserFolder($uid)->getRecent(60) as $n) {
			if ($n instanceof File && !str_starts_with($n->getName(), '.') && $this->mayShare($n)) {
				$items[] = $this->item($n);
			}
		}
		return array_slice($items, 0, 48);
	}

	private function item($n): array {
		return ['id' => $n->getId(), 'name' => $n->getName(), 'dir' => $n instanceof Folder, 'size' => $n->getSize(), 'at' => $n->getMTime(),
			'mime' => $n->getMimetype(), 'ok' => $n instanceof Folder || $this->mayShare($n)];
	}

	/** @return array{path:string,items:list<array>} */
	public function listing(string $uid, string $path): array {
		$home = $this->root->getUserFolder($uid);
		try {
			$node = trim($path, '/') === '' ? $home : $home->get($path);
		} catch (\OCP\Files\NotFoundException|\OCP\Files\NotPermittedException) {
			throw new Refused('not_found', 404);
		}
		if (!$node instanceof Folder) {
			throw new Refused('not_found', 404);
		}
		$items = [];
		foreach ($node->getDirectoryListing() as $n) {
			if (str_starts_with($n->getName(), '.')) {
				continue;
			}
			$items[] = $this->item($n);
		}
		usort($items, fn ($a, $b) => [$b['dir'], 0] <=> [$a['dir'], 0] ?: strnatcasecmp($a['name'], $b['name']));
		return ['path' => $home->getRelativePath($node->getPath()) ?? '/', 'items' => array_slice($items, 0, 1000)];
	}

	private function mayShare($node): bool {
		if (!$node->isShareable() || !$node->isReadable()) {
			return false;
		}
		// A share without download must not leak through a room.
		$storage = $node->getStorage();
		if ($storage->instanceOfStorage(ISharedStorage::class) && method_exists($storage, 'getShare')) {
			$attr = $storage->getShare()?->getAttributes();
			return $attr === null || $attr->getAttribute('permissions', 'download') !== false;
		}
		return true;
	}

	public function find(string $uid, int $fileId): File {
		foreach ($this->root->getUserFolder($uid)->getById($fileId) as $n) {
			if ($n instanceof File && $this->mayShare($n)) {
				return $n;
			}
		}
		throw new Refused('file_gone', 404);
	}

	public function meta(string $uid, File $f): array {
		return ['fileId' => $f->getId(), 'uid' => $uid, 'name' => $f->getName(), 'mime' => $f->getMimetype(), 'size' => (int)$f->getSize()];
	}

	public function upload(string $uid, array $room, array $up): array {
		if (($up['error'] ?? 1) !== UPLOAD_ERR_OK || !is_uploaded_file($up['tmp_name'])) {
			throw new Refused('upload_failed', 400);
		}
		if ($up['size'] > self::limit()) {
			throw new Refused('too_big', 413);
		}
		$folder = $this->minutes->folder($uid, $room['name']);
		$name = RoomService::clean(basename(str_replace('\\', '/', (string)$up['name'])), 2000) ?: 'file';
		// A disk counts bytes. What is too long loses its middle, never what tells the kind of file.
		$ext = preg_match('/\.[A-Za-z0-9]{1,12}$/', $name, $e) ? $e[0] : '';
		$name = rtrim(mb_strcut(substr($name, 0, strlen($name) - strlen($ext)), 0, 200)) . $ext;
		$in = fopen($up['tmp_name'], 'rb');
		$file = $this->minutes->free($folder)->newFile($folder->getNonExistingName($name), $in);
		if (is_resource($in)) {
			fclose($in);
		}
		return $this->meta($uid, $file);
	}
}
