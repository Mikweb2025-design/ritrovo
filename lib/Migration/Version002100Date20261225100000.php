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

/** The raven: it stays at the table for somebody who is not there. */
class Version002100Date20261225100000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();
		if ($schema->hasTable('rtv_ravens')) {
			return null;
		}
		$t = $schema->createTable('rtv_ravens');
		$t->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
		// home_at: the person came themselves; what the raven has to tell stays readable until the call ends.
		foreach (['room_id', 'flags', 'sent_at', 'rang_at', 'home_at', 'turn'] as $c) {
			$t->addColumn($c, Types::BIGINT, ['notnull' => true, 'default' => 0]);
		}
		$t->addColumn('uid', Types::STRING, ['notnull' => true, 'length' => 64]);
		$t->addColumn('words', Types::STRING, ['notnull' => false, 'length' => 240, 'default' => '']);
		$t->addColumn('news', Types::TEXT, ['notnull' => false]);
		$t->setPrimaryKey(['id'], 'rtv_ravens_pk');
		$t->addUniqueIndex(['room_id', 'uid'], 'rtv_rav_u');
		return $schema;
	}
}
