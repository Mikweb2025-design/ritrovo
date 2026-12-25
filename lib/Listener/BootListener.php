<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Listener;

use OCA\RoundTable\AppInfo\Application;
use OCP\AppFramework\Http\Events\BeforeTemplateRenderedEvent;
use OCP\EventDispatcher\Event;
use OCP\EventDispatcher\IEventListener;
use OCP\Util;

/**
 * Loads the tiny ring script on every page, so a call reaches people wherever they are in Nextcloud.
 * Their texts are inside: a name with "l10n" keeps Nextcloud from adding all the texts of the app to every page.
 */
class BootListener implements IEventListener {
	public function handle(Event $event): void {
		if ($event instanceof BeforeTemplateRenderedEvent && $event->isLoggedIn() && $event->getResponse()->getRenderAs() === 'user') {
			Util::addScript(Application::APP_ID, 'roundtable-l10n-boot');
			Util::addStyle(Application::APP_ID, 'ring');
			if ($event->getResponse()->getApp() === 'calendar') {
				Util::addScript(Application::APP_ID, 'roundtable-l10n-calendar');
				Util::addStyle(Application::APP_ID, 'calendar');
			}
		}
	}
}
