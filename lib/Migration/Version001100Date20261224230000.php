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

/** The chat: direct conversations, threads, pins, stars, messages for later and notifications for the installed app. */
class Version001100Date20261224230000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();
		foreach (['rtv_rooms' => ['expire'], 'rtv_members' => ['fav', 'hidden'], 'rtv_messages' => ['thread_id', 'pinned', 'expires_at']] as $table => $cols) {
			foreach ($cols as $c) {
				if (!$schema->getTable($table)->hasColumn($c)) {
					$schema->getTable($table)->addColumn($c, Types::BIGINT, ['notnull' => true, 'default' => 0]);
				}
			}
		}
		$rooms = $schema->getTable('rtv_rooms');
		if (!$rooms->hasColumn('pair')) {
			// Two people have one conversation. Rooms with more have no pair, and nothing never equals nothing.
			$rooms->addColumn('pair', Types::STRING, ['notnull' => false, 'length' => 64]);
			$rooms->addUniqueIndex(['pair'], 'rtv_rooms_pair');
		}
		$members = $schema->getTable('rtv_members');
		if (!$members->hasColumn('notify')) {
			$members->addColumn('notify', Types::STRING, ['notnull' => false, 'length' => 8, 'default' => '']);
		}
		$messages = $schema->getTable('rtv_messages');
		if (!$messages->hasIndex('rtv_msg_t')) {
			$messages->addIndex(['thread_id'], 'rtv_msg_t');
			$messages->addIndex(['expires_at'], 'rtv_msg_x');
		}
		$new = [
			'rtv_stars' => [['room_id', 'message_id', 'created_at'], ['uid' => 64], ['rtv_str_u' => [['uid', 'message_id'], true], 'rtv_str_r' => [['room_id'], false], 'rtv_str_m' => [['message_id'], false]]],
			'rtv_later' => [['room_id', 'thread_id', 'at'], ['uid' => 64], ['rtv_ltr_a' => [['at'], false], 'rtv_ltr_r' => [['room_id'], false]]],
			'rtv_push' => [['created_at'], ['uid' => 64, 'hash' => 64, 'p256dh' => 120, 'auth' => 60], ['rtv_psh_h' => [['hash'], true], 'rtv_psh_u' => [['uid'], false]]],
		];
		foreach ($new as $name => [$ints, $strings, $indexes]) {
			if ($schema->hasTable($name)) {
				continue;
			}
			$t = $schema->createTable($name);
			$t->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
			foreach ($ints as $c) {
				$t->addColumn($c, Types::BIGINT, ['notnull' => true, 'default' => 0]);
			}
			foreach ($strings as $c => $len) {
				$t->addColumn($c, Types::STRING, ['notnull' => true, 'length' => $len]);
			}
			if ($name === 'rtv_later') {
				$t->addColumn('body', Types::TEXT, ['notnull' => false]);
			}
			if ($name === 'rtv_push') {
				$t->addColumn('endpoint', Types::TEXT, ['notnull' => false]);
			}
			$t->setPrimaryKey(['id'], $name . '_pk');
			foreach ($indexes as $i => [$cols, $unique]) {
				$unique ? $t->addUniqueIndex($cols, $i) : $t->addIndex($cols, $i);
			}
		}
		return $schema;
	}
}
