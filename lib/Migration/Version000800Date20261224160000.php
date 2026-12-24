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

/** A decision can take the place of an older one. */
class Version000800Date20261224160000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();
		$t = $schema->getTable('rtv_moments');
		if ($t->hasColumn('replaced_by')) {
			return null;
		}
		$t->addColumn('replaced_by', Types::BIGINT, ['notnull' => true, 'default' => 0]);
		return $schema;
	}
}
