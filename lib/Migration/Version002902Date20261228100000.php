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

/** When a message was last changed, who has left a room for good, and shorter ways for the background job. */
class Version002902Date20261228100000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();
		$t = $schema->getTable('rtv_lines');
		if (!$t->hasIndex('rtv_lin_s')) {
			$t->addIndex(['state', 'at'], 'rtv_lin_s');
		}
		foreach (['rtv_guests' => ['actor'], 'rtv_tapes' => ['uid', 'state'], 'rtv_calls' => ['ended_at']] as $table => $cols) {
			$x = $schema->getTable($table);
			$name = 'rtv_' . substr($table, 4, 3) . '_v29';
			if (!$x->hasIndex($name)) {
				$x->addIndex($cols, $name);
			}
		}
		$m = $schema->getTable('rtv_messages');
		if (!$m->hasColumn('changed_ms')) {
			$m->addColumn('changed_ms', Types::BIGINT, ['notnull' => true, 'default' => 0]);
			$m->addIndex(['room_id', 'changed_ms'], 'rtv_msg_c');
		}
		$r = $schema->getTable('rtv_rooms');
		if (!$r->hasColumn('parted')) {
			$r->addColumn('parted', Types::TEXT, ['notnull' => false]);
		}
		return $schema;
	}
}
