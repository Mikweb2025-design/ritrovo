<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Listener;

use OCA\RoundTable\AppInfo\Application;
use OCA\RoundTable\Service\SpeechService;
use OCP\EventDispatcher\Event;
use OCP\EventDispatcher\IEventListener;
use OCP\TaskProcessing\Events\AbstractTaskProcessingEvent;
use OCP\TaskProcessing\Events\TaskSuccessfulEvent;

/** @template-implements IEventListener<Event> */
class TaskListener implements IEventListener {
	public function __construct(
		private SpeechService $speech,
	) {
	}

	public function handle(Event $event): void {
		if ($event instanceof AbstractTaskProcessingEvent && $event->getTask()->getAppId() === Application::APP_ID) {
			$this->speech->done($event->getTask(), $event instanceof TaskSuccessfulEvent);
		}
	}
}
