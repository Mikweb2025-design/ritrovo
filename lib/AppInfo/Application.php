<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\AppInfo;

use OCA\RoundTable\Dashboard\Widget;
use OCA\RoundTable\Listener\BootListener;
use OCA\RoundTable\Listener\CalendarListener;
use OCA\RoundTable\Listener\SignOutListener;
use OCA\RoundTable\Listener\TaskListener;
use OCA\RoundTable\Listener\UserDeletedListener;
use OCA\RoundTable\Middleware\AnswerMiddleware;
use OCA\RoundTable\Notification\Notifier;
use OCA\RoundTable\Reference\RoomReferenceProvider;
use OCA\RoundTable\Search\Provider;
use OCP\AppFramework\App;
use OCP\AppFramework\Bootstrap\IBootContext;
use OCP\AppFramework\Bootstrap\IBootstrap;
use OCP\AppFramework\Bootstrap\IRegistrationContext;
use OCP\AppFramework\Http\Events\BeforeTemplateRenderedEvent;
use OCP\Calendar\Events\CalendarObjectCreatedEvent;
use OCP\Calendar\Events\CalendarObjectDeletedEvent;
use OCP\Calendar\Events\CalendarObjectMovedEvent;
use OCP\Calendar\Events\CalendarObjectMovedToTrashEvent;
use OCP\Calendar\Events\CalendarObjectRestoredEvent;
use OCP\Calendar\Events\CalendarObjectUpdatedEvent;
use OCP\TaskProcessing\Events\TaskFailedEvent;
use OCP\TaskProcessing\Events\TaskSuccessfulEvent;
use OCP\User\Events\BeforeUserLoggedOutEvent;
use OCP\User\Events\PasswordUpdatedEvent;
use OCP\User\Events\UserDeletedEvent;

class Application extends App implements IBootstrap {
	public const APP_ID = 'roundtable';

	public function __construct() {
		parent::__construct(self::APP_ID);
	}

	public function register(IRegistrationContext $context): void {
		$context->registerMiddleware(AnswerMiddleware::class, true);
		$context->registerNotifierService(Notifier::class);
		$context->registerDashboardWidget(Widget::class);
		$context->registerSearchProvider(Provider::class);
		$context->registerReferenceProvider(RoomReferenceProvider::class);
		$context->registerEventListener(BeforeTemplateRenderedEvent::class, BootListener::class);
		foreach ([CalendarObjectCreatedEvent::class, CalendarObjectUpdatedEvent::class, CalendarObjectRestoredEvent::class, CalendarObjectMovedEvent::class,
			CalendarObjectMovedToTrashEvent::class, CalendarObjectDeletedEvent::class] as $e) {
			$context->registerEventListener($e, CalendarListener::class);
		}
		$context->registerEventListener(UserDeletedEvent::class, UserDeletedListener::class);
		$context->registerEventListener(BeforeUserLoggedOutEvent::class, SignOutListener::class);
		$context->registerEventListener(PasswordUpdatedEvent::class, SignOutListener::class);
		$context->registerEventListener(TaskSuccessfulEvent::class, TaskListener::class);
		$context->registerEventListener(TaskFailedEvent::class, TaskListener::class);
	}

	public function boot(IBootContext $context): void {
	}
}
