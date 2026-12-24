<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Service;

/**
 * A browser writes a film without knowing how it ends: no length and no table of where things are, so nobody could jump in it.
 * This reads the parts once, and then gives a new beginning and an end that make up for it. The pictures themselves are not touched.
 */
class Webm {
	private const CLUSTER = "\x1F\x43\xB6\x75";
	private const HEAD_MOST = 1 << 20;
	private const OPEN_MOST = 48 << 20;

	private string $head = '';
	private string $tail = '';
	private string $open = '';
	private int $seen = 0;
	private int $first = -1;
	/** Where the cluster begins of which `open` is what has come so far. */
	private int $openAt = 0;
	private int $track = 1;
	/** @var list<array{0:int,1:int}> where a cluster begins, and its time */
	private array $marks = [];
	/** @var list<int> clusters that begin with a whole picture; one can only jump to those */
	private array $keys = [];
	/** @var array<int,string> lengths the browser left open, and what they are */
	private array $sizes = [];

	/** The next part of the film, in order. */
	public function read(string $data): void {
		if ($this->first < 0) {
			$this->head .= strlen($this->head) > self::OPEN_MOST ? '' : $data;
		} else {
			$this->open .= strlen($this->open) > self::OPEN_MOST ? '' : $data;
		}
		$this->look($this->tail . $data, $this->seen - strlen($this->tail), false);
		$this->seen += strlen($data);
		$this->tail = substr($this->tail . $data, -24);
	}

	private function look(string $buf, int $base, bool $last): void {
		for ($p = 0; ($p = strpos($buf, self::CLUSTER, $p)) !== false; $p += 4) {
			$at = $base + $p;
			if ($this->marks && $at <= $this->marks[count($this->marks) - 1][0]) {
				continue; // seen already with the part before
			}
			if (strlen($buf) - $p < 24 && !$last) {
				return; // its time comes with the next part
			}
			$size = self::vint($buf, $p + 4);
			if ($size === null || ($buf[$p + 4 + $size[1]] ?? '') !== "\xE7") {
				continue; // looked like one by chance
			}
			$t = self::vint($buf, $p + 5 + $size[1]);
			if ($t === null || $t[0] < 1 || $t[0] > 8) {
				continue;
			}
			$time = self::number(substr($buf, $p + 5 + $size[1] + $t[1], $t[0]));
			if ($this->marks && ($time < $this->marks[count($this->marks) - 1][1] || $time > $this->marks[count($this->marks) - 1][1] + 3600000)) {
				continue;
			}
			if ($this->first < 0) {
				$this->first = $at;
				$this->open = substr($this->head, $at);
				$this->head = substr($this->head, 0, $at);
				$tracks = strrpos($this->head, "\x16\x54\xAE\x6B");
				$this->track = $tracks === false ? 1 : $this->video(substr($this->head, $tracks));
			} else {
				$this->shut($at - $this->openAt);
				$this->open = substr($buf, $p); // from here on this is the last one
			}
			$this->openAt = $at;
			$this->marks[] = [$at, $time];
		}
	}

	/** A cluster is complete: how long is it, and does it begin with a picture that stands by itself? */
	private function shut(int $length): void {
		if ($length > strlen($this->open)) {
			return;
		}
		$n = count($this->marks) - 1;
		$top = self::element($this->open, 0);
		if ($top['size'] < 0 && $top['at'] === 12) {
			$this->sizes[$this->openAt + 4] = self::long($length - 12);
		}
		for ($p = $top['at']; $p < $length && ($e = self::element($this->open, $p)) !== null && $e['size'] >= 0; $p = $e['at'] + $e['size']) {
			$in = $e['id'] === "\xA0" ? self::element($this->open, $e['at']) : null;
			$at = $e['id'] === "\xA3" ? $e['at'] : ($in !== null && $in['id'] === "\xA1" ? $in['at'] : 0);
			$track = $at ? self::vint($this->open, $at) : null;
			if ($track !== null && $track[0] === $this->track) {
				// In a group a picture that needs no other one is one that names none.
				if ($in !== null ? !str_contains(substr($this->open, $in['at'] + $in['size'], $e['at'] + $e['size'] - $in['at'] - $in['size']), "\xFB") : (ord($this->open[$at + $track[1] + 2] ?? "\0") & 0x80) !== 0) {
					$this->keys[] = $n;
				}
				return;
			}
		}
	}

	/** @return array{head:string,from:int,to:int,end:string,sizes:array<int,string>,seconds:float}|null what to write before and after the bytes from..to; null when it is not a film as we know it */
	public function plan(): ?array {
		$this->look($this->tail, $this->seen - strlen($this->tail), true);
		if ($this->first < 0 || strlen($this->head) > self::HEAD_MOST || strlen($this->open) > self::OPEN_MOST) {
			return null;
		}
		$ebml = self::element($this->head, 0);
		if ($ebml === null || $ebml['id'] !== "\x1A\x45\xDF\xA3") {
			return null;
		}
		$p = $ebml['at'] + $ebml['size'];
		if (substr($this->head, $p, 4) !== "\x18\x53\x80\x67") {
			return null;
		}
		$size = self::vint($this->head, $p + 4);
		if ($size === null) {
			return null;
		}
		$start = substr($this->head, 0, $p);
		$p += 4 + $size[1];
		$info = $tracks = $rest = '';
		$scale = 1000000;
		while (($e = self::element($this->head, $p)) !== null && $e['size'] >= 0) {
			$whole = substr($this->head, $p, $e['at'] - $p + $e['size']);
			$p = $e['at'] + $e['size'];
			if ($e['id'] === "\x15\x49\xA9\x66") {
				for ($q = $e['at']; $q < $p && ($i = self::element($this->head, $q)) !== null && $i['size'] >= 0; $q = $i['at'] + $i['size']) {
					if ($i['id'] === "\x2A\xD7\xB1") {
						$scale = max(1, self::number(substr($this->head, $i['at'], $i['size'])));
					}
					if ($i['id'] !== "\x44\x89") {
						$info .= substr($this->head, $q, $i['at'] - $q + $i['size']);
					}
				}
			} elseif ($e['id'] === "\x16\x54\xAE\x6B") {
				$tracks = $whole;
			} elseif (!in_array($e['id'], ["\x11\x4D\x9B\x74", "\xEC", "\x1C\x53\xBB\x6B", "\xBF"], true)) {
				$rest .= $whole;
			}
		}
		if ($tracks === '' || $info === '') {
			return null;
		}
		// The recorder may have gone in the middle of a picture: what is not whole is left out.
		[$cut, $until] = $this->ending();
		$to = $this->openAt + $cut;
		$this->shut($cut);
		$info .= "\x44\x89\x88" . pack('E', (float)$until);
		$info = "\x15\x49\xA9\x66" . self::long(strlen($info)) . $info;
		$seek = fn (string $id, int $at): string => "\x4D\xBB\x92\x53\xAB\x84" . $id . "\x53\xAC\x88" . pack('J', $at);
		$table = 12 + 3 * 21; // how long the table of contents at the beginning is
		$lead = $table + strlen($info) + strlen($tracks) + strlen($rest);
		$cues = '';
		foreach (array_map(fn ($n) => $this->marks[$n], $this->keys ?: [0]) as [$at, $time]) {
			$cues .= "\xBB\x9C\xB3\x88" . pack('J', $time) . "\xB7\x90\xF7\x84" . pack('N', $this->track) . "\xF1\x88" . pack('J', $lead + $at - $this->first);
		}
		$cues = "\x1C\x53\xBB\x6B" . self::long(strlen($cues)) . $cues;
		$contents = "\x11\x4D\x9B\x74" . self::long(63) . $seek("\x15\x49\xA9\x66", $table) . $seek("\x16\x54\xAE\x6B", $table + strlen($info)) . $seek("\x1C\x53\xBB\x6B", $lead + $to - $this->first);
		return ['head' => $start . "\x18\x53\x80\x67" . self::long($lead + $to - $this->first + strlen($cues)) . $contents . $info . $tracks . $rest,
			'from' => $this->first, 'to' => $to, 'end' => $cues, 'sizes' => $this->sizes, 'seconds' => $until * $scale / 1e9];
	}

	/** @return array{0:int,1:int} how much of the last cluster is whole, and the time of its last picture or sound */
	private function ending(): array {
		$top = self::element($this->open, 0);
		$base = $until = $this->marks[count($this->marks) - 1][1];
		$p = $top['at'];
		while (($e = self::element($this->open, $p)) !== null && $e['size'] >= 0 && $e['at'] + $e['size'] <= strlen($this->open)) {
			$block = $e['id'] === "\xA3" ? $e['at'] : null;
			if ($e['id'] === "\xA0" && ($b = self::element($this->open, $e['at'])) !== null && $b['id'] === "\xA1") {
				$block = $b['at'];
			}
			if ($block !== null && ($track = self::vint($this->open, $block)) !== null) {
				$rel = self::number(substr($this->open, $block + $track[1], 2));
				$until = max($until, $base + ($rel > 0x7FFF ? $rel - 0x10000 : $rel));
			}
			$p = $e['at'] + $e['size'];
		}
		return [$p, $until];
	}

	/** Which track holds the picture. */
	private function video(string $tracks): int {
		$all = self::element($tracks, 0);
		for ($p = $all['at']; ($e = self::element($tracks, $p)) !== null && $e['size'] >= 0; $p = $e['at'] + $e['size']) {
			$no = $kind = 0;
			for ($q = $e['at']; $q < $e['at'] + $e['size'] && ($i = self::element($tracks, $q)) !== null && $i['size'] >= 0; $q = $i['at'] + $i['size']) {
				$no = $i['id'] === "\xD7" ? self::number(substr($tracks, $i['at'], $i['size'])) : $no;
				$kind = $i['id'] === "\x83" ? self::number(substr($tracks, $i['at'], $i['size'])) : $kind;
			}
			if ($kind === 1) {
				return $no;
			}
		}
		return 1;
	}

	/** @return array{id:string,at:int,size:int}|null `at` is where its content begins, size -1 means until the end */
	private static function element(string $s, int $p): ?array {
		if ($p >= strlen($s)) {
			return null;
		}
		$b = ord($s[$p]);
		$len = $b >= 0x80 ? 1 : ($b >= 0x40 ? 2 : ($b >= 0x20 ? 3 : ($b >= 0x10 ? 4 : 0)));
		$size = $len > 0 ? self::vint($s, $p + $len) : null;
		return $size === null ? null : ['id' => substr($s, $p, $len), 'at' => $p + $len + $size[1], 'size' => $size[0]];
	}

	/** @return array{0:int,1:int}|null the number and how many bytes it took */
	private static function vint(string $s, int $p): ?array {
		if ($p >= strlen($s) || ($b = ord($s[$p])) === 0) {
			return null;
		}
		$len = 1;
		while (!($b & (0x80 >> ($len - 1)))) {
			$len++;
		}
		if ($p + $len > strlen($s)) {
			return null;
		}
		$v = $b & (0xFF >> $len);
		$open = $v === (0xFF >> $len);
		for ($i = 1; $i < $len; $i++) {
			$c = ord($s[$p + $i]);
			$open = $open && $c === 0xFF;
			$v = ($v << 8) | $c;
		}
		return [$open ? -1 : $v, $len];
	}

	private static function number(string $s): int {
		$v = 0;
		for ($i = 0; $i < strlen($s); $i++) {
			$v = ($v << 8) | ord($s[$i]);
		}
		return $v;
	}

	/** A length that always takes eight bytes. */
	private static function long(int $n): string {
		return pack('J', $n | (1 << 56));
	}
}
