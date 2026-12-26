<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Migration;

use Closure;
use OCP\DB\ISchemaWrapper;
use OCP\DB\QueryBuilder\IQueryBuilder;
use OCP\DB\Types;
use OCP\IDBConnection;
use OCP\Migration\IOutput;
use OCP\Migration\SimpleMigrationStep;

/** A group made for talking knows that it is one, also for those who come later. */
class Version002903Date20261229100000 extends SimpleMigrationStep {
	private bool $fresh = false;

	public function __construct(private IDBConnection $db) {
	}

	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();
		$r = $schema->getTable('rtv_rooms');
		if (!$r->hasColumn('hear')) {
			$r->addColumn('hear', Types::STRING, ['notnull' => false, 'length' => 8, 'default' => '']);
			$this->fresh = true;
		}
		$m = $schema->getTable('rtv_members');
		if (!$m->hasColumn('from_id')) {
			$m->addColumn('from_id', Types::BIGINT, ['notnull' => true, 'default' => 0]); // the newest message when they came
		}
		return $schema;
	}

	/** Until now such a group only told its first members of everything, all of them at once. An owner who chose that alone made no group of it. */
	public function postSchemaChange(IOutput $output, Closure $schemaClosure, array $options): void {
		if (!$this->fresh) {
			return;
		}
		$q = $this->db->getQueryBuilder();
		$r = $q->select('b.room_id', 'b.role', 'b.notify')->from('rtv_rooms', 'r')
			->innerJoin('r', 'rtv_members', 'b', $q->expr()->andX($q->expr()->eq('b.room_id', 'r.id'), $q->expr()->eq('b.added_at', 'r.created_at')))
			->where($q->expr()->eq('r.kind', $q->createNamedParameter('space')))->executeQuery();
		$all = $not = [];
		while ($m = $r->fetch()) {
			if ((string)$m['notify'] === '') {
				$not[(int)$m['room_id']] = true;
			} elseif ($m['role'] !== 'owner' && $m['notify'] === 'all') {
				$all[(int)$m['room_id']] = true;
			}
		}
		$r->closeCursor();
		$ids = array_keys(array_diff_key($all, $not));
		foreach (array_chunk($ids, 500) as $some) {
			$u = $this->db->getQueryBuilder();
			$u->update('rtv_rooms')->set('hear', $u->createNamedParameter('all'))->where($u->expr()->in('id', $u->createNamedParameter($some, IQueryBuilder::PARAM_INT_ARRAY)))->executeStatement();
		}
	}
}
