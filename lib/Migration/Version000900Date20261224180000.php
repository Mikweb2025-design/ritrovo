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

/** The grail (what a call is for) and the seal (everybody stands by a decision). */
class Version000900Date20261224180000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();
		$c = $schema->getTable('rtv_calls');
		foreach (['grail' => 250, 'grail_by' => 128, 'grail_left' => 300] as $name => $length) {
			if (!$c->hasColumn($name)) {
				$c->addColumn($name, Types::STRING, ['notnull' => false, 'length' => $length, 'default' => '']);
			}
		}
		foreach (['grail_fill', 'grail_line', 'grail_at', 'grail_won', 'sealing'] as $name) {
			if (!$c->hasColumn($name)) {
				$c->addColumn($name, Types::BIGINT, ['notnull' => true, 'default' => 0]);
			}
		}
		$m = $schema->getTable('rtv_moments');
		if (!$m->hasColumn('sealed')) {
			$m->addColumn('sealed', Types::BIGINT, ['notnull' => true, 'default' => 0]);
		}
		if (!$schema->hasTable('rtv_hands')) {
			$t = $schema->createTable('rtv_hands');
			$t->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
			foreach (['room_id', 'call_id', 'moment_id', 'yes', 'at'] as $name) {
				$t->addColumn($name, Types::BIGINT, ['notnull' => true, 'default' => 0]);
			}
			$t->addColumn('actor', Types::STRING, ['notnull' => true, 'length' => 80]);
			$t->addColumn('actor_name', Types::STRING, ['notnull' => false, 'length' => 128, 'default' => '']);
			$t->addColumn('why', Types::STRING, ['notnull' => false, 'length' => 300, 'default' => '']);
			$t->setPrimaryKey(['id'], 'rtv_hands_pk');
			$t->addUniqueIndex(['call_id', 'moment_id', 'actor'], 'rtv_hnd_u');
			$t->addIndex(['room_id'], 'rtv_hnd_r');
		}
		return $schema;
	}
}
