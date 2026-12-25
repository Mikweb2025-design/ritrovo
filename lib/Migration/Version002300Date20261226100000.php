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

/** People without an account who were invited by mail, each with a way in of their own. */
class Version002300Date20261226100000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();
		$s = $schema->getTable('rtv_sessions');
		if (!$s->hasColumn('invite_id')) {
			$s->addColumn('invite_id', Types::BIGINT, ['notnull' => true, 'default' => 0]);
		}
		if ($schema->hasTable('rtv_guests')) {
			return $schema;
		}
		$t = $schema->createTable('rtv_guests');
		$t->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
		foreach (['room_id', 'created_at', 'sent_at', 'seen_at', 'speaks'] as $c) {
			$t->addColumn($c, Types::BIGINT, ['notnull' => true, 'default' => 0]);
		}
		$t->addColumn('email', Types::STRING, ['notnull' => true, 'length' => 190]);
		$t->addColumn('guest_name', Types::STRING, ['notnull' => false, 'length' => 120, 'default' => '']);
		$t->addColumn('code', Types::STRING, ['notnull' => true, 'length' => 40]);
		$t->addColumn('actor', Types::STRING, ['notnull' => true, 'length' => 64]);
		$t->addColumn('by_uid', Types::STRING, ['notnull' => true, 'length' => 64]);
		$t->addColumn('post', Types::STRING, ['notnull' => true, 'length' => 8, 'default' => 'wait']); // wait, sent, failed, cal
		$t->setPrimaryKey(['id'], 'rtv_guests_pk');
		$t->addUniqueIndex(['room_id', 'email'], 'rtv_gst_u');
		return $schema;
	}
}
