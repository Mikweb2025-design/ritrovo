<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Service;

/** The pure rules behind shrinking meetings, topic calls and the fair queue. No database, no clock. */
final class Shrink {
	public const MIN_MINUTES = 5;

	/**
	 * A point is settled before the meeting once nobody wants to talk about it and everybody who was asked agreed.
	 * @param list<array{uid:string,stance:string}> $stances
	 * @param list<string> $members
	 */
	public static function isSettled(array $stances, array $members): bool {
		if (!$members) {
			return false;
		}
		$by = [];
		foreach ($stances as $s) {
			$by[$s['uid']] = $s['stance'];
		}
		foreach ($members as $uid) {
			if (($by[$uid] ?? '') !== 'ok') {
				return false;
			}
		}
		return true;
	}

	/** @param list<array{state:string,minutes:int}> $points */
	public static function openMinutes(array $points): int {
		$sum = 0;
		foreach ($points as $p) {
			if ($p['state'] === 'open' || $p['state'] === 'active') {
				$sum += max(0, $p['minutes']);
			}
		}
		return $sum;
	}

	/** The new end. Never later than planned, never shorter than MIN_MINUTES while something is open. */
	public static function newEnd(int $start, int $plannedEnd, array $points): int {
		if (!$points) {
			return $plannedEnd;
		}
		$open = self::openMinutes($points);
		if ($open === 0) {
			return $start;
		}
		return min($plannedEnd, $start + max(self::MIN_MINUTES, $open) * 60);
	}

	/**
	 * Seconds until each open point begins, given what is running now.
	 * @param list<array{id:int,state:string,minutes:int,started_at:int}> $points in agenda order
	 * @return array<int,int>
	 */
	public static function startsIn(array $points, int $now): array {
		$t = 0;
		foreach ($points as $p) {
			if ($p['state'] === 'active') {
				$t = max(0, $p['started_at'] + $p['minutes'] * 60 - $now);
			}
		}
		$out = [];
		foreach ($points as $p) {
			if ($p['state'] === 'open') {
				$out[$p['id']] = $t;
				$t += $p['minutes'] * 60;
			}
		}
		return $out;
	}
}
