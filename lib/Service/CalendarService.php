<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Service;

use DateTimeImmutable;
use DateTimeZone;
use OCA\DAV\CalDAV\CalDavBackend;
use OCA\DAV\CalDAV\EmbeddedCalDavServer;
use OCP\Calendar\ICalendarIsShared;
use OCP\Calendar\ICalendarIsWritable;
use OCP\Calendar\ICreateFromString;
use OCP\Calendar\IManager;
use OCP\IConfig;
use OCP\IDBConnection;
use OCP\IUserManager;
use OCP\L10N\IFactory;
use OCP\Server;
use Psr\Log\LoggerInterface;
use Sabre\VObject\Component\VCalendar;
use Sabre\VObject\ITip\Broker;
use Sabre\VObject\ITip\Message;
use Sabre\VObject\Reader;

/** Everything that touches calendars: events with invitations, their changes, free slots and tasks. */
class CalendarService {
	/** Marks a room that was made inside the calendar's editor and whose event is not saved yet. */
	public const PENDING = '*';
	/** Made in the editor and part of a saved event that is not the owner's own. */
	public const KEPT = '**';
	/** True while Round Table itself changes an event, so it does not follow its own steps. */
	public static bool $writing = false;

	public function __construct(
		private IManager $manager,
		private IUserManager $users,
		private IFactory $l10n,
		private IConfig $config,
		private LoggerInterface $logger,
		private \OCP\ICacheFactory $caches,
	) {
	}

	private function principal(string $uid): string {
		return 'principals/users/' . $uid;
	}

	private function own(string $uid): ?ICreateFromString {
		$first = null;
		foreach ($this->manager->getCalendarsForPrincipal($this->principal($uid)) as $c) {
			if (!$c instanceof ICreateFromString || $c->isDeleted()
				|| ($c instanceof ICalendarIsWritable && !$c->isWritable()) || ($c instanceof ICalendarIsShared && $c->isShared())) {
				continue;
			}
			if ($c->getUri() === 'personal') {
				return $c;
			}
			$first ??= $c;
		}
		return $first;
	}

	/** The host's own time zone, described in the event so that every mail program understands it. */
	private function zone(string $uid, VCalendar $v, int $at): DateTimeZone {
		try {
			$zone = new DateTimeZone($this->config->getUserValue($uid, 'core', 'timezone', '') ?: $this->config->getSystemValueString('default_timezone', 'UTC'));
		} catch (\Throwable) {
			$zone = new DateTimeZone('UTC');
		}
		if (in_array($zone->getName(), ['UTC', 'Etc/UTC', 'GMT'], true)) {
			return new DateTimeZone('UTC');
		}
		$t = $v->add('VTIMEZONE', ['TZID' => $zone->getName()]);
		$say = fn (int $s): string => sprintf('%s%02d%02d', $s < 0 ? '-' : '+', intdiv(abs($s), 3600), intdiv(abs($s) % 3600, 60));
		$all = $zone->getTransitions($at - 400 * 86400, $at + 400 * 86400) ?: [];
		$before = $all[0]['offset'] ?? 0;
		foreach (count($all) > 1 ? array_slice($all, 1) : $all as $x) {
			$t->add($v->createComponent($x['isdst'] ? 'DAYLIGHT' : 'STANDARD', [
				'DTSTART' => gmdate('Ymd\THis', count($all) > 1 ? $x['ts'] + $before : 0), 'TZOFFSETFROM' => $say($before), 'TZOFFSETTO' => $say($x['offset']), 'TZNAME' => $x['abbr'],
			]));
			$before = $x['offset'];
		}
		return $zone;
	}

	/**
	 * Creates the event in the organiser's calendar. Nextcloud itself invites the attendees.
	 * @param array{name:string,about:string,starts_at:int,ends_at:int,token:string} $room
	 * @param list<array{email:string,name:string}> $attendees
	 * @return array{0:string,1:string}|null calendar uri and object name
	 */
	public function create(string $uid, array $room, string $link, array $attendees): ?array {
		$user = $this->users->get($uid);
		$cal = $this->own($uid);
		if ($user === null || $cal === null) {
			return null;
		}
		$v = new VCalendar(['PRODID' => '-//Round Table//Nextcloud//EN']);
		$zone = $this->zone($uid, $v, $room['starts_at']);
		$join = $this->l10n->get('roundtable', $this->l10n->getUserLanguage($user))->t('Join the video call');
		$e = $v->add('VEVENT', [
			'UID' => 'roundtable-' . $room['token'],
			'SUMMARY' => $room['name'],
			'DTSTART' => (new DateTimeImmutable('@' . $room['starts_at']))->setTimezone($zone),
			'DTEND' => (new DateTimeImmutable('@' . $room['ends_at']))->setTimezone($zone),
			'LOCATION' => $link,
			'DESCRIPTION' => trim($room['about'] . "\n\n" . $join . ":\n" . $link),
			'STATUS' => 'CONFIRMED',
			'SEQUENCE' => 0,
		]);
		$mail = $user->getEMailAddress();
		if ($mail && $attendees) {
			$e->add('ORGANIZER', 'mailto:' . $mail, ['CN' => $user->getDisplayName()]);
			$e->add('ATTENDEE', 'mailto:' . $mail, ['CN' => $user->getDisplayName(), 'PARTSTAT' => 'ACCEPTED', 'ROLE' => 'CHAIR']);
			foreach ($attendees as $a) {
				if (strcasecmp($a['email'], $mail) !== 0) {
					$e->add('ATTENDEE', 'mailto:' . $a['email'], ['CN' => $a['name'], 'PARTSTAT' => 'NEEDS-ACTION', 'RSVP' => 'TRUE', 'ROLE' => 'REQ-PARTICIPANT']);
				}
			}
		}
		$alarm = $e->add('VALARM', ['ACTION' => 'DISPLAY', 'DESCRIPTION' => $room['name']]);
		$alarm->add('TRIGGER', '-PT5M');
		$object = 'roundtable-' . $room['token'] . '.ics';
		self::$writing = true;
		try {
			$cal->createFromString($object, $v->serialize());
			return [$cal->getUri(), $object];
		} catch (\Throwable $ex) {
			$this->logger->warning('Round Table could not create the calendar event', ['app' => 'roundtable', 'exception' => $ex]);
			return null;
		} finally {
			self::$writing = false;
		}
	}

	/** Moves the end or cancels the event as its organiser, so attendees get the usual calendar update. */
	public function change(array $room, ?int $end, bool $cancel = false): bool {
		return $this->edit($room, function ($e) use ($end, $cancel): void {
			if ($end !== null && $e->DTSTART->hasTime()) { // an event for the whole day has no minutes to give back
				unset($e->DURATION);
				$e->DTEND = (new DateTimeImmutable('@' . $end))->setTimezone($e->DTSTART->getDateTime()->getTimezone());
			}
			if ($cancel) {
				$e->STATUS = 'CANCELLED';
			}
		});
	}

	/** The meeting has a new name, also for everybody who has it in their calendar. */
	public function rename(array $room, string $name): bool {
		return $this->edit($room, function ($e) use ($name): void {
			$e->SUMMARY = $name;
		});
	}

	/**
	 * Adds people to the event; Nextcloud then mails them the invitation.
	 * @param list<array{email:string,name:string}> $attendees
	 */
	public function invite(array $room, array $attendees): bool {
		$host = $this->users->get($room['owner']);
		$mail = $host?->getEMailAddress();
		return $mail && $this->edit($room, function ($e) use ($attendees, $host, $mail): void {
			if (!isset($e->ORGANIZER)) {
				$e->add('ORGANIZER', 'mailto:' . $mail, ['CN' => $host->getDisplayName()]);
				$e->add('ATTENDEE', 'mailto:' . $mail, ['CN' => $host->getDisplayName(), 'PARTSTAT' => 'ACCEPTED', 'ROLE' => 'CHAIR']);
			}
			$known = array_map(fn ($a) => strtolower((string)$a), $e->select('ATTENDEE'));
			foreach ($attendees as $a) {
				if (!in_array('mailto:' . strtolower($a['email']), $known, true)) {
					$e->add('ATTENDEE', 'mailto:' . $a['email'], ['CN' => $a['name'], 'PARTSTAT' => 'NEEDS-ACTION', 'RSVP' => 'TRUE', 'ROLE' => 'REQ-PARTICIPANT']);
				}
			}
		});
	}

	/** Takes somebody out of the event; the calendar tells them. */
	public function uninvite(array $room, string $email): void {
		if (in_array($email, $this->attendees($room), true)) {
			$this->edit($room, function ($e) use ($email): void {
				foreach ($e->select('ATTENDEE') as $a) {
					if (strcasecmp((string)$a, 'mailto:' . $email) === 0) {
						$e->remove($a);
					}
				}
			});
		}
	}

	/** Reads what those invited have answered so far. */
	public function replies(array $room): void {
		$e = $this->event($room);
		if ($e !== null) {
			Server::get(GuestService::class)->replies($room, $e->select('ATTENDEE'));
		}
	}

	/** Whom the calendar's mail did not reach. @return string[] addresses in small letters */
	public function unsent(array $room): array {
		return $this->attendees($room, true);
	}

	/** @return string[] */
	public function attendees(array $room, bool $missed = false): array {
		$out = [];
		foreach ($this->event($room)?->select('ATTENDEE') ?? [] as $a) {
			if (!$missed || preg_match('/^[35]/', (string)($a['SCHEDULE-STATUS'] ?? ''))) {
				$out[] = preg_replace('/^mailto:/', '', strtolower((string)$a));
			}
		}
		return $out;
	}

	private function event(array $room): ?\Sabre\VObject\Component {
		if ($room['cal_object'] === '') {
			return null;
		}
		try {
			$embedded = new EmbeddedCalDavServer(false);
			$server = $embedded->getServer();
			$server->getPlugin('auth')->setCurrentPrincipal($this->principal($room['owner']));
			$old = $server->tree->getNodeForPath('calendars/' . $room['owner'] . '/' . $room['cal_uri'] . '/' . $room['cal_object'])->get();
			return Reader::read(is_resource($old) ? (string)stream_get_contents($old) : (string)$old)->VEVENT;
		} catch (\Throwable) {
			return null;
		}
	}

	private function edit(array $room, callable $how): bool {
		if ($room['cal_object'] === '') {
			return false;
		}
		self::$writing = true;
		try {
			$embedded = new EmbeddedCalDavServer(false);
			$server = $embedded->getServer();
			$server->getPlugin('auth')->setCurrentPrincipal($this->principal($room['owner']));
			$path = 'calendars/' . $room['owner'] . '/' . $room['cal_uri'] . '/' . $room['cal_object'];
			// The scheduling plugin finds the previous version through the request address.
			$server->httpRequest->setBaseUrl($server->getBaseUri());
			$server->httpRequest->setUrl($server->getBaseUri() . $path);
			$node = $server->tree->getNodeForPath($path);
			$old = $node->get();
			$v = Reader::read(is_resource($old) ? (string)stream_get_contents($old) : (string)$old);
			$e = $v->VEVENT;
			$how($e);
			$e->SEQUENCE = (int)(string)($e->SEQUENCE ?? 0) + 1;
			$e->DTSTAMP = new DateTimeImmutable('now', new DateTimeZone('UTC'));
			$plugin = $server->getPlugin('caldav-schedule');
			if ($plugin !== null && method_exists($plugin, 'setPathOfCalendarObjectChange')) {
				$plugin->setPathOfCalendarObjectChange($path);
			}
			$server->updateFile($path, $v->serialize());
			return true;
		} catch (\Throwable $ex) {
			$this->logger->warning('Round Table could not update the calendar event', ['app' => 'roundtable', 'exception' => $ex]);
			return false;
		} finally {
			self::$writing = false;
		}
	}

	/** Writes the answer from an invitation mail into the event of the room it belongs to. The token is the secret from that mail. */
	public function answer(string $token, string $answer): bool {
		$db = Server::get(IDBConnection::class);
		$q = $db->getQueryBuilder();
		$q->select('*')->from('calendar_invitations')->where($q->expr()->eq('token', $q->createNamedParameter($token)));
		$r = $q->executeQuery();
		$row = $r->fetch();
		$r->closeCursor();
		if (!$row || (int)$row['expiration'] < time()) {
			return false;
		}
		$backend = Server::get(CalDavBackend::class);
		$rooms = Server::get(Db::class);
		foreach ($this->users->getByEmail((string)preg_replace('/^mailto:/i', '', $row['organizer'])) as $user) {
			$path = $backend->getCalendarObjectByUID($this->principal($user->getUID()), $row['uid']);
			[$uri, $object] = explode('/', (string)$path, 2) + ['', ''];
			$room = $object === '' ? null : $rooms->one('rtv_rooms', ['owner' => $user->getUID(), 'cal_object' => $object]);
			if ($room === null) {
				continue;
			}
			$cal = $backend->getCalendarByUri($this->principal($user->getUID()), $uri);
			$old = $cal ? $backend->getCalendarObject($cal['id'], $object) : null;
			if (!$old) {
				continue;
			}
			$m = new Message();
			$m->uid = $row['uid'];
			$m->component = 'VEVENT';
			$m->method = 'REPLY';
			$m->sequence = (int)$row['sequence'];
			$m->sender = $row['attendee'];
			$m->recipient = $row['organizer'];
			$m->message = Reader::read("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nMETHOD:REPLY\r\nBEGIN:VEVENT\r\nATTENDEE;PARTSTAT=$answer:{$row['attendee']}\r\nORGANIZER:{$row['organizer']}\r\nUID:{$row['uid']}\r\n"
				. "SEQUENCE:{$row['sequence']}\r\nREQUEST-STATUS:2.0;Success\r\n" . rtrim((string)($row['recurrenceid'] ?? '')) . (empty($row['recurrenceid']) ? '' : "\r\n") . "END:VEVENT\r\nEND:VCALENDAR\r\n");
			$new = (new Broker())->processMessage($m, Reader::read($old['calendardata']));
			if (!$new) {
				continue;
			}
			self::$writing = true;
			try {
				$backend->updateCalendarObject($cal['id'], $object, $new->serialize());
			} finally {
				self::$writing = false;
			}
			Server::get(GuestService::class)->replies($room, $new->VEVENT->select('ATTENDEE'));
			return true;
		}
		return false;
	}

	/** The start page asks again and again. All calendars are searched once a minute, and at once when one of the own meetings has changed. */
	public function agendaSoon(string $uid, int $from, int $to, string $mark): array {
		$cache = $this->caches->createDistributed('roundtable-agenda');
		$key = md5(implode('|', [$uid, $from, $to, $mark]));
		$known = $cache->get($key);
		if (!is_array($known)) {
			$known = $this->agenda($uid, $from, $to);
			$cache->set($key, $known, 60);
		}
		return $known;
	}

	/** @return list<array{title:string,start:int,end:int,location:string,token:string,allDay:bool}> */
	public function agenda(string $uid, int $from, int $to): array {
		$out = [];
		try {
			$q = $this->manager->newQuery($this->principal($uid));
			$q->setTimerangeStart(new DateTimeImmutable('@' . $from));
			$q->setTimerangeEnd(new DateTimeImmutable('@' . $to));
			$q->addType('VEVENT');
			$q->setLimit(100);
			foreach ($this->manager->searchForPrincipal($q) as $hit) {
				foreach ($hit['objects'] ?? [] as $o) {
					$s = $o['DTSTART'][0] ?? null;
					$e = $o['DTEND'][0] ?? $s;
					if (!$s instanceof \DateTimeInterface || ($o['STATUS'][0] ?? '') === 'CANCELLED') {
						continue;
					}
					$loc = (string)($o['LOCATION'][0] ?? '');
					$text = $loc . ' ' . (string)($o['DESCRIPTION'][0] ?? '');
					$token = preg_match('#/apps/roundtable/r/([A-Za-z0-9]{8,24})#', $text, $m) ? $m[1] : '';
					$url = $token === '' && preg_match('#https?://[^\s<>"]+#', $loc, $u) ? $u[0] : '';
					$row = ['title' => (string)($o['SUMMARY'][0] ?? ''), 'start' => $s->getTimestamp(), 'end' => $e->getTimestamp(),
						'location' => $url !== '' ? $url : $loc, 'token' => $token,
						'allDay' => (string)($o['DTSTART'][1]['VALUE'] ?? '') === 'DATE'];
					if ($row['end'] >= $from && $row['start'] <= $to) {
						$out[$row['start'] . '|' . $row['title']] = $row;
					}
				}
			}
		} catch (\Throwable $ex) {
			$this->logger->info('Round Table could not read the calendar', ['app' => 'roundtable', 'exception' => $ex]);
		}
		ksort($out, SORT_NATURAL);
		return array_values($out);
	}

	/**
	 * The next times when everybody is free, on workdays between 9 and 17 in the asker's time zone.
	 * @param string[] $uids
	 * @return list<array{start:int,free:int,of:int}>
	 */
	public function slots(string $uid, array $uids, int $minutes, string $tz, int $now): array {
		$me = $this->users->get($uid);
		$mail = $me?->getEMailAddress();
		if (!$mail) {
			return [];
		}
		$emails = [];
		foreach ($uids as $u) {
			$m = $u === $uid ? null : $this->users->get($u)?->getEMailAddress();
			if ($m) {
				$emails[] = $m;
			}
		}
		try {
			$zone = new DateTimeZone($tz);
		} catch (\Throwable) {
			$zone = new DateTimeZone('UTC');
		}
		$t = (new DateTimeImmutable('@' . ((int)ceil(($now + 900) / 1800) * 1800)))->setTimezone($zone);
		$found = [];
		$checks = 0;
		$perDay = [];
		$own = []; // the own events of each day, read once
		$until = $t->modify('+14 days');
		$row = 0; // how often in a row somebody else was busy on this day
		$began = microtime(true);
		while (count($found) < 3 && $checks < 80 && $t < $until && microtime(true) - $began < 4) {
			$end = $t->modify("+$minutes minutes");
			$h = (int)$t->format('G');
			$last = $t->setTime(17, 0);
			if ((int)$t->format('N') > 5 || $h >= 17 || $end > $last) {
				$t = $t->modify('+1 day')->setTime(9, 0);
				$row = 0;
				continue;
			}
			if ($h < 9) {
				$t = $t->setTime(9, 0);
				continue;
			}
			$busy = 0;
			$own[$t->format('Ymd')] ??= array_filter($this->agenda($uid, $t->setTime(9, 0)->getTimestamp(), $last->getTimestamp()), fn ($e) => !$e['allDay']);
			$mine = array_filter($own[$t->format('Ymd')], fn ($e) => $e['end'] > $t->getTimestamp() && $e['start'] < $end->getTimestamp());
			if (!$mine && $emails) {
				$checks++; // only asking the others takes long
				try {
					foreach ($this->manager->checkAvailability($t, $end, $me, $emails) as $r) {
						$busy += $r->isAvailable() ? 0 : 1;
					}
				} catch (\Throwable $ex) {
					$this->logger->info('Round Table could not check availability', ['app' => 'roundtable', 'exception' => $ex]);
				}
			}
			if (!$mine && $busy === 0) {
				$day = $t->format('Ymd');
				$found[] = ['start' => $t->getTimestamp(), 'free' => count($emails) + 1, 'of' => count($emails) + 1];
				$perDay[$day] = ($perDay[$day] ?? 0) + 1;
				$row = 0;
				$t = $perDay[$day] >= 2 ? $t->modify('+1 day')->setTime(9, 0) : $t->modify('+2 hours');
				continue;
			}
			$row = $busy ? $row + 1 : 0;
			$t = $t->modify($row > 2 ? '+1 hour' : '+30 minutes'); // whoever is away for days is not asked every half hour
		}
		return $found;
	}

	/** Puts a task into the user's own task list. @return string|null object uri */
	/** Finds a task this app has written into somebody's own list. @return array{int,string,VCalendar}|null */
	private function task(string $uid, string $uri): ?array {
		$backend = Server::get(CalDavBackend::class);
		foreach ($backend->getCalendarsForUser($this->principal($uid)) as $c) {
			$o = ($c['{http://owncloud.org/ns}owner-principal'] ?? $this->principal($uid)) === $this->principal($uid) ? $backend->getCalendarObject($c['id'], $uri) : null;
			$v = $o ? \Sabre\VObject\Reader::read($o['calendardata']) : null;
			if ($v instanceof VCalendar && isset($v->VTODO)) {
				return [(int)$c['id'], $uri, $v];
			}
		}
		return null;
	}

	/** When it was ticked off in the task list; 0 if it was not. */
	public function taskDone(string $uid, string $uri): int {
		try {
			$todo = $this->task($uid, $uri)[2]->VTODO ?? null;
			return (string)($todo->STATUS ?? '') !== 'COMPLETED' ? 0 : (isset($todo->COMPLETED) ? max(1, $todo->COMPLETED->getDateTime()->getTimestamp()) : 1);
		} catch (\Throwable $ex) {
			$this->logger->info('Round Table could not read a task', ['app' => 'roundtable', 'exception' => $ex]);
			return 0;
		}
	}

	/** Ticks a task off or on again, or moves its day and leaves the rest as it is. */
	public function changeTask(string $uid, string $uri, bool $done, string $due): void {
		try {
			$x = $this->task($uid, $uri);
			if ($x === null) {
				return;
			}
			$todo = $x[2]->VTODO;
			if (isset($todo->RRULE)) {
				return; // one meeting does not decide about a whole series
			}
			$now = new DateTimeImmutable('now', new DateTimeZone('UTC'));
			if ($due === '' || (string)($todo->STATUS ?? '') === 'COMPLETED') {
				$todo->STATUS = $done ? 'COMPLETED' : 'NEEDS-ACTION';
				$todo->{'PERCENT-COMPLETE'} = $done ? '100' : '0';
				unset($todo->COMPLETED);
				if ($done) {
					$todo->add('COMPLETED', $now);
				}
			}
			$todo->DTSTAMP = $now;
			$todo->{'LAST-MODIFIED'} = $now;
			if ($due !== '') {
				if (isset($todo->DTSTART) && ($todo->DTSTART->hasTime() || $todo->DTSTART->getDateTime()->format('Y-m-d') > $due)) {
					unset($todo->DTSTART); // a start with a time, or after the end, would make the task invalid
				}
				unset($todo->DUE, $todo->DURATION);
				$todo->add('DUE', str_replace('-', '', $due), ['VALUE' => 'DATE']);
			}
			Server::get(CalDavBackend::class)->updateCalendarObject($x[0], $x[1], $x[2]->serialize());
		} catch (\Throwable $ex) {
			$this->logger->warning('Round Table could not change the task', ['app' => 'roundtable', 'exception' => $ex]);
		}
	}

	public function addTask(string $uid, string $title, string $due, string $note): ?string {
		try {
			$backend = Server::get(CalDavBackend::class);
			$target = null;
			foreach ($backend->getCalendarsForUser($this->principal($uid)) as $c) {
				$types = $c['{urn:ietf:params:xml:ns:caldav}supported-calendar-component-set'] ?? null;
				$owner = $c['{http://owncloud.org/ns}owner-principal'] ?? $this->principal($uid);
				if ($owner !== $this->principal($uid) || ($types !== null && !in_array('VTODO', $types->getValue(), true))) {
					continue;
				}
				$target = $c['uri'] === 'tasks' || $target === null ? $c : $target;
			}
			if ($target === null) {
				return null;
			}
			$id = 'roundtable-' . bin2hex(random_bytes(10));
			$v = new VCalendar(['PRODID' => '-//Round Table//Nextcloud//EN']);
			$todo = $v->add('VTODO', ['UID' => $id, 'SUMMARY' => $title, 'DESCRIPTION' => $note, 'STATUS' => 'NEEDS-ACTION',
				'CREATED' => new DateTimeImmutable('now', new DateTimeZone('UTC'))]);
			if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $due)) {
				$todo->add('DUE', str_replace('-', '', $due), ['VALUE' => 'DATE']);
			}
			$backend->createCalendarObject($target['id'], $id . '.ics', $v->serialize());
			return $id . '.ics';
		} catch (\Throwable $ex) {
			$this->logger->warning('Round Table could not create the task', ['app' => 'roundtable', 'exception' => $ex]);
			return null;
		}
	}
}
