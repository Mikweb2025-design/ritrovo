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

/** When the writing of the notes began, and a shorter way to pinned messages. */
class Version002801Date20261227200000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();
		$calls = $schema->getTable('rtv_calls');
		if (!$calls->hasColumn('summary_at')) {
			$calls->addColumn('summary_at', Types::BIGINT, ['notnull' => true, 'default' => 0]);
		}
		$m = $schema->getTable('rtv_messages');
		if (!$m->hasIndex('rtv_msg_p')) {
			$m->addIndex(['room_id', 'pinned'], 'rtv_msg_p');
		}
		return $schema;
	}
}
