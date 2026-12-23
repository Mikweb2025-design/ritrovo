<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Ritrovo\BackgroundJob;

use OCA\Ritrovo\Service\Db;
use OCA\Ritrovo\Service\MeetingService;
use OCA\Ritrovo\Service\SpeechService;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\BackgroundJob\TimedJob;

/** Closes calls whose people simply closed the laptop, and forgets old connection data. */
class Sweep extends TimedJob {
	public function __construct(
		ITimeFactory $time,
		private Db $db,
		private MeetingService $meetings,
		private SpeechService $speech,
	) {
		parent::__construct($time);
		$this->setInterval(300);
	}

	protected function run($argument): void {
		foreach ($this->db->all('rtv_calls', ['ended_at' => 0]) as $c) {
			$room = $this->db->one('rtv_rooms', ['id' => $c['room_id']]);
			if ($room !== null) {
				$this->meetings->sweep($room);
			}
		}
		foreach ($this->db->all('rtv_calls', ['transcript' => [1, 2], 'transcript_file' => 0]) as $c) {
			$room = $this->db->one('rtv_rooms', ['id' => $c['room_id']]);
			if ($room !== null) {
				$this->speech->settle($room);
			}
		}
		$this->db->delete('rtv_sessions', ['seen_at' => ['<', time() - 3600]]);
		$this->db->delete('rtv_signals', ['created_at' => ['<', time() - 300]]);
	}
}
