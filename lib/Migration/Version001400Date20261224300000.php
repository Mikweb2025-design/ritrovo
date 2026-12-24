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

/** The black knight, and what became of a task. */
class Version001400Date20261224300000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();
		$c = $schema->getTable('rtv_calls');
		foreach (['knight', 'quests'] as $name) {
			if (!$c->hasColumn($name)) {
				$c->addColumn($name, Types::BIGINT, ['notnull' => true, 'default' => 0]);
			}
		}
		$m = $schema->getTable('rtv_moments');
		if (!$m->hasColumn('fate')) {
			$m->addColumn('fate', Types::STRING, ['notnull' => false, 'length' => 8, 'default' => '']);
			$m->addColumn('fate_by', Types::STRING, ['notnull' => false, 'length' => 128, 'default' => '']);
			$m->addColumn('fate_at', Types::BIGINT, ['notnull' => true, 'default' => 0]);
		}
		if (!$schema->hasTable('rtv_knights')) {
			$t = $schema->createTable('rtv_knights');
			$t->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
			foreach (['room_id', 'call_id', 'moment_id', 'created_at', 'ended_at', 'turn'] as $name) {
				$t->addColumn($name, Types::BIGINT, ['notnull' => true, 'default' => 0]);
			}
			$t->addColumn('state', Types::STRING, ['notnull' => true, 'length' => 8, 'default' => 'summon']);
			$t->addColumn('body', Types::TEXT, ['notnull' => false]);
			$t->addColumn('blows', Types::TEXT, ['notnull' => false]);
			$t->addColumn('actor', Types::STRING, ['notnull' => false, 'length' => 80, 'default' => '']);
			$t->addColumn('actor_name', Types::STRING, ['notnull' => false, 'length' => 128, 'default' => '']);
			$t->setPrimaryKey(['id'], 'rtv_knights_pk');
			$t->addIndex(['room_id', 'call_id'], 'rtv_kni_r');
		}
		return $schema;
	}
}
