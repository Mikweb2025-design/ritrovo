<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Service;

use OCP\Files\File;
use OCP\Files\Folder;
use OCP\Files\IRootFolder;
use OCP\IConfig;
use OCP\IDateTimeFormatter;
use OCP\IL10N;
use OCP\IUserManager;
use OCP\IUserSession;
use OCP\Lock\ILockingProvider;
use OCP\Lock\LockedException;
use OCP\L10N\IFactory;
use OCP\Mail\IMailer;
use Psr\Log\LoggerInterface;

/** Minutes written from what people marked during the call. Nothing is guessed. */
class MinutesService {
	/** Instead of the number of a file: it could not be written, the background job tries again. */
	public const FAILED = -2;

	public function __construct(
		private Db $db,
		private RoomService $rooms,
		private IRootFolder $root,
		private IFactory $l10n,
		private IConfig $config,
		private IDateTimeFormatter $dates,
		private IMailer $mailer,
		private IUserManager $users,
		private IUserSession $session,
		private LoggerInterface $logger,
	) {
	}

	/** Files belong to one person even when somebody else's click causes them; other apps look at who is active. */
	public function as(string $uid, callable $fn): mixed {
		$before = $this->session->getUser();
		if ($before?->getUID() === $uid) {
			return $fn();
		}
		$this->session->setVolatileActiveUser($this->users->get($uid));
		try {
			return $fn();
		} finally {
			$this->session->setVolatileActiveUser($before);
		}
	}

	private function line(string $s): string {
		return trim(preg_replace('/\s+/u', ' ', $s) ?? '');
	}

	public function zone(string $uid): \DateTimeZone {
		try {
			return new \DateTimeZone($this->config->getUserValue($uid, 'core', 'timezone', '') ?: $this->config->getSystemValueString('default_timezone', 'UTC'));
		} catch (\Throwable) {
			return new \DateTimeZone('UTC');
		}
	}

	/** @return array{title:string,intro:list<string>,sections:list<array{title:string,items:list<string>}>} */
	public function build(array $room, ?array $call, string $forUid): array {
		$user = $this->users->get($forUid);
		$l = $this->l10n->get('roundtable', $user ? $this->l10n->getUserLanguage($user) : null);
		$zone = $this->zone($forUid);
		$moments = $this->db->all('rtv_moments', ['room_id' => $room['id'], 'call_id' => $call['id'] ?? 0]);
		// What an earlier call dealt with is not part of this one.
		$points = array_values(array_filter($this->db->all('rtv_points', ['room_id' => $room['id']], 'ord'), fn ($p) => $p['state'] !== 'done' || !$call || self::discussed($p, $call)));
		$label = ['decision' => $l->t('Decision'), 'task' => $l->t('Task'), 'question' => $l->t('Open question'), 'note' => $l->t('Note')];
		$seals = RiteService::seals($this->db, $moments);
		$text = function (array $m) use ($label, $seals, $l): string {
			$s = $label[$m['kind']] . ': ' . $this->line($m['body']);
			if ($m['assignee'] !== '') {
				$s .= ' → ' . $this->rooms->name($m['assignee']);
			}
			$s .= $m['due'] !== '' ? ' (' . $m['due'] . ')' : '';
			return $s . $this->sealed($seals[$m['id']] ?? [], $l);
		};
		$intro = [];
		if ($call) {
			$intro[] = $this->dates->formatDateTime($call['started_at'], 'long', 'short', $zone, $l) . ' · '
				. $l->n('%n minute', '%n minutes', max(1, (int)round((($call['ended_at'] ?: time()) - $call['started_at']) / 60)));
			$intro[] = $l->t('Present: %s', [implode(', ', array_map(fn ($n) => $this->line((string)$n), json_decode($call['people'], true) ?: []))]);
		}
		if ((string)($call['grail'] ?? '') !== '') {
			$intro[] = $l->t('Goal: %s', [$this->line($call['grail'])]) . ' · ' . ($call['grail_won'] > 0 ? $l->t('reached') : $l->t('not reached yet'));
		}
		if ($room['saved_min'] > 0) {
			$intro[] = $l->n('%n minute given back before the meeting', '%n minutes given back before the meeting', $room['saved_min']);
		}
		$written = json_decode((string)($call['summary'] ?? ''), true);
		if (is_array($written) && isset($written['topics'])) {
			return ['title' => $this->line($room['name']), 'intro' => $intro, 'sections' => $this->protocol($room, $call, $written, $moments, $points, $l)];
		}
		$sections = [];
		$seen = [];
		foreach ($points as $p) {
			$items = [];
			foreach ($moments as $m) {
				if ($m['point_id'] === $p['id']) {
					$items[] = $text($m);
					$seen[$m['id']] = true;
				}
			}
			if ($p['state'] === 'settled') {
				$items[] = $l->t('Agreed by everyone before the meeting');
				foreach ($this->db->all('rtv_stances', ['point_id' => $p['id']]) as $s) {
					if ($s['remark'] !== '') {
						$items[] = $this->rooms->name($s['uid']) . ': ' . $this->line($s['remark']);
					}
				}
			} elseif ($p['state'] === 'open') {
				$items[] = $l->t('Not discussed');
			} elseif ($p['spent'] > 0) {
				array_unshift($items, $l->t('%1$s of %2$s planned minutes', [max(1, (int)round($p['spent'] / 60)), $p['minutes']]));
			}
			$sections[] = ['title' => $this->line($p['title']), 'items' => $items ?: [$l->t('Discussed')]];
		}
		$rest = array_values(array_map($text, array_filter($moments, fn ($m) => !isset($seen[$m['id']]))));
		if ($rest) {
			$sections[] = ['title' => $points ? $l->t('Also noted') : $l->t('Noted'), 'items' => $rest];
		}
		foreach ($this->db->all('rtv_rounds', ['room_id' => $room['id'], 'call_id' => $call['id'] ?? 0, 'state' => 'revealed']) as $r) {
			$sections[] = ['title' => ($r['sky'] === 1 ? $l->t('Lanterns: %s', [$this->line($r['question'])]) : $l->t('Silent round: %s', [$this->line($r['question'])])),
				'items' => array_map(fn ($a) => $this->line($a['actor_name']) . ': ' . $this->line($a['body']), $this->db->all('rtv_answers', ['round_id' => $r['id']]))];
		}
		array_push($sections, ...$this->jousts($room, $call, $l), ...$this->trials($room, $call, $l));
		if (($call['summary'] ?? '') !== '') {
			$sections[] = ['title' => $l->t('Summary, written by a machine from the transcript'), 'items' => array_values(array_filter(array_map(fn ($x) => $this->line(ltrim($x, " -*•#\t")), explode("\n", $call['summary']))))];
		}
		return ['title' => $this->line($room['name']), 'intro' => $intro, 'sections' => $sections];
	}

	/** Minutes written from what was said, together with what the people wrote down themselves. */
	private function protocol(array $room, array $call, array $written, array $moments, array $points, IL10N $l): array {
		$sections = [];
		foreach ($written['topics'] as $t) {
			$sections[] = ['title' => $this->line($t['title']), 'items' => array_merge(array_map(fn ($x) => $this->line($x), $t['points']), $t['result'] !== '' ? [$l->t('Result: %s', [$this->line($t['result'])])] : [])];
		}
		foreach ($points as $p) {
			if ($p['state'] === 'settled') {
				$sections[] = ['title' => $this->line($p['title']), 'items' => [$l->t('Agreed by everyone before the meeting')]];
			}
		}
		$seals = RiteService::seals($this->db, $moments);
		$of = function (string $kind, string $sign = '') use ($moments, $seals, $l): array {
			return array_values(array_map(fn ($m) => $sign . $this->line($m['body']) . ($m['assignee'] !== '' ? ' → ' . $this->rooms->name($m['assignee']) : '') . ($m['due'] !== '' ? ' (' . $m['due'] . ')' : '') . $this->sealed($seals[$m['id']] ?? [], $l), array_filter($moments, fn ($m) => $m['kind'] === $kind)));
		};
		if ($d = $of('decision')) {
			$sections[] = ['title' => $l->t('Decisions'), 'items' => $d];
		}
		$sections[] = ['title' => $l->t('To do'), 'items' => $of('task', '[ ] ') ?: [$l->t('Nothing is left to do.')]];
		$open = array_merge($of('question'), array_map(fn ($p) => $l->t('Not discussed: %s', [$this->line($p['title'])]), array_values(array_filter($points, fn ($p) => $p['state'] === 'open'))));
		if ($open) {
			$sections[] = ['title' => $l->t('Still open'), 'items' => $open];
		}
		if ($n = $of('note')) {
			$sections[] = ['title' => $l->t('Also noted'), 'items' => $n];
		}
		foreach ($this->db->all('rtv_rounds', ['room_id' => $room['id'], 'call_id' => $call['id'], 'state' => 'revealed']) as $r) {
			$sections[] = ['title' => ($r['sky'] === 1 ? $l->t('Lanterns: %s', [$this->line($r['question'])]) : $l->t('Silent round: %s', [$this->line($r['question'])])),
				'items' => array_map(fn ($a) => $this->line($a['actor_name']) . ': ' . $this->line($a['body']), $this->db->all('rtv_answers', ['round_id' => $r['id']]))];
		}
		if (($written['next'] ?? '') !== '') {
			$sections[] = ['title' => $l->t('What comes next'), 'items' => [$this->line($written['next'])]];
		}
		array_push($sections, ...$this->jousts($room, $call, $l), ...$this->trials($room, $call, $l));
		return $sections;
	}

	/** Whether a topic was on the table in this very call. Rooms are used again and again, their old topics stay. */
	public static function discussed(array $p, array $call): bool {
		return $p['state'] === 'active' || ($p['state'] === 'done' && $p['started_at'] + $p['spent'] >= $call['started_at'] && ($call['ended_at'] === 0 || $p['started_at'] <= $call['ended_at']));
	}

	/** @param list<string> $names */
	private function sealed(array $names, IL10N $l): string {
		return $names ? ' · ' . $l->t('sealed by %s', [implode(', ', array_map($this->line(...), $names))]) : '';
	}

	public function markdown(array $m): string {
		$out = '# ' . $m['title'] . "\n\n" . implode("\n\n", $m['intro']) . "\n";
		foreach ($m['sections'] as $s) {
			$out .= "\n## " . $s['title'] . "\n\n" . implode("\n", array_map(fn ($i) => '- ' . $i, $s['items'])) . "\n";
		}
		return $out;
	}

	/** Saves the minutes in the files of the member who started the call. @return array{fileId:int,uid:string,name:string,mime:string,size:int}|null */
	public function store(array $room, array $call): ?array {
		$noted = $this->db->count('rtv_moments', ['room_id' => $room['id'], 'call_id' => $call['id']])
			+ $this->db->count('rtv_rounds', ['room_id' => $room['id'], 'call_id' => $call['id']]) + $this->db->count('rtv_jousts', ['room_id' => $room['id'], 'call_id' => $call['id'], 'state' => 'done']) + count($this->trials($room, $call, $this->l10n->get('roundtable')))
			+ count(array_filter($this->db->all('rtv_points', ['room_id' => $room['id'], 'state' => 'done']), fn ($p) => self::discussed($p, $call))) + (($call['summary'] ?? '') !== '' ? 1 : 0) + ((string)($call['grail'] ?? '') !== '' ? 1 : 0);
		if ($noted === 0) {
			return null;
		}
		$members = $this->rooms->memberIds($room);
		$uid = in_array($call['starter'], $members, true) ? $call['starter'] : $room['owner'];
		try {
			foreach ($call['minutes_file'] > 0 ? $this->root->getUserFolder($uid)->getById($call['minutes_file']) : [] as $f) {
				if ($f instanceof File && $f->isUpdateable()) {
					$this->patient(fn () => $this->as($uid, fn () => $f->putContent($this->markdown($this->build($room, $call, $uid)))));
					return null;
				}
			}
			$l = $this->l10n->get('roundtable', $this->l10n->getUserLanguage($this->users->get($uid)));
			$folder = $this->folder($uid, $room['name']);
			$when = (new \DateTimeImmutable('@' . $call['started_at']))->setTimezone($this->zone($uid))->format('Y-m-d H.i');
			$name = $folder->getNonExistingName($when . ' ' . $l->t('Meeting notes') . '.md');
			$body = $this->markdown($this->build($room, $call, $uid));
			$file = $this->as($uid, fn () => $this->free($folder)->newFile($name, $body));
			return ['fileId' => $file->getId(), 'uid' => $uid, 'name' => $name, 'mime' => 'text/markdown', 'size' => strlen($body)];
		} catch (\Throwable $e) {
			$this->logger->warning('Round Table could not save the minutes', ['app' => 'roundtable', 'exception' => $e]);
			$this->db->update('rtv_calls', ['minutes_file' => self::FAILED], ['id' => $call['id'], 'minutes_file' => 0]);
			return null;
		}
	}

	/** @param list<array> $lines @return array{fileId:int,uid:string,name:string,mime:string,size:int}|null */
	/** Somebody corrected a sentence after the file was written. */
	public function rewriteTranscript(array $room, array $call, array $lines): void {
		$this->storeTranscript($room, $call, $lines, $call['transcript_file']);
	}

	public function storeTranscript(array $room, array $call, array $lines, int $into = 0): ?array {
		if (!$lines) {
			return null;
		}
		$members = $this->rooms->memberIds($room);
		$uid = in_array($call['starter'], $members, true) ? $call['starter'] : $room['owner'];
		try {
			$l = $this->l10n->get('roundtable', $this->l10n->getUserLanguage($this->users->get($uid)));
			$zone = $this->zone($uid);
			$clock = fn (int $t, string $f): string => (new \DateTimeImmutable('@' . $t))->setTimezone($zone)->format($f);
			$titles = array_column($this->db->all('rtv_points', ['room_id' => $room['id']]), 'title', 'id');
			$body = '# ' . $this->line($room['name']) . "\n\n" . $this->dates->formatDateTime($call['started_at'], 'long', 'short', $zone, $l) . "\n\n"
				. $l->t('Written down by speech recognition. It may contain mistakes.') . "\n";
			$blocks = [];
			$point = $who = null;
			foreach ($lines as $x) {
				if ($x['point_id'] !== $point) {
					$point = $x['point_id'];
					$who = null;
					if (isset($titles[$point])) {
						$blocks[] = '## ' . $this->line($titles[$point]);
					}
				}
				if ($x['actor'] === $who) {
					$blocks[count($blocks) - 1] .= ' ' . $this->line($x['body']);
				} else {
					$blocks[] = '**' . $clock($x['at'], 'H:i') . ' ' . $this->line($x['actor_name']) . ':** ' . $this->line($x['body']);
				}
				$who = $x['actor'];
			}
			$body .= "\n" . implode("\n\n", $blocks) . "\n";
			if ($into > 0) {
				foreach ($this->root->getUserFolder($uid)->getById($into) as $f) {
					if ($f instanceof File && $f->isUpdateable()) {
						$this->patient(fn () => $this->as($uid, fn () => $f->putContent($body)));
						break;
					}
				}
				return null;
			}
			$folder = $this->folder($uid, $room['name']);
			$name = $folder->getNonExistingName($clock($call['started_at'], 'Y-m-d H.i') . ' ' . $l->t('Transcript') . '.md');
			$file = $this->as($uid, fn () => $this->free($folder)->newFile($name, $body));
			return ['fileId' => $file->getId(), 'uid' => $uid, 'name' => $name, 'mime' => 'text/markdown', 'size' => strlen($body)];
		} catch (\Throwable $e) {
			$this->logger->warning('Round Table could not save the transcript', ['app' => 'roundtable', 'exception' => $e]);
			$this->db->update('rtv_calls', ['transcript_file' => self::FAILED], ['id' => $call['id'], 'transcript_file' => -1]);
			return null;
		}
	}

	/**
	 * Somebody else is writing at the same place for a moment, such as the transcript of the same call.
	 * That is no reason to lose what was to be kept.
	 */
	public function patient(callable $write): mixed {
		for ($i = 1; ; $i++) {
			try {
				return $write();
			} catch (LockedException $e) {
				if ($i >= 6) {
					throw $e;
				}
				usleep($i * 120000);
			}
		}
	}

	/**
	 * Waits until nobody holds the folder. Asked before writing: a write that is refused half way
	 * leaves locks of its own behind, and every further try of the same request would trip over them.
	 */
	public function free(Folder $f): Folder {
		$this->patient(fn () => $f->lock(ILockingProvider::LOCK_SHARED));
		$f->unlock(ILockingProvider::LOCK_SHARED);
		return $f;
	}

	public function folder(string $uid, string $roomName): Folder {
		return $this->patient(fn () => $this->make($uid, $roomName));
	}

	private function make(string $uid, string $roomName): Folder {
		$node = $this->root->getUserFolder($uid);
		$safe = trim(preg_replace('#[\\\\/:*?"<>|\x00-\x1F]+#u', ' ', $roomName) ?? '', " .");
		foreach (['Round Table', mb_strcut(mb_substr($safe !== '' ? $safe : 'Room', 0, 80), 0, 240)] as $part) {
			$next = $node->nodeExists($part) ? $node->get($part) : $node->newFolder($part);
			if (!$next instanceof Folder) {
				$next = $node->newFolder($node->getNonExistingName($part));
			}
			$node = $next;
		}
		return $node;
	}

	/** @return int number of mails sent */
	public function mail(array $room, ?array $call): int {
		$sent = 0;
		foreach ($this->rooms->memberIds($room) as $uid) {
			$user = $this->users->get($uid);
			$mail = $user?->isEnabled() ? $user->getEMailAddress() : null; // an account that was switched off gets nothing any more
			if (!$mail || !$this->mailer->validateMailAddress($mail)) {
				continue;
			}
			$l = $this->l10n->get('roundtable', $this->l10n->getUserLanguage($user));
			$m = $this->build($room, $call, $uid);
			$t = $this->mailer->createEMailTemplate('roundtable.minutes');
			$t->setSubject($l->t('Meeting notes: %s', [$m['title']]));
			$t->addHeader();
			$t->addHeading($m['title']);
			foreach ($m['intro'] as $i) {
				$t->addBodyText($i);
			}
			foreach ($m['sections'] as $s) {
				$t->addBodyText($s['title']);
				foreach ($s['items'] as $i) {
					$t->addBodyListItem(preg_replace('/^\[ \] /', '☐ ', $i), plainMetaInfo: false);
				}
			}
			$t->addBodyButton($l->t('Open the room'), $this->rooms->link($room));
			$t->addFooter();
			try {
				$msg = $this->mailer->createMessage();
				$msg->setTo([$mail => $user->getDisplayName()]);
				$msg->useTemplate($t);
				$msg->attach($this->mailer->createAttachment($this->markdown($m), 'minutes.md', 'text/markdown'));
				$this->mailer->send($msg);
				$sent++;
			} catch (\Throwable $e) {
				$this->logger->warning('Round Table could not send minutes', ['app' => 'roundtable', 'exception' => $e]);
			}
		}
		return $sent;
	}

	/** @return list<array{title:string,items:list<string>}> */
	private function jousts(array $room, ?array $call, IL10N $l): array {
		$out = [];
		foreach ($this->db->all('rtv_jousts', ['room_id' => $room['id'], 'call_id' => $call['id'] ?? 0, 'state' => 'done']) as $j) {
			$lances = $this->db->all('rtv_lances', ['joust_id' => $j['id']]);
			usort($lances, fn ($x, $y) => strcmp((string)$x['why'], (string)$y['why'])); // not in the order in which they were given
			$n = JoustService::count($lances);
			$sides = [$this->line((string)$j['side_a']), $this->line((string)$j['side_b'])];
			$items = [$n['winner'] === 0 ? $l->t('Undecided') : $l->t('Won: %s', [$sides[$n['winner'] - 1]])];
			foreach ($sides as $i => $side) {
				$items[] = $l->t('%1$s: %2$s votes, %3$s before the reasons were read', [$side, $n['after'][$i], $n['before'][$i]]);
				foreach ($lances as $x) {
					if ($x['before_side'] === $i + 1 && (string)$x['why'] !== '') {
						$items[] = $side . ' – ' . $this->line((string)$x['why']);
					}
				}
			}
			$out[] = ['title' => $l->t('Joust: %1$s or %2$s', $sides), 'items' => $items];
		}
		return $out;
	}

	/** What became of earlier promises, and what the black knight had to say. @return list<array{title:string,items:list<string>}> */
	private function trials(array $room, ?array $call, IL10N $l): array {
		if ($call === null) {
			return [];
		}
		$out = [];
		$items = [];
		foreach ($this->db->all('rtv_moments', ['room_id' => $room['id'], 'kind' => 'task', 'fate_at' => ['>', $call['started_at'] - 1]]) as $m) {
			if ($m['call_id'] === $call['id'] || ($call['ended_at'] > 0 && $m['fate_at'] > $call['ended_at'])) {
				continue;
			}
			$items[] = ($m['fate'] === 'done' ? '[x] ' : '[ ] ') . $this->line($m['body']) . ($m['assignee'] !== '' ? ' → ' . $this->rooms->name($m['assignee']) : '')
				. ($m['fate'] === 'dropped' ? ' – ' . $l->t('no longer needed') : ($m['fate'] === '' && $m['due'] !== '' ? ' (' . $m['due'] . ')' : ''));
		}
		if ($items) {
			$out[] = ['title' => $l->t('Promises from earlier'), 'items' => $items];
		}
		foreach (KnightService::done($this->db, $room['id'], $call['id']) as $k) {
			$out[] = ['title' => $l->t('Black knight: %s', [$this->line($k['body'])]), 'items' => array_map(fn ($b) => $this->line($b['text']) . ' – ' . ($b['state'] === 'stands' ? $l->t('still open') : $this->line($b['answer']) . ' (' . $this->line($b['by']) . ')'), $k['blows'])];
		}
		foreach (MirrorService::done($this->db, $room['id'], $call['id']) as $m) {
			$items = array_map(fn ($c) => ($c['what'] !== '' ? $this->line($c['what']) . ': ' : '') . ($c['right'] >= 0 ? $this->line($c['versions'][$c['right']]['says']) : $l->t('still open')), $m['cracks']);
			$out[] = ['title' => $l->t('Mirror: %s', [$this->line($m['body'])]), 'items' => $items ?: [$m['whole'] ? $l->t('Everybody means the same.') : $l->t('still open')]];
		}
		return $out;
	}
}
