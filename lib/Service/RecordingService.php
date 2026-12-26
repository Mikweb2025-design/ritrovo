<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Service;

use OCA\RoundTable\Exception\Refused;
use OCP\Files\IAppData;
use OCP\Files\IRootFolder;
use OCP\Files\NotFoundException;
use OCP\Files\SimpleFS\ISimpleFolder;
use OCP\IConfig;
use OCP\L10N\IFactory;
use OCP\IUserManager;
use Psr\Log\LoggerInterface;

/**
 * Recordings come in small parts while the meeting runs, so that nothing is lost when the browser that records goes away.
 * At the end, whoever brings it about, the parts become one film in the files of the person who recorded.
 */
class RecordingService {
	/** One part is never larger than this, whatever the server would take. */
	private const PART = 8 * 1024 * 1024;
	/** A longer film is continued in a new one. */
	private const MOST = 12 * 1024 * 1024 * 1024;
	/** Without a part for so long somebody else may take over. */
	private const ALIVE = 40;
	/** Without a part for so long the film is taken as it is. */
	private const GONE = 1800;
	/** The same when the meeting is over; what waited for the network still gets a while. */
	private const AFTER = 180;
	private const KEEP = 7 * 86400;

	public function __construct(
		private Db $db,
		private IAppData $data,
		private IRootFolder $root,
		private MinutesService $minutes,
		private ChatService $chat,
		private RoomService $rooms,
		private CastService $cast,
		private IFactory $l10n,
		private IConfig $config,
		private IUserManager $users,
		private LoggerInterface $logger,
	) {
	}

	/** What everybody in the room knows: who records, and whether it is always done here. */
	public function view(array $room, Actor $me, ?array $call): array {
		$open = $this->db->all('rtv_tapes', ['room_id' => $room['id'], 'state' => ['on', 'due']]);
		return ['every' => ($room['tape'] ?? 0) === 1, 'off' => ($call['tape_off'] ?? 0) === 1,
			'on' => array_map(fn ($t) => ['id' => $t['id'], 'sid' => $t['sid'], 'name' => $this->rooms->name($t['uid']), 'since' => $t['started_at'], 'auto' => $t['auto'] === 1],
				array_values(array_filter($open, fn ($t) => $call !== null && $t['call_id'] === $call['id'] && $this->alive($t)))),
			'due' => $me->isMember() && (bool)array_filter($open, fn ($t) => $this->ripe($t, $call['id'] ?? 0))];
	}

	/** For the door, where nobody is known yet. 1: every meeting is recorded, 2: this one is right now */
	public function told(array $room, ?array $call): int {
		if (($room['tape'] ?? 0) === 1 && ($call['tape_off'] ?? 0) !== 1) {
			return 1;
		}
		return $call !== null && array_filter($this->db->all('rtv_tapes', ['call_id' => $call['id'], 'state' => 'on']), fn ($t) => $this->alive($t)) ? 2 : 0;
	}

	private function alive(array $t): bool {
		return $t['state'] === 'on' && $t['seen_at'] > time() - self::ALIVE;
	}

	private function ripe(array $t, int $running): bool {
		$quiet = time() - $t['seen_at'];
		return $t['state'] === 'due' ? $quiet > 60 * min(30, $t['tries']) : $t['state'] === 'on' && $quiet > ($t['call_id'] === $running ? self::GONE : self::AFTER);
	}

	/** @return array{id:int,key:string,most:int,now:int} */
	public function begin(array $room, Actor $me, ?array $call, bool $auto): array {
		$s = $me->session;
		if ($call === null || $s === null || $s['in_call'] !== 1 || $s['grp'] > 0 || !$this->cast->onStage($room, $me->id, $s)) {
			throw new Refused('no_call', 409);
		}
		if ($auto && (($room['tape'] ?? 0) !== 1 || $call['tape_off'] === 1 || !$this->cast->live($room))) {
			throw new Refused('tape_off', 409);
		}
		$mine = $this->db->all('rtv_tapes', ['uid' => (string)$me->uid, 'state' => ['on', 'due', 'closing']]);
		foreach ($mine as $t) {
			// The same window begins anew: what it had before is complete.
			if ($t['state'] === 'on' && $t['sid'] === $s['sid']) {
				$this->db->update('rtv_tapes', ['state' => 'due'], ['id' => $t['id'], 'state' => 'on']);
			}
		}
		if (count($mine) >= 12) {
			throw new Refused('tape_many', 429);
		}
		$free = $this->free((string)$me->uid, $mine);
		if ($free !== null && $free < 50 * 1024 * 1024) {
			throw new Refused('tape_full', 507);
		}
		$others = fn (int $id): array => array_filter($this->db->all('rtv_tapes', ['call_id' => $call['id'], 'state' => 'on']), fn ($t) => $this->alive($t) && $t['sid'] !== $s['sid'] && ($id === 0 || $t['id'] < $id));
		if ($auto && $others(0)) {
			throw new Refused('tape_runs', 409);
		}
		$key = bin2hex(random_bytes(20));
		$id = $this->db->insert('rtv_tapes', ['room_id' => $room['id'], 'call_id' => $call['id'], 'uid' => (string)$me->uid, 'sid' => $s['sid'], 'key_hash' => hash('sha256', $key),
			'kind' => '', 'state' => 'on', 'auto' => (int)$auto, 'started_at' => time(), 'seen_at' => time()]);
		// Two browsers began at the same moment: the first one records.
		if ($auto && $others($id)) {
			$this->db->delete('rtv_tapes', ['id' => $id]);
			throw new Refused('tape_runs', 409);
		}
		$this->db->bump($room['id']);
		return ['id' => $id, 'key' => $key, 'most' => min(self::PART, (int)(FileService::limit() * 0.95)), 'now' => time()];
	}

	/** @param array[] $open what is still on its way into this person's files and will need room there */
	private function free(string $uid, array $open): ?float {
		$free = $this->root->getUserFolder($uid)->getFreeSpace();
		return $free < 0 ? null : $free - array_sum(array_column($open, 'bytes'));
	}

	private function mine(array $room, Actor $me, int $id, string $key): array {
		$t = $this->db->one('rtv_tapes', ['id' => $id, 'room_id' => $room['id']]);
		if ($t === null || $t['uid'] !== $me->uid || !hash_equals($t['key_hash'], hash('sha256', $key))) {
			throw new Refused('not_yours');
		}
		return $t;
	}

	/**
	 * The next part. Every part has a number: the same one may come twice when an answer got lost, but none may be left out.
	 * @return array{next:int,over:bool} over: somebody else records now, this film may end
	 */
	public function append(array $room, Actor $me, int $id, string $key, int $seq, array $up): array {
		$t = $this->mine($room, $me, $id, $key);
		if ($t['state'] !== 'on') {
			throw new Refused('tape_over', 410);
		}
		if ($seq < $t['parts']) {
			return ['next' => $t['parts'], 'over' => false];
		}
		if ($seq > $t['parts']) {
			throw new Refused('tape_gap', 409);
		}
		if (($up['error'] ?? 1) !== UPLOAD_ERR_OK || !is_uploaded_file((string)($up['tmp_name'] ?? ''))) {
			throw new Refused(in_array($up['error'] ?? 0, [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true) ? 'too_big' : 'upload_failed', in_array($up['error'] ?? 0, [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true) ? 413 : 400);
		}
		$size = (int)filesize($up['tmp_name']);
		if ($size > self::PART) {
			throw new Refused('too_big', 413);
		}
		$free = $this->free((string)$me->uid, $this->db->all('rtv_tapes', ['uid' => (string)$me->uid, 'state' => ['on', 'due', 'closing']]));
		if ($size === 0 || $t['bytes'] + $size > self::MOST || ($free !== null && $free < $size)) {
			throw new Refused($size === 0 ? 'upload_failed' : 'tape_full', $size === 0 ? 400 : 507);
		}
		$data = (string)file_get_contents($up['tmp_name']);
		$kind = $t['kind'];
		if ($seq === 0) {
			$kind = str_starts_with($data, "\x1A\x45\xDF\xA3") ? 'webm' : (substr($data, 4, 4) === 'ftyp' ? 'mp4' : throw new Refused('upload_failed', 400));
		}
		$dir = $this->folder($id, true);
		$dir->newFile((string)$seq, $data);
		// The same person may have come back under a new session while the film went on.
		$set = ['parts' => $seq + 1, 'bytes' => $t['bytes'] + $size, 'seen_at' => time(), 'kind' => $kind] + ($me->session !== null ? ['sid' => $me->session['sid']] : []);
		if ($this->db->update('rtv_tapes', $set, ['id' => $id, 'state' => 'on', 'parts' => $seq]) !== 1) {
			throw new Refused('tape_gap', 409);
		}
		$others = array_filter($this->db->all('rtv_tapes', ['call_id' => $t['call_id'], 'state' => 'on', 'auto' => 1]), fn ($o) => $o['id'] < $id ? $this->alive($o) : $o['id'] > $id && $this->alive($o) && !$this->alive($t));
		return ['next' => $seq + 1, 'over' => $t['auto'] === 1 && (bool)$others];
	}

	/** The recorder says that this was all. */
	public function stop(array $room, Actor $me, int $id, string $key): ?int {
		$t = $this->mine($room, $me, $id, $key);
		if ($this->db->update('rtv_tapes', ['state' => 'due', 'seen_at' => time()], ['id' => $id, 'state' => 'on']) === 1) {
			$this->db->bump($room['id']);
		}
		return $this->finish($room, ['state' => 'due'] + $t);
	}

	/** Its window was closed: whatever is still on the road gets a moment, then somebody else takes over. */
	public function parted(string $sid): void {
		$this->db->update('rtv_tapes', ['seen_at' => time() - self::GONE + 15], ['sid' => $sid, 'state' => 'on']);
	}

	/** A moderator does not want this call to be recorded by itself, or does again. */
	public function off(array $room, ?array $call, bool $off): void {
		if ($call !== null) {
			$this->db->update('rtv_calls', ['tape_off' => (int)$off], ['id' => $call['id']]);
			$this->db->bump($room['id']);
		}
	}

	/** Finishes the films whose recorder is gone. */
	public function due(array $room): void {
		$running = $this->db->one('rtv_calls', ['room_id' => $room['id'], 'ended_at' => 0])['id'] ?? 0;
		foreach ($this->db->all('rtv_tapes', ['room_id' => $room['id'], 'state' => ['on', 'due']]) as $t) {
			if ($this->ripe($t, $running)) {
				$this->finish($room, $t);
			}
		}
	}

	/** Only one request makes the film, however many ask for it. */
	private function finish(array $room, array $t): ?int {
		if ($this->db->update('rtv_tapes', ['state' => 'closing', 'seen_at' => time()], ['id' => $t['id'], 'state' => $t['state']]) !== 1) {
			return null;
		}
		$t = $this->db->one('rtv_tapes', ['id' => $t['id']]);
		$dir = $this->folder($t['id'], false);
		if ($t['parts'] === 0 || $dir === null) {
			$dir?->delete();
			$this->db->delete('rtv_tapes', ['id' => $t['id']]);
			$this->db->bump($room['id']);
			return null;
		}
		@set_time_limit(0);
		ignore_user_abort(true);
		// Whoever recorded may have left the room since; what was said in it stays with the room.
		$uid = $this->users->userExists($t['uid']) && $this->db->one('rtv_members', ['room_id' => $room['id'], 'uid' => $t['uid']]) !== null ? $t['uid'] : $room['owner'];
		try {
			$file = $this->minutes->as($uid, fn () => $this->film($room, $t, $dir, $uid));
		} catch (\Throwable $e) {
			$this->logger->error('Round Table: a recording could not be put together', ['app' => 'roundtable', 'exception' => $e]);
			$this->db->update('rtv_tapes', ['state' => 'due', 'tries' => $t['tries'] + 1, 'seen_at' => time()], ['id' => $t['id']]);
			return null;
		}
		$this->db->update('rtv_tapes', ['state' => 'done', 'file_id' => $file['fileId']], ['id' => $t['id']]);
		$this->chat->say($room, new Actor($uid, $this->rooms->name($uid), $uid, 'member'), 'file', $file['name'], $file + ['call' => $t['call_id'], 'from' => $t['started_at']]);
		$this->db->bump($room['id']);
		$dir->delete();
		return $file['fileId'];
	}

	private function film(array $room, array $t, ISimpleFolder $dir, string $uid): array {
		$plan = null;
		if ($t['kind'] === 'webm') {
			$webm = new Webm();
			for ($i = 0; $i < $t['parts']; $i++) {
				$webm->read($dir->getFile((string)$i)->getContent());
			}
			$plan = $webm->plan();
		}
		$user = $this->users->get($uid);
		$l = $this->l10n->get('roundtable', $user ? $this->l10n->getUserLanguage($user) : null);
		$part = count(array_filter($this->db->all('rtv_tapes', ['call_id' => $t['call_id']]), fn ($o) => $o['id'] < $t['id'] && $o['parts'] > 0)) + 1;
		try {
			$zone = new \DateTimeZone($this->config->getUserValue($uid, 'core', 'timezone', '') ?: $this->config->getSystemValueString('default_timezone', 'UTC'));
		} catch (\Exception) {
			$zone = new \DateTimeZone('UTC');
		}
		$to = $this->minutes->folder($uid, $room['name']);
		$name = mb_substr(trim(preg_replace('#[\\\\/:*?"<>|\x00-\x1F]+#u', ' ', $room['name']) ?? '', ' .'), 0, 120);
		$name = mb_strcut($name, 0, 180); // a disk counts bytes, and not every alphabet needs one per letter
		$name = trim($name . ' ' . (new \DateTime('@' . $t['started_at']))->setTimezone($zone)->format('Y-m-d H.i') . ($part > 1 ? ' ' . $l->t('part %s', [$part]) : ''));
		$file = $this->minutes->free($to)->newFile($to->getNonExistingName($name . '.' . $t['kind']));
		try {
			$out = $file->fopen('wb');
			if (!is_resource($out)) {
				throw new \RuntimeException('no file to write to');
			}
			$put = function (string $s) use ($out): void {
				for ($n = 0; $n < strlen($s); $n += $w) {
					$w = fwrite($out, $n ? substr($s, $n) : $s);
					if (!$w) {
						throw new \RuntimeException('the file could not be written');
					}
				}
			};
			$put($plan['head'] ?? '');
			for ($i = $at = 0; $i < $t['parts']; $i++) {
				if ($i % 32 === 31) { // still at it: nobody else shall begin the same film
					$this->db->update('rtv_tapes', ['seen_at' => time()], ['id' => $t['id'], 'state' => 'closing']);
				}
				$data = $dir->getFile((string)$i)->getContent();
				$end = $at + strlen($data);
				if ($plan !== null) {
					foreach ($plan['sizes'] as $where => $bytes) {
						for ($k = max(0, $at - $where); $k < strlen($bytes) && $where + $k < $end; $k++) {
							$data[$where + $k - $at] = $bytes[$k];
						}
						if ($where + strlen($bytes) <= $end) {
							unset($plan['sizes'][$where]);
						} else {
							break; // they are in order, the others come later
						}
					}
					$cut = max(0, $plan['from'] - $at);
					$data = $cut >= strlen($data) ? '' : substr($data, $cut, max(0, min($end, $plan['to']) - $at - $cut));
				}
				$at = $end;
				$put($data);
			}
			$put($plan['end'] ?? '');
			if (!fclose($out)) {
				throw new \RuntimeException('the file could not be finished');
			}
			// A file written piece by piece is still empty in the books of the server, and would be sent out empty.
			$file->getStorage()->getUpdater()->update($file->getInternalPath());
			$seen = $to->get($file->getName());
			if ($seen->getSize() === 0) {
				throw new \RuntimeException('the film is empty');
			}
		} catch (\Throwable $e) {
			if (isset($out) && is_resource($out)) {
				fclose($out);
			}
			$file->delete();
			throw $e;
		}
		return ['fileId' => $seen->getId(), 'uid' => $uid, 'name' => $seen->getName(), 'mime' => $t['kind'] === 'webm' ? 'video/webm' : 'video/mp4', 'size' => (int)$seen->getSize()]
			+ ($plan !== null ? ['seconds' => (int)round($plan['seconds'])] : []);
	}

	private function folder(int $id, bool $make): ?ISimpleFolder {
		try {
			return $this->data->getFolder('tape-' . $id);
		} catch (NotFoundException) {
			return $make ? $this->data->newFolder('tape-' . $id) : null;
		}
	}

	/** Runs in the background: finishes what nobody came back for, and forgets what is over. */
	public function sweep(): void {
		$now = time();
		// A server that was restarted in the middle of it left this behind.
		$this->db->update('rtv_tapes', ['state' => 'due'], ['state' => 'closing', 'seen_at' => ['<', $now - 3600]]);
		$rooms = array_unique(array_column($this->db->all('rtv_tapes', ['state' => ['on', 'due']]), 'room_id'));
		foreach ($rooms as $id) {
			$room = $this->db->one('rtv_rooms', ['id' => $id]);
			if ($room !== null) {
				$this->due($room);
			}
		}
		$this->db->delete('rtv_tapes', ['state' => 'done', 'seen_at' => ['<', $now - 86400]]);
		$this->db->delete('rtv_tapes', ['state' => 'due', 'started_at' => ['<', $now - self::KEEP]]);
		// Parts of rooms that are no more.
		foreach ($this->data->getDirectoryListing() as $d) {
			if (preg_match('/^tape-(\d+)$/', $d->getName(), $m) && $this->db->one('rtv_tapes', ['id' => (int)$m[1]]) === null) {
				$d->delete();
			}
		}
	}
}
