<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Service;

use OCA\RoundTable\Exception\Refused;
use Psr\Log\LoggerInterface;

/**
 * Somebody who is not at the table leaves a raven there. It listens for their name, for words they chose, for their topics and for decisions,
 * and flies to them with the very sentence. Everybody at the table sees it sitting there.
 */
class RavenService {
	public const NAME = 1;
	public const TOPIC = 2;
	public const DECISION = 4;
	private const REST = 45;
	private const KEEP = 12;

	public function __construct(
		private Db $db,
		private RoomService $rooms,
		private Notifier $notifier,
		private CastService $cast,
		private LoggerInterface $logger,
	) {
	}

	/** What a raven does must never get in the way of the meeting itself. */
	private function calmly(callable $do): void {
		try {
			$do();
		} catch (\Throwable $e) {
			$this->logger->warning('Round Table: a raven could not fly', ['app' => 'roundtable', 'exception' => $e]);
		}
	}

	/** An audience hears a livestream like everybody else, but nothing from behind the curtain, and has no say on stage. */
	private function speaks(array $room, string $uid): bool {
		return !$this->cast->on($room) || isset($this->cast->hosts($room)[$uid]);
	}

	public function send(array $room, Actor $me, bool $name, bool $topic, bool $decision, string $words): void {
		if (!$this->speaks($room, (string)$me->uid)) {
			throw new Refused('audience', 403);
		}
		$list = [];
		foreach (explode(',', RoomService::clean($words, 240)) as $w) {
			if (mb_strlen(self::plain($w)) >= 2) {
				$list[] = trim($w);
			}
		}
		$words = mb_substr(implode(', ', array_slice(array_unique($list), 0, 8)), 0, 240);
		$flags = ($name ? self::NAME : 0) | ($topic ? self::TOPIC : 0) | ($decision ? self::DECISION : 0);
		if ($flags === 0 && $words === '') {
			throw new Refused('raven_what', 400);
		}
		$row = ['flags' => $flags, 'words' => $words, 'sent_at' => time(), 'home_at' => 0, 'rang_at' => 0];
		if (!$this->db->insertNew('rtv_ravens', $row + ['room_id' => $room['id'], 'uid' => (string)$me->uid, 'news' => '[]'])) {
			$this->db->update('rtv_ravens', ['news' => '[]'], ['room_id' => $room['id'], 'uid' => (string)$me->uid, 'home_at' => ['>', 0]]); // what an earlier one told is over
			$this->db->update('rtv_ravens', $row, ['room_id' => $room['id'], 'uid' => (string)$me->uid]);
		}
		$this->notifier->withdraw($room, 'room', '', (string)$me->uid); // whoever sends a raven has answered the ringing
		$this->db->bump($room['id']);
	}

	/** Called back by its owner, or sent out of the room by whoever runs the meeting. */
	public function away(array $room, string $uid): void {
		if ($this->db->delete('rtv_ravens', ['room_id' => $room['id'], 'uid' => $uid]) > 0) {
			$this->notifier->withdraw($room, 'raven', '', $uid);
			$this->db->bump($room['id']);
		}
	}

	/** The person sits down: the raven has done its work. */
	public function home(array $room, string $uid): void {
		if ($this->db->update('rtv_ravens', ['home_at' => time()], ['room_id' => $room['id'], 'uid' => $uid, 'home_at' => 0]) > 0) {
			$this->notifier->withdraw($room, 'raven', '', $uid);
		}
	}

	/** The call is over. What a raven brought waits for its owner; one that waits for a meeting still to come stays. */
	public function over(array $room): void {
		$this->calmly(function () use ($room): void {
			$now = time();
			foreach ($this->db->all('rtv_ravens', ['room_id' => $room['id']]) as $r) {
				if ($r['home_at'] === 0 && (string)$r['news'] !== '' && $r['news'] !== '[]') {
					$this->db->update('rtv_ravens', ['home_at' => $now], ['id' => $r['id'], 'home_at' => 0]);
				} elseif ($r['home_at'] > 0 || max($room['planned_end'] ?? 0, $room['ends_at'] ?? 0) <= $now) {
					$this->notifier->withdraw($room, 'raven', '', $r['uid']);
					$this->db->delete('rtv_ravens', ['id' => $r['id']]);
				}
			}
		});
	}

	/** A few words carried back to the table. */
	public function say(array $room, Actor $me, string $text): void {
		$text = RoomService::clean($text, 300);
		if ($text === '' || !$this->speaks($room, (string)$me->uid) || $this->db->one('rtv_ravens', ['room_id' => $room['id'], 'uid' => (string)$me->uid, 'home_at' => 0]) === null) {
			throw new Refused('not_now', 409);
		}
		$this->rooms->post($room, $me, 'text', $text, ['raven' => true]);
		$this->notifier->withdraw($room, 'raven', '', (string)$me->uid);
		$this->db->bump($room['id'], true);
	}

	/** @return list<array> those listening right now, for people who are still members and not at the table themselves */
	private function out(array $room, string $but = ''): array {
		$all = $this->db->all('rtv_ravens', ['room_id' => $room['id'], 'home_at' => 0]);
		if (!$all) {
			return [];
		}
		$members = $this->rooms->memberIds($room);
		$here = array_column(array_filter($this->rooms->sessions($room), fn ($s) => $s['in_call'] === 1), 'actor');
		$hosts = $this->cast->on($room) && !$this->cast->live($room) ? $this->cast->hosts($room) : null;
		return array_values(array_filter($all, fn ($r) => $r['uid'] !== $but && in_array($r['uid'], $members, true) && !in_array($r['uid'], $here, true) && ($hosts === null || isset($hosts[$r['uid']]))));
	}

	/** A sentence was spoken and written down. */
	public function hear(array $line, string $text): void {
		$this->calmly(fn () => $this->listen($line, $text));
	}

	private function listen(array $line, string $text): void {
		$room = $this->db->one('rtv_rooms', ['id' => $line['room_id']]);
		if ($room === null || $text === '' || $this->db->one('rtv_calls', ['id' => $line['call_id'], 'ended_at' => 0]) === null) {
			return;
		}
		// Recognition may take its time: what was said before a raven was sent, its owner has heard.
		$ravens = array_filter($this->out($room, $line['actor']), fn ($r) => $r['sent_at'] <= $line['at'] + $line['seconds']);
		if (!$ravens) {
			return;
		}
		$firsts = [];
		foreach ($this->rooms->memberIds($room) as $id) {
			$firsts[$id] = array_slice(self::names($this->rooms->name($id)), 0, 1)[0] ?? '';
		}
		foreach ($ravens as $r) {
			$others = array_values(array_diff_key($firsts, [$r['uid'] => 1]));
			$hit = $r['flags'] & self::NAME ? self::called($text, $this->rooms->name($r['uid']), $others) : '';
			$kind = 'name';
			if ($hit === '') {
				$kind = 'word';
				$hit = self::about($text, (string)$r['words']);
			}
			if ($hit !== '') {
				$this->tell($room, $r, $kind, $hit, $line['actor_name'], self::around($text, $hit));
			}
		}
	}

	public function decided(array $room, string $actor, string $actorName, string $body): void {
		$this->calmly(function () use ($room, $actor, $actorName, $body): void {
			foreach ($this->out($room, $actor) as $r) {
				if ($r['flags'] & self::DECISION) {
					$this->tell($room, $r, 'decision', '', $actorName, $body);
				}
			}
		});
	}

	/** Topics that belong to somebody or for which they asked to be called. */
	public function topic(array $room, array $point): void {
		$this->calmly(function () use ($room, $point): void {
			$rung = array_column($this->db->all('rtv_stances', ['point_id' => $point['id'], 'call_me' => 1]), 'uid');
			foreach ($this->out($room) as $r) {
				if ($r['flags'] & self::TOPIC && ($point['owner'] === $r['uid'] || self::about($point['title'], (string)$r['words']) !== '')) {
					$this->tell($room, $r, 'topic', '', '', $point['title'], in_array($r['uid'], $rung, true)); // whoever asked to be called has just been called
				}
			}
		});
	}

	private function tell(array $room, array $r, string $kind, string $hit, string $by, string $text, bool $quiet = false): void {
		$now = time();
		$one = ['kind' => $kind, 'hit' => $hit, 'by' => $by, 'text' => mb_substr($text, 0, 280), 'at' => $now];
		$this->db->transaction(function () use ($r, $one): void {
			$this->db->update('rtv_ravens', ['turn' => random_int(1, 2000000000)], ['id' => $r['id']]); // one after the other
			$news = json_decode((string)($this->db->one('rtv_ravens', ['id' => $r['id']])['news'] ?? ''), true) ?: [];
			$this->db->update('rtv_ravens', ['news' => json_encode(array_slice([...$news, $one], -self::KEEP), JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)], ['id' => $r['id']]);
		});
		// It tells everything, but does not caw at every sentence.
		if (!$quiet && $this->db->update('rtv_ravens', ['rang_at' => $now], ['id' => $r['id'], 'rang_at' => ['<', $now - self::REST]]) === 1) {
			$this->notifier->withdraw($room, 'raven', '', $r['uid']);
			$this->notifier->send([$r['uid']], 'raven', $room, ['kind' => $kind, 'hit' => $hit, 'byName' => $by, 'text' => $one['text']], 'raven');
		}
		$this->db->bump($room['id']);
	}

	/** @return list<array{uid:string,name:string,at:int,rang:int}> what the table sees */
	public function view(array $room): array {
		return array_map(fn ($r) => ['uid' => $r['uid'], 'name' => $this->rooms->name($r['uid']), 'at' => $r['sent_at'], 'rang' => $r['rang_at']], $this->out($room));
	}

	/** @return array<string,mixed>|null my own, with what it has heard */
	public function own(array $room, Actor $me): ?array {
		$r = $me->isMember() ? $this->db->one('rtv_ravens', ['room_id' => $room['id'], 'uid' => (string)$me->uid]) : null;
		if ($r === null || ($r['home_at'] > 0 && $r['home_at'] < time() - 172800) || (!$this->cast->live($room) && !$this->speaks($room, (string)$me->uid))) {
			return null;
		}
		return ['out' => $r['home_at'] === 0, 'name' => ($r['flags'] & self::NAME) > 0, 'topic' => ($r['flags'] & self::TOPIC) > 0, 'decision' => ($r['flags'] & self::DECISION) > 0,
			'words' => (string)$r['words'], 'at' => $r['sent_at'], 'news' => json_decode((string)$r['news'], true) ?: []];
	}

	// ------------------------------------------------------------- listening

	/** Small letters, no accents, only single spaces. */
	public static function plain(string $s): string {
		$s = mb_strtolower($s);
		$s = strtr($s, ['ß' => 'ss', 'ä' => 'a', 'ö' => 'o', 'ü' => 'u', 'à' => 'a', 'á' => 'a', 'â' => 'a', 'ã' => 'a', 'å' => 'a', 'è' => 'e', 'é' => 'e', 'ê' => 'e', 'ë' => 'e', 'ì' => 'i', 'í' => 'i', 'î' => 'i', 'ï' => 'i',
			'ò' => 'o', 'ó' => 'o', 'ô' => 'o', 'õ' => 'o', 'ø' => 'o', 'ù' => 'u', 'ú' => 'u', 'û' => 'u', 'ç' => 'c', 'ñ' => 'n']);
		return trim(preg_replace('/[^\p{L}\p{N}]+/u', ' ', $s) ?? '');
	}

	private const PARTICLES = ['von', 'vom', 'zum', 'zur', 'der', 'den', 'dem', 'des', 'van', 'ten', 'ter', 'del', 'della', 'delle', 'dello', 'degli', 'dei', 'dal', 'dalla', 'dos', 'das', 'las', 'los', 'the', 'and', 'und', 'bin', 'ibn', 'prof', 'professor', 'dott', 'dottor', 'mag', 'ing', 'dipl', 'herr', 'frau', 'mrs', 'miss', 'sir', 'jun', 'sen', 'admin', 'user', 'gmbh'];

	/** @return list<string> what one is called by: the first name and the last part of the family name */
	private static function names(string $name): array {
		$all = array_values(array_filter(explode(' ', self::plain(preg_replace('/[@(].*$/u', '', $name) ?? '')), fn ($x) => mb_strlen($x) >= 3 && !in_array($x, self::PARTICLES, true)));
		return array_values(array_unique(array_filter([$all[0] ?? '', $all ? end($all) : ''])));
	}

	/** Speech recognition seldom spells a name right: one wrong letter in a longer one still counts, unless somebody else here is called that. */
	public static function called(string $text, string $name, array $others = []): string {
		$names = self::names($name);
		foreach (explode(' ', self::plain($text)) as $w) {
			foreach ($names as $i => $n) {
				if ($w === $n || $w === $n . 's') {
					return $w;
				}
				if ($i === 0 && strlen($n) >= 5 && strlen($w) >= 4 && $w[0] === $n[0] && !in_array($w, $others, true) && levenshtein($w, $n) === 1 && $w !== $n . 'e' && $w !== $n . 'n') {
					return $w;
				}
			}
		}
		return '';
	}

	/** The first of the chosen words that is spoken of. "budget" is also in "budgets", but "art" is not in "article". */
	public static function about(string $text, string $words): string {
		$t = ' ' . self::plain($text) . ' ';
		foreach (explode(',', $words) as $w) {
			$p = self::plain($w);
			if ($p !== '' && preg_match('/ ' . preg_quote($p, '/') . (mb_strlen($p) >= 5 ? '\p{L}{0,3}' : '') . ' /u', $t)) {
				return trim($w);
			}
		}
		return '';
	}

	/** The sentence with the word in it, not a whole speech. */
	private static function around(string $text, string $hit): string {
		$plain = self::plain($hit);
		foreach (preg_split('/(?<=[.!?…])\s+/u', $text, -1, PREG_SPLIT_NO_EMPTY) ?: [] as $s) {
			if (str_contains(self::plain($s), $plain)) {
				return $s;
			}
		}
		return $text;
	}
}
