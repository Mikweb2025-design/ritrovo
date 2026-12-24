<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\ContactsMenu;

use OCA\RoundTable\AppInfo\Application;
use OCP\Contacts\ContactsMenu\IActionFactory;
use OCP\Contacts\ContactsMenu\IEntry;
use OCP\Contacts\ContactsMenu\IProvider;
use OCP\IL10N;
use OCP\IURLGenerator;

/** "Meet now" in the contacts menu and on every avatar of Nextcloud. */
class Provider implements IProvider {
	public function __construct(
		private IActionFactory $actions,
		private IURLGenerator $urls,
		private IL10N $l,
	) {
	}

	public function process(IEntry $entry): void {
		$uid = $entry->getProperty('UID');
		if (!$uid || $entry->getProperty('isLocalSystemBook') !== true) {
			return;
		}
		$entry->addAction($this->actions->newLinkAction(
			$this->urls->getAbsoluteURL($this->urls->imagePath(Application::APP_ID, 'table-dark.svg')), $this->l->t('Meet in Round Table'),
			$this->urls->linkToRouteAbsolute('roundtable.page.index') . '#with=' . rawurlencode((string)$uid), Application::APP_ID));
	}
}
