<?php
// Plays the slow recognition: answers everything that waits for it. Run inside the test Nextcloud.
require '/var/www/html/lib/base.php';
$m = \OCP\Server::get(\OCP\TaskProcessing\IManager::class); $n = 0;
while (true) {
	try { $t = $m->getNextScheduledTask(['core:audio2text']); } catch (\OCP\TaskProcessing\Exception\NotFoundException) { break; }
	if (!$m->lockTask($t)) { continue; }
	$m->setTaskResult($t->getId(), null, ['output' => 'Heard again, thoroughly and with every single word in its place, number ' . ++$n . '.']);
}
echo $n, "\n";
