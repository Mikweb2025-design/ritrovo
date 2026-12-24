<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Service;

use OCA\RoundTable\AppInfo\Application;
use OCP\Notification\IManager;

/** Sends and withdraws Nextcloud notifications. The text is built in Notification\Notifier. */
class Notifier {
	public function __construct(
		private IManager $manager,
	) {
	}

	/** @param string[] $uids */
	public function send(array $uids, string $subject, array $room, array $params = [], string $object = 'room', string $objectId = ''): void {
		$defer = $this->manager->defer();
		foreach (array_unique($uids) as $uid) {
			$n = $this->manager->createNotification();
			$n->setApp(Application::APP_ID)->setUser($uid)->setDateTime(new \DateTime())
				->setObject($object, $objectId !== '' ? $objectId : $room['token'])
				->setSubject($subject, ['token' => $room['token'], 'room' => $room['name']] + $params);
			if (method_exists($n, 'setPriorityNotification') && in_array($subject, ['call', 'topic', 'horn'], true)) {
				try {
					$n->setPriorityNotification(true);
				} catch (\Throwable) {
					// only selected apps may set it on some servers; a normal notification is fine
				}
			}
			$this->manager->notify($n);
		}
		if ($defer) {
			$this->manager->flush();
		}
	}

	public function withdraw(array $room, string $object = 'room', string $objectId = '', ?string $uid = null): void {
		$n = $this->manager->createNotification();
		$n->setApp(Application::APP_ID)->setObject($object, $objectId !== '' ? $objectId : $room['token']);
		if ($uid !== null) {
			$n->setUser($uid);
		}
		$this->manager->markProcessed($n);
	}
}
