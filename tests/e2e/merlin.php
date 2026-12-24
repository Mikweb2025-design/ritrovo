<?php
// Helper of merlin.mjs, run inside the test container: php merlin.php ai|noai | old <token> <days> <decision> <said> | say <token> <who> <text>
require '/var/www/html/lib/base.php';
use OCA\RoundTable\Service\Ai;
use OCA\RoundTable\Service\Db;
$db = \OCP\Server::get(Db::class);
[, $do] = $argv;
if ($do === 'ai' || $do === 'noai') {
	\OCP\Server::get(Ai::class)->save([['id' => 'sample', 'name' => 'Sample', 'kind' => 'openai', 'url' => 'http://host.docker.internal:8496/v1', 'key' => 'test-key', 'speech' => 'ears', 'text' => 'pen']], 'sample', $do === 'ai' ? 'sample' : '');
	exit;
}
$room = $db->one('rtv_rooms', ['token' => $argv[2]]);
$line = fn (array $call, int $at, string $who, string $body) => $db->insert('rtv_lines', ['room_id' => $room['id'], 'call_id' => $call['id'], 'point_id' => 0, 'actor' => strtolower($who), 'actor_name' => $who, 'at' => $at, 'seconds' => 4, 'body' => $body, 'state' => 'ok', 'uid' => 'anna', 'file_id' => 0, 'lang' => 'en']);
if ($do === 'old') {
	$at = time() - (int)$argv[3] * 86400;
	$id = $db->insert('rtv_calls', ['room_id' => $room['id'], 'started_at' => $at, 'ended_at' => $at + 1800, 'people' => json_encode(['Anna', 'Marco', 'Sofia']), 'transcript' => 2, 'summary_state' => 2, 'transcript_file' => 1]);
	$line(['id' => $id], $at + 60, 'Marco', 'Good morning everybody, shall we begin?');
	$line(['id' => $id], $at + 600, 'Sofia', $argv[5]);
	$db->insert('rtv_moments', ['room_id' => $room['id'], 'call_id' => $id, 'point_id' => 0, 'kind' => 'decision', 'body' => $argv[4], 'assignee' => '', 'due' => '', 'actor' => 'anna', 'actor_name' => 'Anna', 'created_at' => $at + 700, 'task_uri' => '']);
} else {
	$line($db->one('rtv_calls', ['room_id' => $room['id'], 'ended_at' => 0]), time(), $argv[3], $argv[4]);
}
$db->bump($room['id']);
