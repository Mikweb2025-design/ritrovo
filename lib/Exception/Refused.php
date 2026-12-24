<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Exception;

/** A request that is refused on purpose. The code is the HTTP status, the message a stable machine key. */
class Refused extends \RuntimeException {
	public function __construct(string $key, int $status = 403) {
		parent::__construct($key, $status);
	}
}
