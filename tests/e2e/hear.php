<?php
// Something is said at the table, without a microphone: php hear.php <token> <speaker id> <speaker name> <text>
require '/var/www/html/lib/base.php';
\OCP\Server::get(\OCP\App\IAppManager::class)->loadApps();
$r = \OCP\Server::get(\OCA\RoundTable\Service\Db::class)->one('rtv_rooms', ['token' => $argv[1]]);
\OCP\Server::get(\OCA\RoundTable\Service\RavenService::class)->hear(['room_id' => $r['id'], 'call_id' => \OCP\Server::get(\OCA\RoundTable\Service\Db::class)->one('rtv_calls', ['room_id' => $r['id'], 'ended_at' => 0])['id'] ?? 0, 'actor' => $argv[2], 'actor_name' => $argv[3], 'at' => time() - (int)($argv[5] ?? 0), 'seconds' => 3], $argv[4]);
