<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Middleware;

use OCA\DAV\Controller\InvitationResponseController;
use OCA\RoundTable\Service\CalendarService;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http\Response;
use OCP\AppFramework\Http\TemplateResponse;
use OCP\AppFramework\Middleware;
use OCP\IRequest;
use OCP\Server;
use Psr\Log\LoggerInterface;

/**
 * "Accept" in an invitation mail leads to a page of Nextcloud, which gives up when two accounts share the
 * organiser's address. Round Table knows whose meeting it is and then writes the answer down itself.
 */
class AnswerMiddleware extends Middleware {
	public function __construct(
		private IRequest $request,
	) {
	}

	public function afterController(Controller $controller, string $methodName, Response $response): Response {
		// The organiser is only named when the link was valid and just the delivery failed.
		if (!$controller instanceof InvitationResponseController || !$response instanceof TemplateResponse
			|| $response->getTemplateName() !== 'schedule-response-error' || !isset($response->getParams()['organizer'])) {
			return $response;
		}
		$answer = match ($methodName) {
			'accept' => 'ACCEPTED',
			'decline' => 'DECLINED',
			default => (string)$this->request->getParam('partStat', ''),
		};
		try {
			if (in_array($answer, ['ACCEPTED', 'DECLINED', 'TENTATIVE'], true)
				&& Server::get(CalendarService::class)->answer((string)$this->request->getParam('token', ''), $answer)) {
				return new TemplateResponse('dav', 'schedule-response-success', [], 'guest');
			}
		} catch (\Throwable $ex) {
			Server::get(LoggerInterface::class)->warning('Round Table could not write down the answer to an invitation', ['app' => 'roundtable', 'exception' => $ex]);
		}
		return $response;
	}
}
