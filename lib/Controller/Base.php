<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Controller;

use OCA\RoundTable\Exception\Refused;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http\JSONResponse;

abstract class Base extends Controller {
	protected function answer(callable $fn): JSONResponse {
		try {
			return new JSONResponse($fn() ?? ['ok' => true]);
		} catch (Refused $e) {
			$r = new JSONResponse(['error' => $e->getMessage()], $e->getCode());
			if (in_array($e->getMessage(), ['bad_password', 'not_found'], true)) {
				$r->throttle(['action' => 'roundtable']);
			}
			return $r;
		}
	}
}
