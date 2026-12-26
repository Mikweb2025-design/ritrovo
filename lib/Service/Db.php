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
	public const ROOM_TABLES = ['rtv_coins', 'rtv_scrolls', 'rtv_guests', 'rtv_shards', 'rtv_mirrors', 'rtv_ravens', 'rtv_tapes', 'rtv_knights', 'rtv_lances', 'rtv_jousts', 'rtv_stars', 'rtv_later', 'rtv_horns', 'rtv_hands', 'rtv_chairs', 'rtv_votes', 'rtv_asks', 'rtv_lines', 'rtv_answers', 'rtv_rounds', 'rtv_moments', 'rtv_stances', 'rtv_points', 'rtv_calls', 'rtv_signals',
		'rtv_sessions', 'rtv_reacts', 'rtv_messages', 'rtv_members'];
	private const INTS = ['id', 'pct', 'hue', 'grp', 'guests', 'lobby', 'starts_at', 'ends_at', 'planned_end', 'auto_shrink', 'saved_min', 'rev', 'created_at',
		'active_at', 'room_id', 'last_read', 'from_id', 'added_at', 'reply_to', 'edited_at', 'deleted', 'message_id', 'invite_id', 'in_call', 'admitted', 'joined_at',
		'seen_at', 'started_at', 'ended_at', 'minutes_file', 'ord', 'minutes', 'spent', 'rung', 'point_id', 'call_me', 'updated_at', 'call_id', 'round_id',
		'transcript', 'transcript_file', 'summary_state', 'summary_at', 'at', 'seconds', 'file_id', 'cast_on', 'speaks', 'anon', 'ask_id', 'answer_to', 'played_at', 'replaced_by', 'joust_id', 'jousting', 'knight', 'mirror', 'mirror_id', 'wants', 'quests', 'fate_at', 'before_side', 'after_side', 'crowd', 'short_at', 'turn', 'away', 'realm_line', 'realm_at', 'grail_fill', 'grail_line', 'grail_at', 'grail_won', 'sealing', 'sealed', 'moment_id', 'yes', 'sky', 'reply', 'reply_at', 'expire', 'fav', 'hidden', 'thread_id', 'pinned', 'expires_at', 'tape', 'tape_off', 'auto', 'parts', 'bytes', 'tries', 'flags', 'sent_at', 'rang_at', 'home_at', 'done_at', 'changed_ms'];

	public function __construct(
		private IDBConnection $db,
	) {
	}

	/** Inserts unless such a row exists already; false when it does. Safe inside a transaction, where a refused insert would undo everything on PostgreSQL. */
	public function insertNew(string $table, array $row): bool {
		$this->wrote($table);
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
			} elseif ($v === '') {
				$q->andWhere($e->emptyString($col)); // Oracle keeps '' as NULL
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
		static $ints = null;
		$ints ??= array_flip(self::INTS);
		foreach ($row as $k => $v) {
			$row[$k] = isset($ints[$k]) ? (int)$v : (string)($v ?? '');
		}
		return $row;
	}

	/** @var array<int,array{0:float,1:?array}> the running call of a room; one request asks for it many times */
	private array $running = [];

	/** The running call. Remembered for the blink of an eye, and only until something about calls is written. */
	public function running(int $roomId): ?array {
		$known = $this->running[$roomId] ?? null;
		if ($known === null || microtime(true) - $known[0] > 0.3) {
			$this->running[$roomId] = $known = [microtime(true), $this->one('rtv_calls', ['room_id' => $roomId, 'ended_at' => 0])];
		}
		return $known[1];
	}

	/** @var array<int,array{0:float,1:list<array>}> the members of a room; one question of an audience needs them several times */
	private array $people = [];

	/** @return list<array> */
	public function people(int $roomId): array {
		$known = $this->people[$roomId] ?? null;
		if ($known === null || microtime(true) - $known[0] > 0.3) {
			$this->people[$roomId] = $known = [microtime(true), $this->all('rtv_members', ['room_id' => $roomId])];
		}
		return $known[1];
	}

	private function wrote(string $table): void {
		if ($table === 'rtv_members') {
			$this->people = [];
		}
		if ($table === 'rtv_calls') {
			$this->running = [];
		}
	}

	public function one(string $table, array $where, string $order = 'id', bool $desc = false): ?array {
		return $this->all($table, $where, $order, $desc, 1)[0] ?? null;
	}

	/** A message is not what it was any more. Whoever has scrolled back to it learns that from the newest of these times. */
	public function touch(int $message): void {
		$this->update('rtv_messages', ['changed_ms' => (int)(microtime(true) * 1000)], ['id' => $message]);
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
		$this->wrote($table);
		$q = $this->db->getQueryBuilder();
		$q->insert($table);
		foreach ($values as $k => $v) {
			$q->setValue($k, $this->param($q, $v));
		}
		$q->executeStatement();
		return $q->getLastInsertId();
	}

	public function update(string $table, array $values, array $where): int {
		$this->wrote($table);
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
		$this->wrote($table);
		$q = $this->db->getQueryBuilder();
		$q->delete($table);
		$this->where($q, $where);
		return $q->executeStatement();
	}

	/** Tells every open client that something besides plain chat changed. */
	/** @var array<int,true> Rooms in which something changed during this request. */
	public static array $moved = [];

	/** `quiet`: the people in the room see it with their next question, nobody is called for it. */
	public function bump(int $roomId, bool $quiet = false): void {
		if (!$quiet) {
			self::$moved[$roomId] = true;
		}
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
		$this->alive($q, 'm.expires_at');
		$r = $q->executeQuery();
		$out = [];
		while ($row = $r->fetch()) {
			$out[(int)$row['room_id']] = (int)$row['n'];
		}
		$r->closeCursor();
		return $out;
	}

	/** @param int[] $roomIds @return array<int,array> room id => the newest message somebody wrote */
	public function latest(array $roomIds): array {
		if (!$roomIds) {
			return [];
		}
		$q = $this->db->getQueryBuilder();
		// From the end of each room backwards to the first that fits: a room with years of messages costs no more than a new one.
		$one = $this->db->getQueryBuilder();
		$one->select('m.id')->from('rtv_messages', 'm')->where($one->expr()->eq('m.room_id', 'r.id'))
			->andWhere($one->expr()->neq('m.kind', $q->createNamedParameter('system')))
			->andWhere($one->expr()->eq('m.deleted', $q->createNamedParameter(0, IQueryBuilder::PARAM_INT)))
			->andWhere($one->expr()->orX($one->expr()->eq('m.expires_at', $q->createNamedParameter(0, IQueryBuilder::PARAM_INT)), $one->expr()->gt('m.expires_at', $q->createNamedParameter(time(), IQueryBuilder::PARAM_INT))))
			->orderBy('m.room_id', 'DESC')->addOrderBy('m.id', 'DESC')->setMaxResults(1);
		$q->selectAlias($q->createFunction('(' . $one->getSQL() . ')'), 'top')->from('rtv_rooms', 'r')
			->where($q->expr()->in('r.id', $q->createNamedParameter($roomIds, IQueryBuilder::PARAM_INT_ARRAY)));
		$r = $q->executeQuery();
		$ids = [];
		while ($row = $r->fetch()) {
			if ($row['top'] !== null) {
				$ids[] = (int)$row['top'];
			}
		}
		$r->closeCursor();
		return array_column($this->all('rtv_messages', ['id' => $ids]), null, 'room_id');
	}

	/** @param int[] $roots @return array<int,array{n:int,at:int,who:string[]}> how a thread went on */
	public function threads(array $roots): array {
		if (!$roots) {
			return [];
		}
		$q = $this->db->getQueryBuilder();
		$q->select('thread_id', 'actor')->selectAlias($q->func()->count('id'), 'n')->selectAlias($q->func()->max('created_at'), 'top')->from('rtv_messages')
			->where($q->expr()->in('thread_id', $q->createNamedParameter($roots, IQueryBuilder::PARAM_INT_ARRAY)))
			->andWhere($q->expr()->eq('deleted', $q->createNamedParameter(0, IQueryBuilder::PARAM_INT)))
			->groupBy('thread_id', 'actor');
		$this->alive($q);
		$r = $q->executeQuery();
		$out = [];
		while ($row = $r->fetch()) {
			$x = $out[(int)$row['thread_id']] ?? ['n' => 0, 'at' => 0, 'who' => []];
			$out[(int)$row['thread_id']] = ['n' => $x['n'] + (int)$row['n'], 'at' => max($x['at'], (int)$row['top']), 'who' => array_slice([...$x['who'], $row['actor']], 0, 4)];
		}
		$r->closeCursor();
		return $out;
	}

	/** @param int[] $asks @return array<int,int> question => how many want to know it, too. Counted here: an audience may be large. */
	public function votes(array $asks): array {
		if (!$asks) {
			return [];
		}
		$q = $this->db->getQueryBuilder();
		$q->select('ask_id')->selectAlias($q->func()->count('id'), 'n')->from('rtv_votes')
			->where($q->expr()->in('ask_id', $q->createNamedParameter($asks, IQueryBuilder::PARAM_INT_ARRAY)))->groupBy('ask_id');
		$r = $q->executeQuery();
		$out = [];
		while ($row = $r->fetch()) {
			$out[(int)$row['ask_id']] = (int)$row['n'];
		}
		$r->closeCursor();
		return $out;
	}

	/** @return list<array> messages whose time is over */
	public function expired(int $now): array {
		$q = $this->db->getQueryBuilder();
		$q->select('*')->from('rtv_messages')->where($q->expr()->gt('expires_at', $q->createNamedParameter(0, IQueryBuilder::PARAM_INT)))
			->andWhere($q->expr()->lte('expires_at', $q->createNamedParameter($now, IQueryBuilder::PARAM_INT)))->setMaxResults(1000);
		$r = $q->executeQuery();
		$rows = array_map(fn ($x) => $this->cast($x), $r->fetchAll());
		$r->closeCursor();
		return $rows;
	}

	/** Leaves out messages whose time is over, also before the sweep has removed them. */
	private function alive(IQueryBuilder $q, string $col = 'expires_at'): void {
		$q->andWhere($q->expr()->orX($q->expr()->eq($col, $q->createNamedParameter(0, IQueryBuilder::PARAM_INT)), $q->expr()->gt($col, $q->createNamedParameter(time(), IQueryBuilder::PARAM_INT))));
	}

	/** Full text search over the rooms a user belongs to. */
	public function searchMessages(string $uid, string $term, int $limit, int $room = 0): array {
		$q = $this->db->getQueryBuilder();
		$q->select('m.*')->selectAlias('r.name', 'room_name')->selectAlias('r.token', 'room_token')->from('rtv_messages', 'm')
			->innerJoin('m', 'rtv_members', 'b', $q->expr()->andX(
				$q->expr()->eq('b.room_id', 'm.room_id'), $q->expr()->eq('b.uid', $q->createNamedParameter($uid))))
			->innerJoin('m', 'rtv_rooms', 'r', $q->expr()->eq('r.id', 'm.room_id'))
			->where($q->expr()->iLike('m.body', $q->createNamedParameter('%' . $this->db->escapeLikeParameter($term) . '%')))
			->andWhere($q->expr()->eq('m.deleted', $q->createNamedParameter(0, IQueryBuilder::PARAM_INT)))
			->andWhere($q->expr()->neq('m.kind', $q->createNamedParameter('system')))
			->orderBy('m.id', 'DESC')->setMaxResults($limit);
		$this->alive($q, 'm.expires_at');
		if ($room > 0) {
			$q->andWhere($q->expr()->eq('m.room_id', $q->createNamedParameter($room, IQueryBuilder::PARAM_INT)));
		}
		$r = $q->executeQuery();
		$rows = $r->fetchAll();
		$r->closeCursor();
		return $rows;
	}

	/** Open questions of others in somebody's conversations that they have not answered yet. @return int[] */
	public function asked(string $uid, int $limit = 60): array {
		$q = $this->db->getQueryBuilder();
		$q->select('m.id')->from('rtv_messages', 'm')
			->innerJoin('m', 'rtv_members', 'b', $q->expr()->andX($q->expr()->eq('b.room_id', 'm.room_id'), $q->expr()->eq('b.uid', $q->createNamedParameter($uid))))
			->leftJoin('m', 'rtv_reacts', 'r', $q->expr()->andX($q->expr()->eq('r.message_id', 'm.id'), $q->expr()->eq('r.actor', $q->createNamedParameter($uid)), $q->expr()->like('r.emoji', $q->createNamedParameter('ask:%'))))
			->where($q->expr()->eq('m.wants', $q->createNamedParameter(1, IQueryBuilder::PARAM_INT)))
			->andWhere($q->expr()->neq('m.actor', $q->createNamedParameter($uid)))
			->andWhere($q->expr()->eq('m.deleted', $q->createNamedParameter(0, IQueryBuilder::PARAM_INT)))
			->andWhere($q->expr()->isNull('r.emoji'))
			->orderBy('m.id', 'DESC')->setMaxResults($limit);
		$this->alive($q, 'm.expires_at');
		$r = $q->executeQuery();
		$ids = array_map('intval', $r->fetchAll(\PDO::FETCH_COLUMN));
		$r->closeCursor();
		return $ids;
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
