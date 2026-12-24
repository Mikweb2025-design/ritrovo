<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Reference;

use OCA\RoundTable\AppInfo\Application;
use OCA\RoundTable\Service\Db;
use OCP\Collaboration\Reference\ADiscoverableReferenceProvider;
use OCP\Collaboration\Reference\IReference;
use OCP\Collaboration\Reference\ISearchableReferenceProvider;
use OCP\Collaboration\Reference\Reference;
use OCP\IDateTimeFormatter;
use OCP\IL10N;
use OCP\IURLGenerator;

/** Puts rooms into the Smart Picker of Mail, Text, Calendar and Talk, and turns room links into cards. */
class RoomReferenceProvider extends ADiscoverableReferenceProvider implements ISearchableReferenceProvider {
	public function __construct(
		private Db $db,
		private IL10N $l,
		private IURLGenerator $urls,
		private IDateTimeFormatter $dates,
		private ?string $userId,
	) {
	}

	public function getId(): string {
		return Application::APP_ID;
	}

	public function getTitle(): string {
		return $this->l->t('Round Table rooms');
	}

	public function getOrder(): int {
		return 8;
	}

	public function getIconUrl(): string {
		return $this->urls->getAbsoluteURL($this->urls->imagePath(Application::APP_ID, 'table-dark.svg'));
	}

	public function getSupportedSearchProviderIds(): array {
		return [Application::APP_ID];
	}

	private function token(string $text): ?string {
		foreach ([$this->urls->getAbsoluteURL('/index.php/apps/roundtable/r/'), $this->urls->getAbsoluteURL('/apps/roundtable/r/')] as $base) {
			if (preg_match('#^' . preg_quote($base, '#') . '([A-Za-z0-9]{8,24})(?:[/?\#].*)?$#', $text, $m)) {
				return $m[1];
			}
		}
		return null;
	}

	public function matchReference(string $referenceText): bool {
		return $this->token($referenceText) !== null;
	}

	public function resolveReference(string $referenceText): ?IReference {
		$token = $this->token($referenceText);
		$room = $token !== null && $this->userId !== null ? $this->db->one('rtv_rooms', ['token' => $token]) : null;
		// The card shows a name only to people who belong to the room.
		if ($room === null || $this->db->one('rtv_members', ['room_id' => $room['id'], 'uid' => $this->userId]) === null) {
			return null;
		}
		$ref = new Reference($referenceText);
		$ref->setTitle($room['name']);
		$ref->setDescription($room['starts_at'] > 0 ? $this->dates->formatDateTime($room['starts_at'], 'long', 'short') : $this->l->t('Room'));
		$ref->setImageUrl($this->urls->getAbsoluteURL($this->urls->imagePath(Application::APP_ID, 'card.png')));
		return $ref;
	}

	public function getCachePrefix(string $referenceId): string {
		return $this->userId ?? '';
	}

	public function getCacheKey(string $referenceId): ?string {
		return $this->token($referenceId) ?? '';
	}
}
