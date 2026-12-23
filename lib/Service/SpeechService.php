<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Ritrovo\Service;

use OCA\Ritrovo\AppInfo\Application;
use OCA\Ritrovo\Exception\Refused;
use OCP\Files\Folder;
use OCP\Files\IRootFolder;
use OCP\Server;
use OCP\TaskProcessing\IManager;
use OCP\TaskProcessing\ISynchronousProvider;
use OCP\TaskProcessing\Task;
use OCP\TaskProcessing\TaskTypes\AudioToText;
use OCP\TaskProcessing\TaskTypes\TextToTextSummary;
use Psr\Log\LoggerInterface;

/**
 * Writes down what is said, with the speech recognition this Nextcloud already has.
 * Every microphone arrives on its own, so who said what is known and never guessed.
 */
class SpeechService {
	public const MAX_PIECE = 6 * 1024 * 1024;
	private const FOLDER = '.ritrovo-speech';
	/** The last words of a call are still on their way when it ends. */
	private const GRACE = 12;
	/** What speech recognition tends to "hear" in silence. */
	private const GHOSTS = '/amara\.org|untertitel(ung)? (der|des|von|im)|sottotitoli (creati|a cura|e revisione)|subtitles by|sous-titr/iu';
	/** Nobody has to click: who begins a sentence like this has it in the minutes. */
	private const SPOKEN = [
		'decision' => 'decision|entscheidung|beschluss|decisione|décision|decisión|decisão|besluit',
		'task' => 'task|to-?do|action item|aufgabe|compito|da fare|tâche|tarea|tarefa|taak',
		'question' => 'open question|offene frage|domanda aperta|question ouverte|pregunta abierta',
	];
	/** @var array<string,bool> */
	private array $can = [];

	public function __construct(
		private Db $db,
		private RoomService $rooms,
		private MinutesService $minutes,
		private IManager $tasks,
		private IRootFolder $root,
		private LoggerInterface $logger,
	) {
	}

	private function can(string $type): bool {
		try {
			return $this->can[$type] ??= isset($this->tasks->getAvailableTaskTypes()[$type]);
		} catch (\Throwable) {
			return false;
		}
	}

	public function canWrite(): bool {
		return $this->can(AudioToText::ID);
	}

	public function canSummarise(): bool {
		return $this->can(TextToTextSummary::ID);
	}

	public function turn(array $room, Actor $actor, array $call, bool $on): void {
		if ($on && !$this->canWrite()) {
			throw new Refused('no_speech', 409);
		}
		// 1: on, 2: was on
		if ($this->db->update('rtv_calls', ['transcript' => $on ? 1 : 2], ['id' => $call['id'], 'transcript' => $on ? [0, 2] : [1]]) === 1) {
			$this->rooms->system($room, $actor, $on ? 'transcript_on' : 'transcript_off');
			$this->db->bump($room['id']);
		}
	}

	/** One stretch of speech of one person, in the language this person says to speak. */
	public function hear(array $room, Actor $actor, int $callId, int $at, int $seconds, array $up, string $lang = ''): void {
		$lang = preg_match('/^[a-z]{2,3}$/', $lang) ? $lang : '';
		$call = $this->db->one('rtv_calls', ['id' => $callId, 'room_id' => $room['id']]);
		if ($call === null || $call['transcript'] === 0 || $call['transcript_file'] !== 0 || ($call['ended_at'] > 0 && $call['ended_at'] < time() - self::GRACE)) {
			throw new Refused('not_found', 404);
		}
		if (($up['error'] ?? 1) !== UPLOAD_ERR_OK || !is_uploaded_file($up['tmp_name'])) {
			throw new Refused('upload_failed', 400);
		}
		if ($up['size'] > self::MAX_PIECE) {
			throw new Refused('too_big', 413);
		}
		$head = (string)file_get_contents($up['tmp_name'], false, null, 0, 12);
		$ext = match (true) {
			str_starts_with($head, "\x1A\x45\xDF\xA3") => 'webm',
			str_starts_with($head, 'OggS') => 'ogg',
			substr($head, 4, 4) === 'ftyp' => 'm4a',
			default => throw new Refused('upload_failed', 400),
		};
		// Speech recognition reads files through an account; visitors speak through the owner of the room.
		$uid = $actor->isMember() ? $actor->uid : $room['owner'];
		$point = $this->db->one('rtv_points', ['room_id' => $room['id'], 'state' => 'active']);
		$line = $this->db->insert('rtv_lines', ['room_id' => $room['id'], 'call_id' => $call['id'], 'point_id' => $point['id'] ?? 0, 'actor' => $actor->id,
			'actor_name' => $actor->name, 'at' => max($call['started_at'], min(time(), $at)), 'seconds' => max(0, min(120, $seconds)), 'body' => '', 'state' => 'wait', 'uid' => $uid, 'file_id' => 0, 'lang' => $lang]);
		$this->db->bump($room['id']);
		try {
			$file = $this->minutes->as($uid, fn () => $this->folder($uid)->newFile($line . '.' . $ext, (string)file_get_contents($up['tmp_name'])));
			$this->db->update('rtv_lines', ['file_id' => $file->getId()], ['id' => $line]);
			$this->run(new Task(AudioToText::ID, ['input' => $file->getId()] + $this->language($lang), Application::APP_ID, $uid, 'line:' . $line), $this->db->count('rtv_lines', ['room_id' => $room['id'], 'state' => 'wait']) > 3);
		} catch (\Throwable $e) {
			$this->logger->warning('Ritrovo could not have speech written down', ['app' => 'ritrovo', 'exception' => $e]);
			$this->close($line, '', false);
		}
	}

	/** A wrong language turns every sentence into nonsense, so services that take one are always told. */
	private function language(string $lang): array {
		$known = array_map(fn ($v) => (string)$v->getValue(), $this->tasks->getAvailableTaskTypes()[AudioToText::ID]['optionalInputShapeEnumValues']['language'] ?? []);
		foreach ([$lang, 'detect_language'] as $l) {
			if ($l !== '' && in_array($l, $known, true)) {
				return ['language' => $l];
			}
		}
		return [];
	}

	private function run(Task $task, bool $busy = false): void {
		// The browser may give up waiting; what was said must still be written down.
		ignore_user_abort(true);
		@set_time_limit(600);
		// Services that answer at once give captions during the call; the others report back later.
		if (!$busy && $this->tasks->getPreferredProvider($task->getTaskTypeId()) instanceof ISynchronousProvider) {
			$this->tasks->runTask($task);
		} else {
			$this->tasks->scheduleTask($task);
		}
	}

	/** Called by Nextcloud when a task of this app is through. */
	public function done(Task $task, bool $ok): void {
		[$kind, $id] = explode(':', (string)$task->getCustomId()) + ['', '0'];
		$out = $ok ? trim((string)($task->getOutput()['output'] ?? '')) : '';
		if ($kind === 'line') {
			$this->close((int)$id, $out, $ok);
		} elseif ($kind === 'sum') {
			$call = $this->db->one('rtv_calls', ['id' => (int)$id]);
			if ($call !== null) {
				$this->db->update('rtv_calls', ['summary' => $ok && $out !== '' ? RoomService::clean($out, 20000) : '', 'summary_state' => $ok && $out !== '' ? 2 : 3], ['id' => $call['id']]);
				$this->db->bump($call['room_id']);
			}
		}
	}

	private function close(int $id, string $text, bool $ok): void {
		$line = $this->db->one('rtv_lines', ['id' => $id]);
		if ($line === null || $line['state'] !== 'wait') {
			return;
		}
		$text = RoomService::clean($text, 8000);
		if (preg_match(self::GHOSTS, $text) || !preg_match('/[\p{L}\p{N}]/u', $text)) {
			$text = '';
		}
		$this->db->update('rtv_lines', ['state' => $ok ? 'ok' : 'failed', 'body' => $text, 'file_id' => 0], ['id' => $id]);
		$this->forget($line);
		$this->spoken($line, $text);
		$this->db->bump($line['room_id']);
		$room = $this->db->one('rtv_rooms', ['id' => $line['room_id']]);
		if ($room !== null) {
			$this->settle($room);
		}
	}

	/** “Decision: we ship on Friday.” goes into the minutes as it was said. */
	private function spoken(array $line, string $text): void {
		$all = preg_split('/(?<=[.!?…])\s+/u', $text, -1, PREG_SPLIT_NO_EMPTY) ?: [];
		foreach ($all as $i => $sentence) {
			foreach (self::SPOKEN as $kind => $words) {
				if (!preg_match('/^(?:' . $words . ')\s*([:,.–—-])\s*(.*)$/iu', trim($sentence), $m)) {
					continue;
				}
				// “Decision.” alone: the next sentence is what was decided.
				$body = trim($m[2]) !== '' ? trim($m[2]) : trim($all[$i + 1] ?? '');
				if (mb_strlen($body) > 3) {
					$this->db->insert('rtv_moments', ['room_id' => $line['room_id'], 'call_id' => $line['call_id'], 'point_id' => $line['point_id'], 'kind' => $kind,
						'body' => mb_strtoupper(mb_substr($body, 0, 1)) . mb_substr($body, 1), 'assignee' => '', 'due' => '', 'actor' => $line['actor'], 'actor_name' => $line['actor_name'], 'created_at' => max(1, $line['at']), 'task_uri' => '']);
				}
			}
		}
	}

	/** Who spoke, or a moderator, puts right what was misheard. The transcript file follows. */
	public function correct(array $room, Actor $actor, array $line, string $body): void {
		if ($line['actor'] !== $actor->id && !$actor->isModerator()) {
			throw new Refused('not_yours');
		}
		$this->db->update('rtv_lines', ['body' => RoomService::clean($body, 8000)], ['id' => $line['id'], 'state' => 'ok']);
		$call = $this->db->one('rtv_calls', ['id' => $line['call_id']]);
		if ($call !== null && $call['transcript_file'] > 0) {
			$this->minutes->rewriteTranscript($room, $call, $this->lines($call['id']));
		}
		$this->db->bump($room['id']);
	}

	/** Everything that belongs to one past call, to walk through its recording. */
	public function replay(array $room, int $callId): array {
		$call = $this->db->one('rtv_calls', ['id' => $callId, 'room_id' => $room['id']]) ?? throw new Refused('not_found', 404);
		return ['startedAt' => $call['started_at'], 'endedAt' => $call['ended_at'],
			'lines' => array_map(fn ($l) => ['id' => $l['id'], 'actor' => $l['actor'], 'name' => $l['actor_name'], 'at' => $l['at'], 'seconds' => $l['seconds'], 'body' => $l['body'], 'lang' => (string)($l['lang'] ?? '')], $this->lines($callId)),
			'moments' => array_map(fn ($m) => ['id' => $m['id'], 'kind' => $m['kind'], 'body' => $m['body'], 'name' => $m['actor_name'], 'at' => $m['created_at']], $this->db->all('rtv_moments', ['room_id' => $room['id'], 'call_id' => $callId], 'created_at'))];
	}

	/** Sound is only kept until it is written down, and never lands in the trash bin. */
	private function forget(array $line): void {
		if ($line['file_id'] === 0) {
			return;
		}
		$trash = null;
		try {
			if (interface_exists(\OCA\Files_Trashbin\Trash\ITrashManager::class)) {
				$trash = Server::get(\OCA\Files_Trashbin\Trash\ITrashManager::class);
				$trash->pauseTrash();
			}
			$this->minutes->as($line['uid'], function () use ($line): void {
				foreach ($this->folder($line['uid'])->getById($line['file_id']) as $f) {
					$f->delete();
				}
			});
		} catch (\Throwable $e) {
			$this->logger->info('Ritrovo could not remove a piece of speech', ['app' => 'ritrovo', 'exception' => $e]);
		} finally {
			$trash?->resumeTrash();
		}
	}

	public function forgetRoom(int $roomId): void {
		foreach ($this->db->all('rtv_lines', ['room_id' => $roomId, 'state' => 'wait']) as $l) {
			$this->forget($l);
		}
	}

	private function folder(string $uid): Folder {
		$home = $this->root->getUserFolder($uid);
		$f = $home->nodeExists(self::FOLDER) ? $home->get(self::FOLDER) : $home->newFolder(self::FOLDER);
		return $f instanceof Folder ? $f : throw new \RuntimeException('Not a folder: ' . self::FOLDER);
	}

	/** Writes the transcript of ended calls as soon as the last words are through. */
	public function settle(array $room): void {
		foreach ($this->db->all('rtv_calls', ['room_id' => $room['id'], 'transcript' => [1, 2], 'transcript_file' => 0]) as $call) {
			if ($call['ended_at'] === 0 || $call['ended_at'] > time() - self::GRACE) {
				continue;
			}
			$open = $this->db->all('rtv_lines', ['call_id' => $call['id'], 'state' => 'wait']);
			if ($open && $call['ended_at'] > time() - 7200) {
				continue;
			}
			foreach ($open as $l) {
				$this->db->update('rtv_lines', ['state' => 'failed', 'file_id' => 0], ['id' => $l['id']]);
				$this->forget($l);
			}
			// Only one request may write the file.
			if ($this->db->update('rtv_calls', ['transcript_file' => -1], ['id' => $call['id'], 'transcript_file' => 0]) !== 1) {
				continue;
			}
			$file = $this->minutes->storeTranscript($room, $call, $this->lines($call['id']));
			if ($file !== null) {
				$this->db->update('rtv_calls', ['transcript_file' => $file['fileId']], ['id' => $call['id']]);
				$this->rooms->post($room, new Actor($file['uid'], $this->rooms->name($file['uid']), $file['uid'], 'member'), 'file', $file['name'], $file + ['transcript' => true]);
			}
			$this->db->bump($room['id']);
		}
	}

	/** @return list<array> what was said, in order, without the empty pieces */
	public function lines(int $callId, ?int $limit = null): array {
		$l = array_values(array_filter($this->db->all('rtv_lines', ['call_id' => $callId, 'state' => 'ok'], 'at', $limit !== null, $limit), fn ($x) => (string)$x['body'] !== ''));
		return $limit !== null ? array_reverse($l) : $l;
	}

	/** Only when somebody asks: the text may go to whatever service the administrator chose. */
	public function summarise(array $room, Actor $actor, int $callId): void {
		$call = $this->db->one('rtv_calls', ['id' => $callId, 'room_id' => $room['id']]) ?? throw new Refused('not_found', 404);
		$lines = $this->lines($callId);
		if (!$lines || $call['ended_at'] === 0 || !$this->canSummarise()) {
			throw new Refused('no_speech', 409);
		}
		if ($this->db->update('rtv_calls', ['summary_state' => 1], ['id' => $callId, 'summary_state' => [0, 3]]) !== 1) {
			return;
		}
		$this->db->bump($room['id']);
		$text = implode("\n", array_map(fn ($x) => $x['actor_name'] . ': ' . $x['body'], $lines));
		try {
			$this->run(new Task(TextToTextSummary::ID, ['input' => mb_substr($text, 0, 60000)], Application::APP_ID, $actor->uid, 'sum:' . $callId));
		} catch (\Throwable $e) {
			$this->logger->warning('Ritrovo could not get a summary', ['app' => 'ritrovo', 'exception' => $e]);
			$this->db->update('rtv_calls', ['summary_state' => 3], ['id' => $callId]);
			$this->db->bump($room['id']);
		}
	}
}
