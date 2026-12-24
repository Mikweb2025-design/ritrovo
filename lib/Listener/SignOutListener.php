<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Listener;

use OCA\RoundTable\Service\PushService;
use OCP\EventDispatcher\Event;
use OCP\EventDispatcher\IEventListener;
use OCP\IRequest;
use OCP\User\Events\BeforeUserLoggedOutEvent;
use OCP\User\Events\PasswordUpdatedEvent;

/** Whoever signs out gets no more messages on that device. A new password ends them everywhere until one signs in again. */
class SignOutListener implements IEventListener {
	public function __construct(
		private PushService $push,
		private IRequest $request,
	) {
	}

	public function handle(Event $event): void {
		$hash = (string)$this->request->getCookie(PushService::COOKIE);
		if ($event instanceof PasswordUpdatedEvent) {
			$this->push->forget($event->getUser()->getUID());
		} elseif ($event instanceof BeforeUserLoggedOutEvent && $event->getUser() !== null && $hash !== '') {
			$this->push->forget($event->getUser()->getUID(), $hash);
		}
	}
}
