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

/** Recordings that reach the server while they are made, and rooms in which every meeting is recorded. */
class Version001900Date20261224340000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();
		foreach (['rtv_rooms' => 'tape', 'rtv_calls' => 'tape_off'] as $table => $col) {
			if (!$schema->getTable($table)->hasColumn($col)) {
				$schema->getTable($table)->addColumn($col, Types::BIGINT, ['notnull' => true, 'default' => 0]);
			}
		}
		if (!$schema->hasTable('rtv_tapes')) {
			$t = $schema->createTable('rtv_tapes');
			$t->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
			foreach (['room_id', 'call_id', 'auto', 'parts', 'bytes', 'tries', 'started_at', 'seen_at', 'file_id'] as $c) {
				$t->addColumn($c, Types::BIGINT, ['notnull' => true, 'default' => 0]);
			}
			foreach (['uid' => 64, 'sid' => 32, 'key_hash' => 64, 'kind' => 8, 'state' => 8] as $c => $len) {
				$t->addColumn($c, Types::STRING, ['notnull' => true, 'length' => $len]);
			}
			$t->setPrimaryKey(['id'], 'rtv_tapes_pk');
			$t->addIndex(['room_id', 'state'], 'rtv_tap_r');
			$t->addIndex(['call_id'], 'rtv_tap_c');
			$t->addIndex(['sid'], 'rtv_tap_s');
		}
		return $schema;
	}
}
