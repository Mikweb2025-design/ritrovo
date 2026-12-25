<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Migration;

use Closure;
use OCP\DB\ISchemaWrapper;
use OCP\DB\Types;
use OCP\Migration\IOutput;
use OCP\Migration\SimpleMigrationStep;

/** Questions in the chat that want an answer, and reminders of a message. */
class Version002201Date20261225210000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();
		$m = $schema->getTable('rtv_messages');
		if (!$m->hasColumn('wants')) {
			// 1 while a question is open, so that the few of them are found quickly among many messages
			$m->addColumn('wants', Types::BIGINT, ['notnull' => true, 'default' => 0]);
			$m->addIndex(['wants'], 'rtv_msg_w');
		}
		$l = $schema->getTable('rtv_later');
		if (!$l->hasColumn('message_id')) {
			// the message it is about; 0 is a text that will be sent
			$l->addColumn('message_id', Types::BIGINT, ['notnull' => true, 'default' => 0]);
		}
		return $schema;
	}
}
