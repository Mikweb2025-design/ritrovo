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

/** Those who can not come leave a short video for a topic, and get answers the same way. */
class Version000700Date20261224120000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();
		if ($schema->hasTable('rtv_chairs')) {
			return null;
		}
		$t = $schema->createTable('rtv_chairs');
		$t->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
		foreach (['room_id', 'point_id', 'answer_to', 'file_id', 'seconds', 'call_id', 'played_at', 'created_at'] as $c) {
			$t->addColumn($c, Types::BIGINT, ['notnull' => true, 'default' => 0]);
		}
		$t->addColumn('uid', Types::STRING, ['notnull' => true, 'length' => 64]);
		$t->addColumn('lang', Types::STRING, ['notnull' => false, 'length' => 8, 'default' => '']);
		$t->addColumn('body', Types::TEXT, ['notnull' => false]);
		$t->setPrimaryKey(['id'], 'rtv_chairs_pk');
		$t->addIndex(['room_id'], 'rtv_cha_r');
		$t->addIndex(['uid'], 'rtv_cha_u');
		return $schema;
	}
}
