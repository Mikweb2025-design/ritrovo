<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\BackgroundJob;

use OCA\RoundTable\Service\ProtocolService;
use OCA\RoundTable\Service\CalendarService;
use OCA\RoundTable\Service\Db;
use OCA\RoundTable\Service\MeetingService;
use OCA\RoundTable\Service\MinutesService;
use OCA\RoundTable\Service\RoomService;
use OCA\RoundTable\Service\SpeechService;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\BackgroundJob\TimedJob;
use Psr\Log\LoggerInterface;

/** Closes calls whose people simply closed the laptop, and forgets old connection data. */
class Sweep extends TimedJob {
	public function __construct(
		ITimeFactory $time,
		private Db $db,
		private MeetingService $meetings,
		private SpeechService $speech,
		private ProtocolService $protocol,
		private RoomService $rooms,
		private LoggerInterface $logger,
		private \OCA\RoundTable\Service\ChatService $chat,
		private \OCA\RoundTable\Service\RecordingService $tapes,
	) {
		parent::__construct($time);
		$this->setInterval(300);
	}

	/** One room that fails must not hold up all the others. */
	private function safely(callable $do): void {
		try {
			$do();
		} catch (\Throwable $e) {
			$this->logger->warning('Round Table: a step of the background job failed', ['app' => 'roundtable', 'exception' => $e]);
		}
	}

	/** @param callable(array,array):void $do */
	private function calls(array $where, callable $do): void {
		foreach ($this->db->all('rtv_calls', $where) as $c) {
			$room = $this->db->one('rtv_rooms', ['id' => $c['room_id']]);
			if ($room !== null) {
				$this->safely(fn () => $do($room, $c));
			}
		}
	}

	protected function run($argument): void {
		$this->calls(['ended_at' => 0], fn ($room) => $this->meetings->sweep($room));
		$this->calls(['transcript' => [1, 2], 'transcript_file' => 0], fn ($room) => $this->speech->settle($room));
		$day = ['ended_at' => ['>', time() - 86400]];
		// The request that wrote it died on the way: it counts as failed, and the next line writes it.
		$this->calls(['transcript_file' => -1] + $day, fn ($room, $c) => $this->speech->stuck($c));
		$this->calls(['transcript_file' => MinutesService::FAILED] + $day, fn ($room, $c) => $this->speech->fileAgain($room, $c));
		$this->calls(['minutes_file' => MinutesService::FAILED] + $day, fn ($room, $c) => $this->meetings->notesAgain($room, $c));
		$this->safely(fn () => $this->chat->due());
		$this->safely(fn () => $this->chat->expire());
		$this->safely(fn () => $this->protocol->sweep());
		$this->safely(fn () => $this->speech->tidy());
		$this->safely(fn () => $this->tapes->sweep());
		// An account was deleted or switched off: perhaps only its answer was missing.
		foreach ($this->db->all('rtv_rooms', ['kind' => 'meeting', 'state' => 'open', 'starts_at' => ['>', time()]]) as $room) {
			$this->safely(fn () => $this->meetings->resettle($room, new \OCA\RoundTable\Service\Actor($room['owner'], $this->rooms->name($room['owner']), $room['owner'], 'owner')));
		}
		// Rooms made in the calendar's editor whose event was never saved. One that people used stays.
		foreach ($this->db->all('rtv_rooms', ['cal_uri' => CalendarService::PENDING, 'active_at' => ['<', time() - 2 * 86400]]) as $room) {
			$this->safely(function () use ($room): void {
				if ($this->db->one('rtv_calls', ['room_id' => $room['id']]) !== null || $this->db->count('rtv_messages', ['room_id' => $room['id'], 'kind' => ['text', 'file']]) > 0) {
					$this->db->update('rtv_rooms', ['cal_uri' => ''], ['id' => $room['id']]);
					return;
				}
				$this->speech->forgetRoom($room['id']);
				$this->rooms->delete($room);
			});
		}
		$this->db->delete('rtv_sessions', ['seen_at' => ['<', time() - 3600]]);
		$this->db->delete('rtv_signals', ['created_at' => ['<', time() - 300]]);
	}
}
