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

/** The herald: after a meeting everybody gets a scroll of their own, with or without an account. */
class Version002400Date20261226120000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();
		if ($schema->hasTable('rtv_scrolls')) {
			return null;
		}
		$t = $schema->createTable('rtv_scrolls');
		$t->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
		foreach (['room_id', 'call_id', 'created_at', 'sent_at', 'seen_at', 'done_at'] as $c) {
			$t->addColumn($c, Types::BIGINT, ['notnull' => true, 'default' => 0]);
		}
		$t->addColumn('who', Types::STRING, ['notnull' => true, 'length' => 64]);
		$t->addColumn('code', Types::STRING, ['notnull' => true, 'length' => 40]);
		$t->addColumn('by_uid', Types::STRING, ['notnull' => true, 'length' => 64]);
		$t->addColumn('post', Types::STRING, ['notnull' => true, 'length' => 8, 'default' => 'wait']); // wait, sent, failed, none
		$t->addColumn('given', Types::TEXT, ['notnull' => false]); // what they said to each of their tasks
		$t->addColumn('remark', Types::STRING, ['notnull' => false, 'length' => 1000, 'default' => '']);
		$t->setPrimaryKey(['id'], 'rtv_scrolls_pk');
		$t->addUniqueIndex(['call_id', 'who'], 'rtv_scr_u');
		$t->addIndex(['room_id'], 'rtv_scr_r');
		return $schema;
	}
}
