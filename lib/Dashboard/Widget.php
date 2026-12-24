<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Dashboard;

use OCA\RoundTable\AppInfo\Application;
use OCA\RoundTable\Service\Db;
use OCP\Dashboard\IAPIWidgetV2;
use OCP\Dashboard\IButtonWidget;
use OCP\Dashboard\IIconWidget;
use OCP\Dashboard\Model\WidgetButton;
use OCP\Dashboard\Model\WidgetItem;
use OCP\Dashboard\Model\WidgetItems;
use OCP\IDateTimeFormatter;
use OCP\IL10N;
use OCP\IURLGenerator;

class Widget implements IAPIWidgetV2, IIconWidget, IButtonWidget {
	public function __construct(
		private Db $db,
		private IL10N $l,
		private IURLGenerator $urls,
		private IDateTimeFormatter $dates,
	) {
	}

	public function getId(): string {
		return Application::APP_ID;
	}

	public function getTitle(): string {
		return $this->l->t('Meetings and rooms');
	}

	public function getOrder(): int {
		return 20;
	}

	public function getIconClass(): string {
		return 'icon-roundtable';
	}

	public function getIconUrl(): string {
		return $this->urls->getAbsoluteURL($this->urls->imagePath(Application::APP_ID, 'table-dark.svg'));
	}

	public function getUrl(): ?string {
		return $this->urls->linkToRouteAbsolute('roundtable.page.index');
	}

	public function load(): void {
		\OCP\Util::addStyle(Application::APP_ID, 'ring');
	}

	public function getWidgetButtons(string $userId): array {
		return [new WidgetButton(WidgetButton::TYPE_NEW, $this->urls->linkToRouteAbsolute('roundtable.page.index') . '#new', $this->l->t('Plan a meeting'))];
	}

	public function getItemsV2(string $userId, ?string $since = null, int $limit = 7): WidgetItems {
		$now = time();
		$ids = array_column($this->db->all('rtv_members', ['uid' => $userId]), 'room_id');
		$rooms = $this->db->all('rtv_rooms', ['id' => $ids], 'active_at', true, 60);
		$live = array_column($this->db->all('rtv_calls', ['room_id' => $ids, 'ended_at' => 0]), 'room_id');
		$unread = $this->db->unread($userId, $ids);
		$rank = fn ($r) => in_array($r['id'], $live, true) ? 0 : ($r['starts_at'] > $now - 900 && $r['state'] === 'open' ? $r['starts_at'] : PHP_INT_MAX);
		$rooms = array_filter($rooms, fn ($r) => $rank($r) < PHP_INT_MAX || isset($unread[$r['id']]));
		usort($rooms, fn ($a, $b) => $rank($a) <=> $rank($b));
		$items = [];
		foreach (array_slice($rooms, 0, $limit) as $r) {
			$sub = in_array($r['id'], $live, true) ? $this->l->t('Live now') : ($rank($r) < PHP_INT_MAX
				? $this->dates->formatDateTime($r['starts_at'], 'medium', 'short') . ' · ' . $this->l->n('%n minute', '%n minutes', intdiv($r['ends_at'] - $r['starts_at'], 60))
				: $this->l->n('%n new message', '%n new messages', $unread[$r['id']]));
			$items[] = new WidgetItem($r['name'], $sub, $this->urls->linkToRouteAbsolute('roundtable.page.room', ['token' => $r['token']]), $this->getIconUrl(), (string)$r['id']);
		}
		return new WidgetItems($items, $items ? '' : $this->l->t('Nothing planned. Enjoy the quiet.'));
	}
}
