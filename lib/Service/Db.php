<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Service;

use OCP\DB\QueryBuilder\IQueryBuilder;
use OCP\IDBConnection;

/** Small typed wrapper around the query builder. Table and column names always come from code, never from input. */
class Db {
	public const ROOM_TABLES = ['rtv_horns', 'rtv_hands', 'rtv_chairs', 'rtv_votes', 'rtv_asks', 'rtv_lines', 'rtv_answers', 'rtv_rounds', 'rtv_moments', 'rtv_stances', 'rtv_points', 'rtv_calls', 'rtv_signals',
		'rtv_sessions', 'rtv_reacts', 'rtv_messages', 'rtv_members'];
	private const INTS = ['id', 'hue', 'grp', 'guests', 'lobby', 'starts_at', 'ends_at', 'planned_end', 'auto_shrink', 'saved_min', 'rev', 'created_at',
		'active_at', 'room_id', 'last_read', 'added_at', 'reply_to', 'edited_at', 'deleted', 'message_id', 'in_call', 'admitted', 'joined_at',
		'seen_at', 'started_at', 'ended_at', 'minutes_file', 'ord', 'minutes', 'spent', 'rung', 'point_id', 'call_me', 'updated_at', 'call_id', 'round_id',
		'transcript', 'transcript_file', 'summary_state', 'at', 'seconds', 'file_id', 'cast_on', 'speaks', 'anon', 'ask_id', 'answer_to', 'played_at', 'replaced_by', 'grail_fill', 'grail_line', 'grail_at', 'grail_won', 'sealing', 'sealed', 'moment_id', 'yes', 'sky', 'reply', 'reply_at'];

	public function __construct(
		private IDBConnection $db,
	) {
	}

	/** Inserts unless such a row exists already; false when it does. Safe inside a transaction, where a refused insert would undo everything on PostgreSQL. */
	public function insertNew(string $table, array $row): bool {
		return $this->db->insertIgnoreConflict($table, $row) > 0;
	}

	/** @param array<string,mixed> $where value, list of values, or ['>', value] / ['<', value] */
	private function where(IQueryBuilder $q, array $where): void {
		foreach ($where as $col => $v) {
			$e = $q->expr();
			if (is_array($v) && in_array($v[0] ?? null, ['>', '<'], true)) {
				$p = $q->createNamedParameter($v[1], IQueryBuilder::PARAM_INT);
				$q->andWhere($v[0] === '>' ? $e->gt($col, $p) : $e->lt($col, $p));
			} elseif (is_array($v)) {
				$q->andWhere($e->in($col, $q->createNamedParameter($v, is_int($v[0] ?? 0) ? IQueryBuilder::PARAM_INT_ARRAY : IQueryBuilder::PARAM_STR_ARRAY)));
			} else {
				$q->andWhere($e->eq($col, $this->param($q, $v)));
			}
		}
	}

	private function param(IQueryBuilder $q, mixed $v) {
		return $q->createNamedParameter($v, is_int($v) ? IQueryBuilder::PARAM_INT : ($v === null ? IQueryBuilder::PARAM_NULL : IQueryBuilder::PARAM_STR));
	}

	/** @return list<array<string,mixed>> */
	public function all(string $table, array $where, string $order = 'id', bool $desc = false, ?int $limit = null): array {
		foreach ($where as $v) {
			if ($v === []) {
				return [];
			}
		}
		$q = $this->db->getQueryBuilder();
		$q->select('*')->from($table)->orderBy($order, $desc ? 'DESC' : 'ASC');
		if ($order !== 'id') {
			$q->addOrderBy('id', $desc ? 'DESC' : 'ASC');
		}
		$this->where($q, $where);
		if ($limit !== null) {
			$q->setMaxResults($limit);
		}
		$r = $q->executeQuery();
		$rows = [];
		while ($row = $r->fetch()) {
			$rows[] = $this->cast($row);
		}
		$r->closeCursor();
		return $rows;
	}

	private function cast(array $row): array {
		foreach ($row as $k => $v) {
			$row[$k] = in_array($k, self::INTS, true) ? (int)$v : (string)($v ?? '');
		}
		return $row;
	}

	public function one(string $table, array $where, string $order = 'id', bool $desc = false): ?array {
		return $this->all($table, $where, $order, $desc, 1)[0] ?? null;
	}

	public function count(string $table, array $where): int {
		$q = $this->db->getQueryBuilder();
		$q->select($q->func()->count('*', 'n'))->from($table);
		$this->where($q, $where);
		$r = $q->executeQuery();
		$n = (int)$r->fetchOne();
		$r->closeCursor();
		return $n;
	}

	public function insert(string $table, array $values): int {
		$q = $this->db->getQueryBuilder();
		$q->insert($table);
		foreach ($values as $k => $v) {
			$q->setValue($k, $this->param($q, $v));
		}
		$q->executeStatement();
		return $q->getLastInsertId();
	}

	public function update(string $table, array $values, array $where): int {
		$q = $this->db->getQueryBuilder();
		$q->update($table);
		foreach ($values as $k => $v) {
			$q->set($k, $this->param($q, $v));
		}
		$this->where($q, $where);
		return $q->executeStatement();
	}

	public function delete(string $table, array $where): int {
		foreach ($where as $v) {
			if ($v === []) {
				return 0;
			}
		}
		$q = $this->db->getQueryBuilder();
		$q->delete($table);
		$this->where($q, $where);
		return $q->executeStatement();
	}

	/** Tells every open client that something besides plain chat changed. */
	public function bump(int $roomId): void {
		$q = $this->db->getQueryBuilder();
		$q->update('rtv_rooms')->set('rev', $q->createFunction($q->getColumnName('rev') . ' + 1'))
			->set('active_at', $q->createNamedParameter(time(), IQueryBuilder::PARAM_INT))
			->where($q->expr()->eq('id', $q->createNamedParameter($roomId, IQueryBuilder::PARAM_INT)))->executeStatement();
	}

	/** @param int[] $roomIds @return array<int,int> room id => newest message id by somebody else */
	public function unread(string $uid, array $roomIds): array {
		if (!$roomIds) {
			return [];
		}
		$q = $this->db->getQueryBuilder();
		$q->select('m.room_id')->selectAlias($q->func()->count('m.id'), 'n')->from('rtv_messages', 'm')
			->innerJoin('m', 'rtv_members', 'b', $q->expr()->andX(
				$q->expr()->eq('b.room_id', 'm.room_id'),
				$q->expr()->eq('b.uid', $q->createNamedParameter($uid)),
				$q->expr()->gt('m.id', 'b.last_read')))
			->where($q->expr()->in('m.room_id', $q->createNamedParameter($roomIds, IQueryBuilder::PARAM_INT_ARRAY)))
			->andWhere($q->expr()->neq('m.actor', $q->createNamedParameter($uid)))
			->andWhere($q->expr()->neq('m.kind', $q->createNamedParameter('system')))
			->groupBy('m.room_id');
		$r = $q->executeQuery();
		$out = [];
		while ($row = $r->fetch()) {
			$out[(int)$row['room_id']] = (int)$row['n'];
		}
		$r->closeCursor();
		return $out;
	}

	/** Full text search over the rooms a user belongs to. */
	public function searchMessages(string $uid, string $term, int $limit): array {
		$q = $this->db->getQueryBuilder();
		$q->select('m.*')->selectAlias('r.name', 'room_name')->selectAlias('r.token', 'room_token')->from('rtv_messages', 'm')
			->innerJoin('m', 'rtv_members', 'b', $q->expr()->andX(
				$q->expr()->eq('b.room_id', 'm.room_id'), $q->expr()->eq('b.uid', $q->createNamedParameter($uid))))
			->innerJoin('m', 'rtv_rooms', 'r', $q->expr()->eq('r.id', 'm.room_id'))
			->where($q->expr()->iLike('m.body', $q->createNamedParameter('%' . $this->db->escapeLikeParameter($term) . '%')))
			->andWhere($q->expr()->eq('m.deleted', $q->createNamedParameter(0, IQueryBuilder::PARAM_INT)))
			->andWhere($q->expr()->neq('m.kind', $q->createNamedParameter('system')))
			->orderBy('m.id', 'DESC')->setMaxResults($limit);
		$r = $q->executeQuery();
		$rows = $r->fetchAll();
		$r->closeCursor();
		return $rows;
	}

	/** The same for what was said in transcribed calls. */
	public function searchLines(string $uid, string $term, int $limit): array {
		$q = $this->db->getQueryBuilder();
		$q->select('m.*')->selectAlias('r.name', 'room_name')->selectAlias('r.token', 'room_token')->from('rtv_lines', 'm')
			->innerJoin('m', 'rtv_members', 'b', $q->expr()->andX(
				$q->expr()->eq('b.room_id', 'm.room_id'), $q->expr()->eq('b.uid', $q->createNamedParameter($uid))))
			->innerJoin('m', 'rtv_rooms', 'r', $q->expr()->eq('r.id', 'm.room_id'))
			->where($q->expr()->iLike('m.body', $q->createNamedParameter('%' . $this->db->escapeLikeParameter($term) . '%')))
			->orderBy('m.id', 'DESC')->setMaxResults($limit);
		$r = $q->executeQuery();
		$rows = $r->fetchAll();
		$r->closeCursor();
		return $rows;
	}

	public function transaction(callable $fn): mixed {
		$this->db->beginTransaction();
		try {
			$out = $fn();
			$this->db->commit();
			return $out;
		} catch (\Throwable $e) {
			$this->db->rollBack();
			throw $e;
		}
	}
}
