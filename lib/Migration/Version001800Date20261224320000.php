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

/** A picture for a group or a meeting. */
class Version001800Date20261224320000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();
		$t = $schema->getTable('rtv_rooms');
		if (!$t->hasColumn('picture')) {
			$t->addColumn('picture', Types::STRING, ['notnull' => false, 'length' => 32, 'default' => '']);
		}
		return $schema;
	}
}
