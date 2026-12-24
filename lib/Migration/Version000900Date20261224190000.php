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

/** Lanterns (a round that ends a meeting) and the horn (calling somebody in, with a reason). */
class Version000900Date20261224190000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();
		$r = $schema->getTable('rtv_rounds');
		if (!$r->hasColumn('sky')) {
			$r->addColumn('sky', Types::BIGINT, ['notnull' => true, 'default' => 0]);
		}
		if (!$schema->hasTable('rtv_horns')) {
			$t = $schema->createTable('rtv_horns');
			$t->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
			foreach (['room_id', 'call_id', 'at', 'reply_at'] as $name) {
				$t->addColumn($name, Types::BIGINT, ['notnull' => true, 'default' => 0]);
			}
			$t->addColumn('reply', Types::BIGINT, ['notnull' => true, 'default' => -1]);
			$t->addColumn('uid', Types::STRING, ['notnull' => true, 'length' => 64]);
			$t->addColumn('actor', Types::STRING, ['notnull' => true, 'length' => 80]);
			$t->addColumn('why', Types::STRING, ['notnull' => false, 'length' => 200, 'default' => '']);
			$t->setPrimaryKey(['id'], 'rtv_horns_pk');
			$t->addUniqueIndex(['call_id', 'uid'], 'rtv_hrn_u');
			$t->addIndex(['room_id'], 'rtv_hrn_r');
		}
		return $schema;
	}
}
