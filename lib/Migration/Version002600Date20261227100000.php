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

/** The well: what everybody secretly expects of a decision, until the day it shows. */
class Version002600Date20261227100000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();
		if ($schema->hasTable('rtv_coins')) {
			return null;
		}
		$t = $schema->createTable('rtv_coins');
		$t->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
		foreach (['room_id', 'message_id', 'pct', 'created_at'] as $c) {
			$t->addColumn($c, Types::BIGINT, ['notnull' => true, 'default' => 0]);
		}
		$t->addColumn('actor', Types::STRING, ['notnull' => true, 'length' => 128]);
		$t->addColumn('actor_name', Types::STRING, ['notnull' => false, 'length' => 128, 'default' => '']);
		$t->addColumn('why', Types::STRING, ['notnull' => false, 'length' => 600, 'default' => '']);
		$t->setPrimaryKey(['id'], 'rtv_coins_pk');
		$t->addUniqueIndex(['message_id', 'actor'], 'rtv_coi_u');
		$t->addIndex(['room_id'], 'rtv_coi_r');
		return $schema;
	}
}
