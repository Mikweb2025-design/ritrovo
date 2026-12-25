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

/** The mirror: does everybody mean the same? */
class Version002200Date20261225200000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();
		$calls = $schema->getTable('rtv_calls');
		if (!$calls->hasColumn('mirror')) {
			$calls->addColumn('mirror', Types::BIGINT, ['notnull' => true, 'default' => 0]);
		}
		if (!$schema->hasTable('rtv_mirrors')) {
			$t = $schema->createTable('rtv_mirrors');
			$t->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
			foreach (['room_id', 'call_id', 'moment_id', 'ends_at', 'created_at', 'ended_at', 'turn'] as $c) {
				$t->addColumn($c, Types::BIGINT, ['notnull' => true, 'default' => 0]);
			}
			$t->addColumn('state', Types::STRING, ['notnull' => true, 'length' => 8, 'default' => 'write']);
			$t->addColumn('actor', Types::STRING, ['notnull' => true, 'length' => 64]);
			$t->addColumn('actor_name', Types::STRING, ['notnull' => false, 'length' => 120, 'default' => '']);
			$t->addColumn('body', Types::TEXT, ['notnull' => false]);
			$t->addColumn('cracks', Types::TEXT, ['notnull' => false]);
			$t->setPrimaryKey(['id'], 'rtv_mirrors_pk');
			$t->addIndex(['call_id'], 'rtv_mir_c');
			$t->addIndex(['room_id'], 'rtv_mir_r');
		}
		if (!$schema->hasTable('rtv_shards')) {
			$t = $schema->createTable('rtv_shards');
			$t->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
			foreach (['room_id', 'mirror_id', 'created_at'] as $c) {
				$t->addColumn($c, Types::BIGINT, ['notnull' => true, 'default' => 0]);
			}
			$t->addColumn('actor', Types::STRING, ['notnull' => true, 'length' => 64]);
			$t->addColumn('actor_name', Types::STRING, ['notnull' => false, 'length' => 120, 'default' => '']);
			$t->addColumn('body', Types::TEXT, ['notnull' => false]);
			$t->setPrimaryKey(['id'], 'rtv_shards_pk');
			$t->addUniqueIndex(['mirror_id', 'actor'], 'rtv_sha_u');
			$t->addIndex(['room_id'], 'rtv_sha_r');
		}
		return $schema;
	}
}
