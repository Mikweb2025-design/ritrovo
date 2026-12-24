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

/** The language something was said in, and the groups of a call. */
class Version000200Date20261223180000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();
		$t = $schema->getTable('rtv_lines');
		if (!$t->hasColumn('lang')) {
			$t->addColumn('lang', Types::STRING, ['notnull' => false, 'length' => 8, 'default' => '']);
		}
		$t = $schema->getTable('rtv_sessions');
		if (!$t->hasColumn('grp')) {
			$t->addColumn('grp', Types::BIGINT, ['notnull' => true, 'default' => 0]);
		}
		$t = $schema->getTable('rtv_calls');
		if (!$t->hasColumn('grps')) {
			$t->addColumn('grps', Types::TEXT, ['notnull' => false]);
		}
		return $schema;
	}
}
