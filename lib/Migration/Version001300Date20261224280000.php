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

/** The realm (a map of what a call is about) and the joust (two proposals, two rounds, one table). */
class Version001300Date20261224280000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();
		$c = $schema->getTable('rtv_calls');
		if (!$c->hasColumn('realm')) {
			$c->addColumn('realm', Types::TEXT, ['notnull' => false]);
		}
		foreach (['realm_line', 'realm_at', 'jousting'] as $name) {
			if (!$c->hasColumn($name)) {
				$c->addColumn($name, Types::BIGINT, ['notnull' => true, 'default' => 0]);
			}
		}
		if (!$schema->hasTable('rtv_jousts')) {
			$t = $schema->createTable('rtv_jousts');
			$t->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
			foreach (['room_id', 'call_id', 'created_at', 'ended_at', 'crowd', 'short_at', 'turn'] as $name) {
				$t->addColumn($name, Types::BIGINT, ['notnull' => true, 'default' => 0]);
			}
			$t->addColumn('state', Types::STRING, ['notnull' => true, 'length' => 8, 'default' => 'first']);
			foreach (['side_a' => 200, 'side_b' => 200, 'actor' => 80, 'actor_name' => 128] as $name => $length) {
				$t->addColumn($name, Types::STRING, ['notnull' => false, 'length' => $length, 'default' => '']);
			}
			$t->setPrimaryKey(['id'], 'rtv_jousts_pk');
			$t->addIndex(['room_id', 'call_id'], 'rtv_jst_r');
		}
		if (!$schema->hasTable('rtv_lances')) {
			$t = $schema->createTable('rtv_lances');
			$t->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
			foreach (['room_id', 'joust_id', 'before_side', 'after_side', 'away', 'at'] as $name) {
				$t->addColumn($name, Types::BIGINT, ['notnull' => true, 'default' => 0]);
			}
			$t->addColumn('actor', Types::STRING, ['notnull' => true, 'length' => 80]);
			$t->addColumn('why', Types::STRING, ['notnull' => false, 'length' => 300, 'default' => '']);
			$t->setPrimaryKey(['id'], 'rtv_lances_pk');
			$t->addUniqueIndex(['joust_id', 'actor'], 'rtv_lnc_u');
			$t->addIndex(['room_id'], 'rtv_lnc_r');
		}
		return $schema;
	}
}
