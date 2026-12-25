<?php require '/var/www/html/lib/base.php';
// Leaving a room, jousts without a leader, films, the list of chats. docker exec -u www-data nc-roundtable php /tmp/tidy.php
$g = fn ($c) => \OCP\Server::get('OCA\\RoundTable\\' . $c); $db = $g('Service\Db'); $say = fn ($n, $x, $m = '') => print(($x ? 'ok    ' : 'FAIL  ') . $n . ($x ? '' : ' ' . json_encode($m)) . "\n");
$who = fn ($id, $role = 'member') => new \OCA\RoundTable\Service\Actor($id, ucfirst($id), $id, $role); $t = time(); $rooms = $g('Service\RoomService');
$id = $db->insert('rtv_rooms', ['token' => 'tidyphp' . random_int(1000, 9999), 'name' => 'Tidy php', 'kind' => 'space', 'owner' => 'anna', 'state' => 'open', 'created_at' => $t, 'active_at' => $t]); $room = $db->one('rtv_rooms', ['id' => $id]);
foreach (['anna' => 'owner', 'marco' => 'member', 'sofia' => 'member'] as $u => $r) $db->insert('rtv_members', ['room_id' => $id, 'uid' => $u, 'role' => $r, 'added_at' => $t]);
$m = fn ($more) => $db->insert('rtv_moments', $more + ['room_id' => $id, 'kind' => 'task', 'body' => 'x', 'actor' => 'anna', 'actor_name' => 'Anna', 'created_at' => $t, 'assignee' => 'marco', 'fate' => '']);
$open = $m([]); $done = $m(['fate' => 'done']); $other = $m(['assignee' => 'sofia']);
$pt = $db->insert('rtv_points', ['room_id' => $id, 'title' => 'T', 'minutes' => 5, 'state' => 'open', 'ord' => 1]);
$chair = fn ($more) => $db->insert('rtv_chairs', $more + ['room_id' => $id, 'point_id' => $pt, 'uid' => 'marco', 'file_id' => 1, 'created_at' => $t]);
$new = $chair([]); $ans = $chair(['uid' => 'sofia', 'answer_to' => $new]); $old = $chair(['played_at' => $t]); $hers = $chair(['uid' => 'sofia']);
$rooms->forget($room, 'marco'); $as = fn ($i) => $db->one('rtv_moments', ['id' => $i])['assignee'];
$say('an open promise is free again', $as($open) === ''); $say('what was done keeps its name', $as($done) === 'marco'); $say('others keep theirs', $as($other) === 'sofia');
$left = array_column($db->all('rtv_chairs', ['room_id' => $id]), 'id'); sort($left); $say('videos not shown yet go, others stay', $left === [$old, $hers], $left);
// A joust whose caller has gone.
$call = $db->insert('rtv_calls', ['room_id' => $id, 'started_at' => $t, 'ended_at' => 0, 'starter' => 'marco', 'starter_name' => 'Marco', 'people' => '[]']);
$sit = fn ($u) => $db->insert('rtv_sessions', ['room_id' => $id, 'sid' => 'tidy' . $u . random_int(1, 99999), 'actor' => $u, 'actor_name' => $u, 'joined_at' => $t, 'seen_at' => $t, 'in_call' => 1, 'admitted' => 1, 'live' => '{}']);
$sit('sofia'); $gone = $sit('marco'); $j = $db->insert('rtv_jousts', ['room_id' => $id, 'call_id' => $call, 'state' => 'first', 'side_a' => 'A', 'side_b' => 'B', 'actor' => 'marco', 'actor_name' => 'Marco', 'created_at' => $t]);
$db->update('rtv_calls', ['jousting' => $j], ['id' => $call]); $c = fn () => $db->one('rtv_calls', ['id' => $call]); $js = $g('Service\JoustService');
$say('while the caller is there nobody else leads', $js->view($room, $c(), $who('sofia'))['mayGo'] === false); $no = false; try { $js->drop($room, $c(), $who('sofia'), $j); } catch (\Throwable) { $no = true; } $say('and nobody else calls it off', $no);
$db->delete('rtv_sessions', ['id' => $gone]); $say('when the caller has gone, somebody at the table does', $js->view($room, $c(), $who('sofia'))['mayGo'] === true); $js->drop($room, $c(), $who('sofia'), $j); $say('and may call it off', $c()['jousting'] === 0);
// Deciding anew twice.
$d = $m(['kind' => 'decision', 'body' => 'We meet on Monday', 'assignee' => '']); $mem = $g('Service\MemoryService'); $meet = $g('Service\MeetingService');
$mem->renew($room, $who('anna', 'owner'), $meet, $d, 'We meet on Tuesday'); $key = ''; try { $mem->renew($room, $who('sofia'), $meet, $d, 'We meet on Friday'); } catch (\Throwable $e) { $key = $e->getMessage(); }
$say('the second new decision is told that it is too late', $key !== '' && $db->count('rtv_moments', ['room_id' => $id, 'kind' => 'decision', 'replaced_by' => 0]) === 1, $key);
// The newest message of a room.
$w = fn ($more) => $db->insert('rtv_messages', $more + ['room_id' => $id, 'actor' => 'anna', 'actor_name' => 'Anna', 'kind' => 'text', 'body' => 'x', 'created_at' => $t]);
$w([]); $top = $w([]); $w(['deleted' => 1]); $w(['kind' => 'system']); $w(['expires_at' => $t - 5]); $say('the newest message that counts', ($db->latest([$id, 999999])[$id]['id'] ?? 0) === $top); $say('a room without any is left out', $db->latest([999999]) === []);
$e = $db->people($id); $db->insert('rtv_members', ['room_id' => $id, 'uid' => 'jonas', 'role' => 'member', 'added_at' => $t]); $say('somebody new is there at once', count($db->people($id)) === count($e) + 1);
$rooms->delete($room);
// What recognition makes of noises.
$sp = $g('Service\SpeechService'); $f = fn ($m, ...$a) => (new ReflectionMethod($sp, $m))->invoke($sp, ...$a);
foreach (['*звук випуску*', '[Musik]', '♪ ♪', '(door closes)', ' *music* *music*'] as $x) $say('a noise is not a word: ' . $x, $f('sane', $x) === '', $f('sane', $x));
$say('words beside a noise stay', $f('sane', '*Husten* Wir treffen uns (wie immer) am Montag.') === 'Wir treffen uns (wie immer) am Montag.', $f('sane', '*Husten* Wir treffen uns (wie immer) am Montag.'));
(new ReflectionProperty($sp, 'hint'))->setValue($sp, 'admin. Spontaner Anruf, 22:22.'); $say('the name of the room read aloud, with another number', $f('unprompted', 'Spontaner Anruf, 22:23.') === ''); $say('a real sentence is kept', $f('unprompted', 'Der spontane Anruf, um den es geht.') !== '');
