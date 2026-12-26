<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\BackgroundJob;

use OCA\RoundTable\Service\Db;
use OCA\RoundTable\Service\InviteService;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\BackgroundJob\QueuedJob;

/** Sends the invitations of a large room. */
class InviteJob extends QueuedJob {
	public function __construct(ITimeFactory $time, private Db $db, private InviteService $invites) {
		parent::__construct($time);
	}

	protected function run($argument): void {
		if (isset($argument['off'])) { // the room may be gone by now
			foreach ($argument['to'] as $one) {
				$this->invites->callOff($argument['off'], $one);
			}
			return;
		}
		$room = $this->db->one('rtv_rooms', ['id' => (int)$argument['room']]);
		if ($room === null || $room['state'] === 'cancelled') {
			return;
		}
		foreach ($argument['to'] as $one) {
			$this->invites->mail($room, $argument['link'], $argument['by'], $one);
		}
	}
}
