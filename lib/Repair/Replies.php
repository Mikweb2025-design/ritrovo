<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Repair;

use OCA\RoundTable\Service\CalendarService;
use OCA\RoundTable\Service\Db;
use OCP\Migration\IOutput;
use OCP\Migration\IRepairStep;

/** Picks up what people from outside answered before Round Table listened to it. */
class Replies implements IRepairStep {
	public function __construct(
		private Db $db,
		private CalendarService $calendar,
	) {
	}

	public function getName(): string {
		return 'Read the answers to Round Table invitations';
	}

	public function run(IOutput $output): void {
		foreach ($this->db->all('rtv_rooms', ['state' => 'open'], 'id', true, 500) as $room) {
			if ($room['cal_object'] !== '' && ($room['kind'] === 'space' || $room['ends_at'] > time() - 86400)) {
				$this->calendar->replies($room);
			}
		}
	}
}
