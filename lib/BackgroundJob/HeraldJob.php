<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\BackgroundJob;

use OCA\RoundTable\Service\HeraldService;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\BackgroundJob\QueuedJob;

/** Carries the scrolls of a large room. */
class HeraldJob extends QueuedJob {
	public function __construct(ITimeFactory $time, private HeraldService $herald) {
		parent::__construct($time);
	}

	protected function run($argument): void {
		foreach ($argument['ids'] as $id) {
			$this->herald->deliver((int)$id);
		}
	}
}
