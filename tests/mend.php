<?php require '/var/www/html/lib/base.php';
$g = fn ($c) => \OCP\Server::get('OCA\\RoundTable\\' . $c); $db = $g('Service\Db'); $say = fn ($n, $x, $m = '') => print(($x ? 'ok    ' : 'FAIL  ') . $n . ($x ? '' : ' ' . json_encode($m)) . "\n");
$me = new \OCA\RoundTable\Service\Actor('anna', 'Anna', 'anna', 'owner'); $t = time();
$id = $db->insert('rtv_rooms', ['token' => 'mendphp' . random_int(1000, 9999), 'name' => 'Mend php', 'kind' => 'space', 'owner' => 'anna', 'state' => 'open', 'created_at' => $t, 'active_at' => $t]);
$db->insert('rtv_members', ['room_id' => $id, 'uid' => 'anna', 'role' => 'owner', 'added_at' => $t]); $room = $db->one('rtv_rooms', ['id' => $id]);
$db->insert('rtv_points', ['room_id' => $id, 'title' => 'Old topic', 'minutes' => 5, 'state' => 'done', 'started_at' => $t - 9000, 'spent' => 300, 'ord' => 1]);
$call = fn ($more) => $db->one('rtv_calls', ['id' => $db->insert('rtv_calls', $more + ['room_id' => $id, 'started_at' => $t - 600, 'ended_at' => $t - 60, 'starter' => 'anna', 'starter_name' => 'Anna', 'people' => '["Anna"]', 'minutes_file' => 0])]);
$min = $g('Service\MinutesService'); $c = $call([]);
$say('an old topic makes no new file', $min->store($room, $c) === null);
$db->insert('rtv_points', ['room_id' => $id, 'title' => 'New topic', 'minutes' => 5, 'state' => 'done', 'started_at' => $t - 500, 'spent' => 300, 'ord' => 2]);
$titles = array_column($min->build($room, $c, 'anna')['sections'], 'title'); $say('only what this call dealt with is in it', $titles === ['New topic'], $titles);
// Held for a moment by another process: worth waiting for.
$min->folder('anna', 'Mend php'); $short = $call(['started_at' => $t - 510]); $h = popen('php -r ' . escapeshellarg('require "/var/www/html/lib/base.php"; \\OC_Util::setupFS("anna"); $v = new \\OC\\Files\\View("/anna/files"); $v->lockFile("Round Table/Mend php", 2); echo "held\n"; flush(); usleep(700000); $v->unlockFile("Round Table/Mend php", 2);'), 'r'); $say('another process holds it', trim((string)fgets($h)) === 'held');
$a = microtime(true); $r = $min->store($room, $short); $say('locked for a moment: waits and saves', $r !== null && microtime(true) - $a > 0.2, [round(microtime(true) - $a, 2), $r]);
// Somebody holds the folder: longer than the patience of the request, then it is free again.
$view = new \OC\Files\View('/anna/files'); $f = $min->folder('anna', 'Mend php'); $view->lockFile('Round Table/Mend php', 2);
$r = $min->store($room, $c); $say('locked for long: not saved, but noted', $r === null && $db->one('rtv_calls', ['id' => $c['id']])['minutes_file'] === -2);
$view->unlockFile('Round Table/Mend php', 2);
$run = function () { passthru('php -r ' . escapeshellarg('require "/var/www/html/lib/base.php"; $j = \OCP\Server::get("OCA\\RoundTable\\BackgroundJob\\Sweep"); (new ReflectionMethod($j, "run"))->invoke($j, null);')); }; $run();
$say('the background job saves it later', $db->one('rtv_calls', ['id' => $c['id']])['minutes_file'] > 0); $say('and it is in the chat once', $db->count('rtv_messages', ['room_id' => $id, 'kind' => 'file']) === 1);
$old = $call(['started_at' => $t - 90000, 'ended_at' => $t - 86000, 'summary_state' => 1, 'summary_at' => $t - 2000]); $busy = $call(['started_at' => $t - 90000, 'ended_at' => $t - 86000, 'summary_state' => 1, 'summary_at' => $t - 100]); $run();
$say('writing that was cut off can be started again, however old', $db->one('rtv_calls', ['id' => $old['id']])['summary_state'] === 3); $say('and one that is under way is left alone', $db->one('rtv_calls', ['id' => $busy['id']])['summary_state'] === 1);
$db->update('rtv_calls', ['transcript' => 1, 'ended_at' => $t - 3700, 'started_at' => $t - 5000], ['id' => $busy['id']]); foreach ([['ok', 'We begin with the harbour.'], ['wait', '']] as [$s, $b]) $db->insert('rtv_lines', ['room_id' => $id, 'call_id' => $busy['id'], 'uid' => 'anna', 'actor' => 'anna', 'actor_name' => 'Anna', 'at' => $t - 4000, 'state' => $s, 'body' => $b]);
$g('Service\SpeechService')->settle($room); $x = $db->one('rtv_calls', ['id' => $busy['id']]); $say('one lost piece of speech does not hold back the transcript', $x['transcript_file'] > 0, $x['transcript_file']); $db->update('rtv_calls', ['summary_state' => 0], ['id' => $x['id']]); $say('in time for the automatic notes', $x['ended_at'] > $t - 10800);
$g('Service\RoomService')->delete($room); \OC_Util::setupFS('anna'); \OCP\Server::get(\OCP\Files\IRootFolder::class)->getUserFolder('anna')->get('Round Table/Mend php')->delete();
