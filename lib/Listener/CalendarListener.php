<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Listener;

use OCA\RoundTable\Service\Actor;
use OCA\RoundTable\Service\CalendarService;
use OCA\RoundTable\Service\Db;
use OCA\RoundTable\Service\GuestService;
use OCA\RoundTable\Service\MeetingService;
use OCA\RoundTable\Service\MinutesService;
use OCA\RoundTable\Service\Notifier;
use OCA\RoundTable\Service\RoomService;
use OCP\Calendar\Events\AbstractCalendarObjectEvent;
use OCP\Calendar\Events\CalendarObjectDeletedEvent;
use OCP\Calendar\Events\CalendarObjectMovedEvent;
use OCP\Calendar\Events\CalendarObjectMovedToTrashEvent;
use OCP\EventDispatcher\Event;
use OCP\EventDispatcher\IEventListener;
use OCP\IUserManager;
use Psr\Log\LoggerInterface;
use Sabre\VObject\Reader;

/** A room follows its event: when somebody moves, renames or deletes it in the calendar, or invites more people there. */
class CalendarListener implements IEventListener {
	public function __construct(
		private Db $db,
		private RoomService $rooms,
		private MeetingService $meetings,
		private Notifier $notifier,
		private IUserManager $users,
		private LoggerInterface $logger,
		private GuestService $outside,
		private MinutesService $minutes,
	) {
	}

	public function handle(Event $event): void {
		if (CalendarService::$writing) {
			return;
		}
		try {
			// Whatever happens here, saving the event must not fail because of it.
			if ($event instanceof CalendarObjectMovedEvent) {
				$this->moved($event);
			} elseif ($event instanceof AbstractCalendarObjectEvent) {
				$this->follow($event);
			}
		} catch (\Throwable $e) {
			$this->logger->warning('Round Table could not follow a calendar event', ['app' => 'roundtable', 'exception' => $e]);
		}
	}

	private function room(string $ics): ?array {
		$flat = preg_replace('/\r?\n[ \t]/', '', $ics) ?? '';
		return preg_match('#/apps/roundtable/r/([A-Za-z0-9]{8,24})#', $flat, $m) ? $this->db->one('rtv_rooms', ['token' => $m[1]]) : null;
	}

	private function moved(CalendarObjectMovedEvent $event): void {
		$o = $event->getObjectData();
		$room = $this->room((string)($o['calendardata'] ?? ''));
		$to = $event->getTargetCalendarData();
		if ($room !== null && $room['cal_object'] === $o['uri'] && ($to['principaluri'] ?? '') === 'principals/users/' . $room['owner']) {
			$this->db->update('rtv_rooms', ['cal_uri' => $to['uri']], ['id' => $room['id']]);
		}
	}

	private function follow(AbstractCalendarObjectEvent $event): void {
		$o = $event->getObjectData();
		$cal = $event->getCalendarData();
		$room = $this->room((string)($o['calendardata'] ?? ''));
		// Only the owner's own event counts, never the copy of an invited person.
		if ($room !== null && $room['cal_uri'] === CalendarService::PENDING && ($cal['principaluri'] ?? '') !== 'principals/users/' . $room['owner']) {
			// In a calendar of somebody else, a shared one or that of an invited person: the room is in use.
			// The owner's own event may still follow; copies for invited people are often saved first.
			$this->db->update('rtv_rooms', ['cal_uri' => CalendarService::KEPT], ['id' => $room['id'], 'cal_uri' => CalendarService::PENDING]);
		}
		if ($room === null || ($cal['principaluri'] ?? '') !== 'principals/users/' . $room['owner']) {
			return;
		}
		$fresh = in_array($room['cal_uri'], [CalendarService::PENDING, CalendarService::KEPT], true);
		if (!$fresh && ($room['cal_object'] === '' || $room['cal_object'] !== $o['uri'])) {
			return;
		}
		$me = new Actor($room['owner'], $this->rooms->name($room['owner']), $room['owner'], 'owner');
		$v = Reader::read((string)$o['calendardata']);
		$e = null;
		foreach ($v->select('VEVENT') as $x) {
			$e = isset($x->{'RECURRENCE-ID'}) ? $e : $x;
		}
		$gone = $event instanceof CalendarObjectDeletedEvent || $event instanceof CalendarObjectMovedToTrashEvent;
		if ($gone || $e === null || strtoupper((string)$e->STATUS) === 'CANCELLED') {
			if (!$fresh && $room['state'] === 'open' && $room['starts_at'] > time()) {
				$this->meetings->cancel(['cal_object' => ''] + $room, $me, array_map(fn ($a) => (string)preg_replace('/^mailto:/', '', strtolower((string)$a)), $e?->select('ATTENDEE') ?? []));
			}
			return;
		}
		// An event for the whole day, or one without a zone of its own, is meant where the owner is.
		$zone = $this->minutes->zone($room['owner']);
		$start = $e->DTSTART->getDateTime($zone)->getTimestamp();
		$end = isset($e->DTEND) ? $e->DTEND->getDateTime($zone)->getTimestamp()
			: (isset($e->DURATION) ? $e->DTSTART->getDateTime($zone)->add($e->DURATION->getDateInterval())->getTimestamp() : $start + 1800);
		$set = ['cal_uri' => $cal['uri'], 'cal_object' => $o['uri'], 'state' => 'open'];
		$name = RoomService::clean((string)$e->SUMMARY, 200);
		if ($name !== '') {
			$set['name'] = $name;
		}
		if (isset($e->RRULE)) {
			// The same room every week: it stays open and has no end of its own.
			$set += ['kind' => 'space', 'starts_at' => 0, 'ends_at' => 0, 'planned_end' => 0, 'saved_min' => 0];
		} else {
			$end = max($end, $start + 300);
			$set += ['kind' => 'meeting', 'starts_at' => $start, 'ends_at' => $end, 'planned_end' => $end + 60 * ($room['state'] === 'cancelled' ? 0 : $room['saved_min'])];
			if ($room['state'] === 'cancelled') {
				$this->notifier->withdraw($room, 'off');
				$set['saved_min'] = 0; // brought back from the bin: it has its full length again
			}
		}
		$set = array_filter($set, fn ($x, $k) => $room[$k] !== $x, ARRAY_FILTER_USE_BOTH);
		if ($set) {
			$this->db->update('rtv_rooms', $set, ['id' => $room['id']]);
			$room = $set + $room;
			if (!$fresh && isset($set['starts_at']) && $set['starts_at'] > 0) {
				$this->rooms->system($room, $me, 'moved', ['at' => $start]);
			}
		}
		$this->outside->replies($room, $e->select('ATTENDEE'));
		$known = $this->rooms->memberIds($room);
		$gone = $this->rooms->parted($room['id'], []);
		$new = $listed = [];
		foreach ($e->select('ATTENDEE') as $a) {
			foreach ($this->users->getByEmail(preg_replace('/^mailto:/i', '', (string)$a) ?? '') as $u) {
				$listed[] = $u->getUID();
				if (!in_array($u->getUID(), $gone, true) && !in_array($u->getUID(), $known, true) && !in_array($u->getUID(), $new, true)) {
					$new[] = $u->getUID();
				}
			}
		}
		if ($off = array_diff($gone, $listed)) {
			$this->rooms->parted($room['id'], [], $off); // off the list there as well: whoever is invited anew from now on is meant
		}
		foreach ($new as $uid) {
			$this->rooms->join($room, $uid);
		}
		if ($new) {
			$this->notifier->send($new, 'invited', $room, ['by' => $room['owner'], 'points' => 0], 'invite');
		}
		if ($set || $new) {
			$this->db->bump($room['id']);
		}
	}
}
