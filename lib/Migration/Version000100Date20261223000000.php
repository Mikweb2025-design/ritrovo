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

class Version000100Date20261223000000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();

		// 's64' string, 't' text, 'i' big integer (default 0), 'b' small integer (default 0)
		$tables = [
			'rtv_rooms' => [
				['token' => 's24', 'name' => 's200', 'about' => 't', 'owner' => 's64', 'kind' => 's12', 'hue' => 'b',
					'guests' => 'b', 'lobby' => 'b', 'pass_hash' => 's255', 'starts_at' => 'i', 'ends_at' => 'i', 'planned_end' => 'i',
					'cal_uri' => 's255', 'cal_object' => 's255', 'auto_shrink' => 'b', 'state' => 's12', 'saved_min' => 'i',
					'rev' => 'i', 'created_at' => 'i', 'active_at' => 'i'],
				['rtv_rooms_tok' => [['token'], true], 'rtv_rooms_start' => [['starts_at'], false]],
			],
			'rtv_members' => [
				['room_id' => 'i', 'uid' => 's64', 'role' => 's12', 'last_read' => 'i', 'added_at' => 'i'],
				['rtv_mem_ru' => [['room_id', 'uid'], true], 'rtv_mem_u' => [['uid'], false]],
			],
			'rtv_messages' => [
				['room_id' => 'i', 'actor' => 's80', 'actor_name' => 's128', 'kind' => 's12', 'body' => 't', 'meta' => 't',
					'reply_to' => 'i', 'created_at' => 'i', 'edited_at' => 'i', 'deleted' => 'b'],
				['rtv_msg_r' => [['room_id', 'id'], false]],
			],
			'rtv_reacts' => [
				['room_id' => 'i', 'message_id' => 'i', 'actor' => 's80', 'emoji' => 's32'],
				['rtv_rea_m' => [['message_id', 'actor', 'emoji'], true], 'rtv_rea_r' => [['room_id'], false]],
			],
			'rtv_sessions' => [
				['room_id' => 'i', 'sid' => 's32', 'key_hash' => 's64', 'actor' => 's80', 'actor_name' => 's128', 'in_call' => 'b',
					'admitted' => 'b', 'live' => 't', 'joined_at' => 'i', 'seen_at' => 'i'],
				['rtv_ses_s' => [['sid'], true], 'rtv_ses_r' => [['room_id'], false], 'rtv_ses_seen' => [['seen_at'], false]],
			],
			'rtv_signals' => [
				['room_id' => 'i', 'to_sid' => 's32', 'from_sid' => 's32', 'payload' => 't', 'created_at' => 'i'],
				['rtv_sig_to' => [['to_sid'], false], 'rtv_sig_c' => [['created_at'], false]],
			],
			'rtv_calls' => [
				['room_id' => 'i', 'started_at' => 'i', 'ended_at' => 'i', 'starter' => 's80', 'starter_name' => 's128', 'people' => 't', 'minutes_file' => 'i',
					'transcript' => 'b', 'transcript_file' => 'i', 'summary' => 't', 'summary_state' => 'b'],
				['rtv_call_r' => [['room_id', 'ended_at'], false]],
			],
			'rtv_points' => [
				['room_id' => 'i', 'ord' => 'i', 'title' => 's250', 'minutes' => 'i', 'owner' => 's80', 'state' => 's12',
					'started_at' => 'i', 'spent' => 'i', 'outcome' => 't', 'rung' => 'b'],
				['rtv_pts_r' => [['room_id'], false]],
			],
			'rtv_stances' => [
				['room_id' => 'i', 'point_id' => 'i', 'uid' => 's64', 'stance' => 's12', 'call_me' => 'b', 'remark' => 't', 'updated_at' => 'i'],
				['rtv_sta_pu' => [['point_id', 'uid'], true], 'rtv_sta_r' => [['room_id'], false]],
			],
			'rtv_moments' => [
				['room_id' => 'i', 'call_id' => 'i', 'point_id' => 'i', 'kind' => 's12', 'body' => 't', 'assignee' => 's64',
					'due' => 's10', 'actor' => 's80', 'actor_name' => 's128', 'created_at' => 'i', 'task_uri' => 's255'],
				['rtv_mom_r' => [['room_id', 'call_id'], false], 'rtv_mom_a' => [['assignee'], false]],
			],
			'rtv_rounds' => [
				['room_id' => 'i', 'call_id' => 'i', 'question' => 's250', 'state' => 's12', 'actor' => 's80', 'created_at' => 'i'],
				['rtv_rnd_r' => [['room_id'], false]],
			],
			'rtv_answers' => [
				['room_id' => 'i', 'round_id' => 'i', 'actor' => 's80', 'actor_name' => 's128', 'body' => 't'],
				['rtv_ans_ra' => [['round_id', 'actor'], true], 'rtv_ans_r' => [['room_id'], false]],
			],
			'rtv_lines' => [
				['room_id' => 'i', 'call_id' => 'i', 'point_id' => 'i', 'actor' => 's80', 'actor_name' => 's128', 'at' => 'i', 'seconds' => 'i',
					'body' => 't', 'state' => 's12', 'uid' => 's64', 'file_id' => 'i'],
				['rtv_lin_c' => [['call_id'], false], 'rtv_lin_r' => [['room_id'], false]],
			],
		];

		foreach ($tables as $name => [$columns, $indexes]) {
			if ($schema->hasTable($name)) {
				continue;
			}
			$t = $schema->createTable($name);
			$t->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true, 'unsigned' => true]);
			$t->setPrimaryKey(['id'], $name . '_pk');
			foreach ($columns as $col => $type) {
				match (true) {
					$type === 'i' => $t->addColumn($col, Types::BIGINT, ['notnull' => true, 'default' => 0]),
					$type === 'b' => $t->addColumn($col, Types::SMALLINT, ['notnull' => true, 'default' => 0]),
					$type === 't' => $t->addColumn($col, Types::TEXT, ['notnull' => false]),
					default => $t->addColumn($col, Types::STRING, ['notnull' => false, 'length' => (int)substr($type, 1), 'default' => '']),
				};
			}
			foreach ($indexes as $index => [$cols, $unique]) {
				$unique ? $t->addUniqueIndex($cols, $index) : $t->addIndex($cols, $index);
			}
		}
		return $schema;
	}
}
