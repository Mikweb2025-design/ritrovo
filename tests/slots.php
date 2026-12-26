<?php /* Free times against a full calendar. Run inside a throwaway Nextcloud with the users anna and jonas. */ require '/var/www/html/lib/base.php'; \OC_App::loadApps();
$um = \OCP\Server::get(\OCP\IUserManager::class); $u = $um->get('jonas'); \OCP\Server::get(\OCP\IUserSession::class)->setUser($u); $u->setSystemEMailAddress('jonas@example.invalid');
$b = \OCP\Server::get(\OCA\DAV\CalDAV\CalDavBackend::class); $p = 'principals/users/jonas'; $c = null;
foreach ($b->getCalendarsForUser($p) as $x) if ($x['uri'] === 'busytest') $c = $x['id'];
$z = new DateTimeZone('Europe/Berlin'); $base = (new DateTimeImmutable('next monday', $z));
if ($c === null) { $c = $b->createCalendar($p, 'busytest', ['{DAV:}displayname' => 'Busy']);
	for ($d = 0; $d < 5; $d++) foreach ([[9, 0, 90], [11, 0, 60], [13, 0, 45], [14, 30, 90]] as $i => [$h, $m, $len]) {
		if ($d > 1 && $i > 1) continue; $s = $base->modify("+$d day")->setTime($h, $m); $e = $s->modify("+$len minutes"); $f = fn ($t) => $t->setTimezone(new DateTimeZone('UTC'))->format('Ymd\THis\Z');
		$b->createCalendarObject($c, "t$d$i.ics", "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//t//t//EN\r\nBEGIN:VEVENT\r\nUID:t$d$i\r\nDTSTAMP:20261226T000000Z\r\nDTSTART:{$f($s)}\r\nDTEND:{$f($e)}\r\nSUMMARY:Busy $d$i\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n"); } }
$svc = \OCP\Server::get(\OCA\RoundTable\Service\CalendarService::class); $now = $base->setTime(7, 0)->getTimestamp(); $out = []; $ms = [];
foreach ([30, 60, 120] as $len) { $l = []; for ($i = 0; $i < 7; $i++) { $a = microtime(true); $r = $svc->slots('jonas', ['anna'], $len, 'Europe/Berlin', $now); $l[] = (microtime(true) - $a) * 1000; } sort($l); $ms[] = round($l[3], 1); $out[] = array_map(fn ($x) => (new DateTimeImmutable('@' . $x['start']))->setTimezone($z)->format('D H:i'), $r); }
$want = [['Mon 10:30', 'Mon 12:30', 'Tue 10:30'], ['Mon 12:00', 'Mon 16:00', 'Tue 12:00'], ['Wed 12:00', 'Wed 14:00', 'Thu 12:00']];
foreach (['short ones between two meetings', 'an hour', 'a long one is found behind two full days'] as $k => $name) echo $out[$k] === $want[$k] ? 'ok   ' : 'FAIL ', $name, ' ', $ms[$k], ' ms ', json_encode($out[$k]), "\n";
$um->get('anna')->setSystemEMailAddress('anna@example.test'); $pa = 'principals/users/anna'; $ca = $b->createCalendar($pa, 'away', ['{DAV:}displayname' => 'Away']); $f = fn ($t) => $t->setTimezone(new DateTimeZone('UTC'))->format('Ymd\THis\Z');
for ($d = 0; $d < 3; $d++) $b->createCalendarObject($ca, "a$d.ics", "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//t//t//EN\r\nBEGIN:VEVENT\r\nUID:a$d\r\nDTSTAMP:20261226T000000Z\r\nDTSTART:{$f($base->modify("+$d day")->setTime(8, 0))}\r\nDTEND:{$f($base->modify("+$d day")->setTime(18, 0))}\r\nSUMMARY:Away\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n");
$b->deleteCalendar($c, true); $a = microtime(true); $r = $svc->slots('jonas', ['anna'], 30, 'Europe/Berlin', $now); $o = array_map(fn ($x) => (new DateTimeImmutable('@' . $x['start']))->setTimezone($z)->format('D H:i'), $r);
echo ($o[0] ?? '') === 'Thu 09:00' ? 'ok   ' : 'FAIL ', 'somebody else is away for three days ', round((microtime(true) - $a) * 1000), ' ms ', json_encode($o), "\n"; $b->deleteCalendar($ca, true);
