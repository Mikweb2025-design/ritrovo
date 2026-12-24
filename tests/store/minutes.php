<?php
// Puts a finished call with its minutes into a room of the throwaway test server: php minutes.php <token>
require '/var/www/html/lib/base.php';
$db = \OCP\Server::get(\OCA\RoundTable\Service\Db::class);
\OCP\Server::get(\OCA\RoundTable\Service\Ai::class)->save([['id' => 'sample', 'name' => 'Sample', 'kind' => 'openai', 'url' => 'http://host.docker.internal:8496/v1', 'key' => 'test-key', 'speech' => '', 'text' => 'sample']], '', 'sample');
$room = $db->one('rtv_rooms', ['token' => $argv[1]]);
$t = time() - 60;
$topics = [
	['title' => 'Budget for the stage', 'points' => ['Anna reported that last year’s 2,400 euros were not enough, mainly because of the catering.', 'Marco proposed 3,000 euros. Sofia objected that the board would accept 2,800 at most, since the sound system was already bought in March.', 'Everybody could live with 2,800 euros.'], 'result' => 'The budget is 2,800 euros.'],
	['title' => 'Place', 'points' => ['The city park is closed until August because of building works, so Sofia suggested the harbour.', 'Anna liked the idea but asked what happens if it rains. Marco thinks a tent is needed; nobody knew the price.'], 'result' => 'The harbour, if the date is free.'],
];
$call = $db->insert('rtv_calls', ['room_id' => $room['id'], 'starter' => 'anna', 'starter_name' => 'Anna', 'started_at' => $t - 1560, 'ended_at' => $t, 'people' => json_encode(['Anna', 'Marco', 'Sofia']), 'transcript' => 1, 'transcript_file' => -1, 'minutes_file' => 0,
	'summary' => json_encode(['v' => 1, 'topics' => $topics, 'next' => 'The next meeting is on 7 January at ten.']), 'summary_state' => 2]);
$who = ['anna' => 'Anna', 'marco' => 'Marco', 'sofia' => 'Sofia'];
for ($i = 0, $x = $t - 1540; $x < $t - 60; $i++) {
	$u = ['anna', 'marco', 'anna', 'sofia', 'marco', 'sofia', 'anna'][$i % 7]; $long = [42, 65, 18, 80, 30, 55, 24, 90, 12, 47][$i % 10];
	$db->insert('rtv_lines', ['room_id' => $room['id'], 'call_id' => $call, 'point_id' => 0, 'actor' => $u, 'actor_name' => $who[$u], 'at' => $x, 'seconds' => $long, 'body' => 'Good morning everybody.', 'state' => 'ok', 'uid' => $u, 'file_id' => 0, 'lang' => 'en']);
	$x += $long + 6;
}
$n = 0;
foreach ([['decision', 'The budget is 2,800 euros', '', ''], ['task', 'Get three offers from caterers', 'marco', '2027-01-01'], ['task', 'Ask the harbour office about 19 June', 'sofia', '2027-01-04'], ['task', 'Write the invitation', '', ''], ['question', 'What does a tent cost?', '', '']] as [$k, $b, $w, $d]) {
	$db->insert('rtv_moments', ['room_id' => $room['id'], 'call_id' => $call, 'point_id' => 0, 'kind' => $k, 'body' => $b, 'assignee' => $w, 'due' => $d, 'actor' => 'bot:minutes', 'actor_name' => 'AI', 'created_at' => $t - 1400 + 270 * $n++, 'task_uri' => '']);
}
$db->bump($room['id']);
