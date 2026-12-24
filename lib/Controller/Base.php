<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Controller;

use OCA\RoundTable\Exception\Refused;
use OCA\RoundTable\Service\ChatService;
use OCA\RoundTable\Service\Db;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http\JSONResponse;

abstract class Base extends Controller {
	protected function answer(callable $fn): JSONResponse {
		try {
			Db::$moved = [];
			return new JSONResponse($fn() ?? ['ok' => true]);
		} catch (Refused $e) {
			$r = new JSONResponse(['error' => $e->getMessage()], $e->getCode());
			if (in_array($e->getMessage(), ['bad_password', 'not_found'], true)) {
				$r->throttle(['action' => 'roundtable']);
			}
			return $r;
		} finally {
			// Whoever is in the room hears about it now and not with their next question.
			if (Db::$moved) {
				\OCP\Server::get(ChatService::class)->ripple(array_keys(Db::$moved), $this->request->getHeader('X-RoundTable-Sid'));
			}
		}
	}
}
