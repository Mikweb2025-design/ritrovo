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

/** Conversations go into folders, and a message knows what it said before. */
class Version003000Date20261226120000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();
		$b = $schema->getTable('rtv_members');
		if (!$b->hasColumn('folder')) {
			$b->addColumn('folder', Types::STRING, ['notnull' => false, 'length' => 64, 'default' => '']);
		}
		$m = $schema->getTable('rtv_messages');
		if (!$m->hasColumn('was')) {
			$m->addColumn('was', Types::TEXT, ['notnull' => false]);
		}
		return $schema;
	}
}
