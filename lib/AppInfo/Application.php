<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Ritrovo\AppInfo;

use OCA\Ritrovo\Dashboard\Widget;
use OCA\Ritrovo\Listener\BootListener;
use OCA\Ritrovo\Listener\TaskListener;
use OCA\Ritrovo\Listener\UserDeletedListener;
use OCA\Ritrovo\Notification\Notifier;
use OCA\Ritrovo\Reference\RoomReferenceProvider;
use OCA\Ritrovo\Search\Provider;
use OCP\AppFramework\App;
use OCP\AppFramework\Bootstrap\IBootContext;
use OCP\AppFramework\Bootstrap\IBootstrap;
use OCP\AppFramework\Bootstrap\IRegistrationContext;
use OCP\AppFramework\Http\Events\BeforeTemplateRenderedEvent;
use OCP\TaskProcessing\Events\TaskFailedEvent;
use OCP\TaskProcessing\Events\TaskSuccessfulEvent;
use OCP\User\Events\UserDeletedEvent;

class Application extends App implements IBootstrap {
	public const APP_ID = 'ritrovo';

	public function __construct() {
		parent::__construct(self::APP_ID);
	}

	public function register(IRegistrationContext $context): void {
		$context->registerNotifierService(Notifier::class);
		$context->registerDashboardWidget(Widget::class);
		$context->registerSearchProvider(Provider::class);
		$context->registerReferenceProvider(RoomReferenceProvider::class);
		$context->registerEventListener(BeforeTemplateRenderedEvent::class, BootListener::class);
		$context->registerEventListener(UserDeletedEvent::class, UserDeletedListener::class);
		$context->registerEventListener(TaskSuccessfulEvent::class, TaskListener::class);
		$context->registerEventListener(TaskFailedEvent::class, TaskListener::class);
	}

	public function boot(IBootContext $context): void {
	}
}
