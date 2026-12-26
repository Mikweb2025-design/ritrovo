<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Search;

use OCA\RoundTable\AppInfo\Application;
use OCA\RoundTable\Service\Db;
use OCP\IL10N;
use OCP\IURLGenerator;
use OCP\IUser;
use OCP\Search\IProvider;
use OCP\Search\ISearchQuery;
use OCP\Search\SearchResult;
use OCP\Search\SearchResultEntry;

/** Rooms and messages in the search of Nextcloud. Only rooms the person belongs to. */
class Provider implements IProvider {
	public function __construct(
		private Db $db,
		private IL10N $l,
		private IURLGenerator $urls,
	) {
	}

	public function getId(): string {
		return Application::APP_ID;
	}

	public function getName(): string {
		return $this->l->t('Rooms and meetings');
	}

	public function getOrder(string $route, array $routeParameters): int {
		return str_starts_with($route, Application::APP_ID . '.') ? -1 : 25;
	}

	/** @return list<array> */
	public function rooms(string $uid, string $term, int $limit): array {
		$ids = array_column($this->db->all('rtv_members', ['uid' => $uid]), 'room_id');
		$rooms = array_filter($this->db->all('rtv_rooms', ['id' => $ids], 'active_at', true, 500), fn ($r) => $term === '' || mb_stripos($r['name'], $term) !== false);
		return array_slice(array_values($rooms), 0, $limit);
	}

	public function search(IUser $user, ISearchQuery $query): SearchResult {
		$term = trim($query->getTerm());
		$out = [];
		$icon = $this->urls->imagePath(Application::APP_ID, 'table-dark.svg');
		if ($term !== '') {
			foreach ($this->rooms($user->getUID(), $term, $query->getLimit()) as $r) {
				$out[] = new SearchResultEntry($icon, $r['name'], $r['kind'] === 'meeting' ? $this->l->t('Meeting') : $this->l->t('Room'),
					$this->urls->linkToRouteAbsolute($r['kind'] === 'direct' ? 'roundtable.page.chatRoom' : 'roundtable.page.room', ['token' => $r['token']]), 'icon-roundtable');
			}
			if (mb_strlen($term) > 2) {
				foreach ($this->db->searchMessages($user->getUID(), $term, $query->getLimit()) as $m) {
					$out[] = new SearchResultEntry($icon, mb_substr((string)$m['body'], 0, 120), $m['actor_name'] . ' · ' . $m['room_name'],
						$this->urls->linkToRouteAbsolute('roundtable.page.chatRoom', ['token' => $m['room_token']]) . '#m' . ((int)$m['thread_id'] > 0 ? $m['thread_id'] . '.' : '') . $m['id'], 'icon-roundtable');
				}
				foreach ($this->db->searchLines($user->getUID(), $term, $query->getLimit()) as $m) {
					$out[] = new SearchResultEntry($icon, '“' . mb_substr((string)$m['body'], 0, 120) . '”', $this->l->t('Said by %1$s · %2$s', [$m['actor_name'], $m['room_name']]),
						$this->urls->linkToRouteAbsolute('roundtable.page.room', ['token' => $m['room_token']]) . '#minutes', 'icon-roundtable');
				}
			}
		}
		return SearchResult::complete($this->getName(), $out);
	}
}
