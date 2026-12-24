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

/** Livestreams: who speaks, who watches, and the questions of the audience. */
class Version000600Date20261224010000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();
		foreach (['rtv_rooms' => 'cast_on', 'rtv_members' => 'speaks', 'rtv_sessions' => 'speaks'] as $table => $col) {
			$t = $schema->getTable($table);
			if (!$t->hasColumn($col)) {
				$t->addColumn($col, Types::BIGINT, ['notnull' => true, 'default' => 0]);
			}
		}
		if (!$schema->hasTable('rtv_asks')) {
			$t = $schema->createTable('rtv_asks');
			$t->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
			foreach (['room_id', 'call_id', 'anon', 'created_at', 'updated_at'] as $c) {
				$t->addColumn($c, Types::BIGINT, ['notnull' => true, 'default' => 0]);
			}
			$t->addColumn('actor', Types::STRING, ['notnull' => false, 'length' => 80, 'default' => '']);
			$t->addColumn('actor_name', Types::STRING, ['notnull' => false, 'length' => 128, 'default' => '']);
			$t->addColumn('state', Types::STRING, ['notnull' => false, 'length' => 12, 'default' => 'wait']);
			$t->addColumn('body', Types::TEXT, ['notnull' => false]);
			$t->setPrimaryKey(['id'], 'rtv_asks_pk');
			$t->addIndex(['room_id', 'call_id'], 'rtv_ask_r');
		}
		if (!$schema->hasTable('rtv_votes')) {
			$t = $schema->createTable('rtv_votes');
			$t->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
			$t->addColumn('room_id', Types::BIGINT, ['notnull' => true, 'default' => 0]);
			$t->addColumn('ask_id', Types::BIGINT, ['notnull' => true, 'default' => 0]);
			$t->addColumn('actor', Types::STRING, ['notnull' => true, 'length' => 80]);
			$t->setPrimaryKey(['id'], 'rtv_votes_pk');
			$t->addUniqueIndex(['ask_id', 'actor'], 'rtv_vot_a');
			$t->addIndex(['room_id'], 'rtv_vot_r');
		}
		return $schema;
	}
}
