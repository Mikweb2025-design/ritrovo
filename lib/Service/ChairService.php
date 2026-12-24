<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Service;

use OCA\RoundTable\Exception\Refused;
use OCP\Files\File;

/**
 * The chair of somebody who can not come. It holds a short video for one topic, speaks when that topic is on the table,
 * and brings the answers back. The videos stay in the files of whoever made them.
 */
class ChairService {
	public const SECONDS = 90;
	private const PER_TOPIC = 3;
	private const ANSWERS = 30;
	private const MAX = 80 * 1024 * 1024;

	public function __construct(
		private Db $db,
		private RoomService $rooms,
		private FileService $files,
		private SpeechService $speech,
		private MeetingService $meetings,
		private Notifier $notifier,
	) {
	}

	/** @return list<array> the messages of a room, each with its answers */
	public function view(array $room): array {
		$out = $answers = [];
		foreach ($this->db->all('rtv_chairs', ['room_id' => $room['id']]) as $c) {
			$one = ['id' => $c['id'], 'actor' => $c['uid'], 'name' => $this->rooms->name($c['uid']), 'seconds' => $c['seconds'], 'at' => $c['created_at'], 'body' => $c['body'], 'lang' => $c['lang']];
			if ($c['answer_to'] > 0) {
				$answers[$c['answer_to']][] = $one;
			} else {
				$out[] = $one + ['pointId' => $c['point_id'], 'playedAt' => $c['played_at']];
			}
		}
		return array_map(fn ($c) => $c + ['answers' => $answers[$c['id']] ?? []], $out);
	}

	public function leave(array $room, Actor $me, array $point, int $seconds, array $film, array $voice, string $lang): int {
		if ($point['state'] === 'done' || $room['state'] !== 'open') {
			throw new Refused('not_found', 404);
		}
		if ($this->db->count('rtv_chairs', ['point_id' => $point['id'], 'uid' => $me->uid, 'answer_to' => 0]) >= self::PER_TOPIC) {
			throw new Refused('chairs_full', 409);
		}
		$id = $this->keep($room, $me, ['point_id' => $point['id']], $seconds, $film, $voice, $lang);
		// Whoever has something to say about a topic does not want it to evaporate.
		$this->meetings->stance($room, $me, $point, 'talk', null, null);
		return $id;
	}

	public function answer(array $room, Actor $me, array $chair, int $seconds, array $film, array $voice, string $lang): int {
		if ($chair['answer_to'] !== 0) {
			throw new Refused('not_found', 404);
		}
		if ($this->db->count('rtv_chairs', ['answer_to' => $chair['id']]) >= self::ANSWERS) {
			throw new Refused('chairs_full', 409);
		}
		$id = $this->keep($room, $me, ['point_id' => $chair['point_id'], 'answer_to' => $chair['id']], $seconds, $film, $voice, $lang);
		if ($chair['uid'] !== $me->uid && in_array($chair['uid'], $this->rooms->memberIds($room), true)) {
			$point = $this->db->one('rtv_points', ['id' => $chair['point_id']]);
			$this->notifier->send([$chair['uid']], 'answered', $room, ['by' => $me->uid, 'byName' => $me->name, 'title' => $point['title'] ?? ''], 'chair', (string)$id);
		}
		return $id;
	}

	private function keep(array $room, Actor $me, array $where, int $seconds, array $film, array $voice, string $lang): int {
		if (($film['error'] ?? 1) !== UPLOAD_ERR_OK || !is_uploaded_file($film['tmp_name'])) {
			throw new Refused('upload_failed', 400);
		}
		if ($film['size'] > self::MAX) {
			throw new Refused('too_big', 413);
		}
		$head = (string)file_get_contents($film['tmp_name'], false, null, 0, 12);
		$ext = match (true) {
			str_starts_with($head, "\x1A\x45\xDF\xA3") => 'webm',
			substr($head, 4, 4) === 'ftyp' => 'mp4',
			default => throw new Refused('upload_failed', 400),
		};
		$title = $this->db->one('rtv_points', ['id' => $where['point_id']])['title'] ?? '';
		$film['name'] = trim(preg_replace('#[\\\\/:*?"<>|\x00-\x1F]+#u', ' ', $title . ' – ' . $me->name) ?? 'Video', ' .') . '.' . $ext;
		// The words are read under the picture and go into the transcript. Without speech recognition the video speaks for itself.
		[$body, $lang] = $this->speech->once($me, $voice, $lang);
		$meta = $this->files->upload($me->uid, $room, $film);
		$id = $this->db->insert('rtv_chairs', $where + ['room_id' => $room['id'], 'uid' => $me->uid, 'file_id' => $meta['fileId'], 'seconds' => max(1, min(self::SECONDS + 2, $seconds)),
			'lang' => $lang, 'body' => $body, 'created_at' => time()]);
		$this->db->bump($room['id']);
		return $id;
	}

	/** The chair speaks at the table: its words become part of what was said in this call. */
	public function play(array $room, array $chair, array $call): void {
		if ($chair['answer_to'] !== 0) {
			throw new Refused('not_found', 404);
		}
		$first = $this->db->update('rtv_chairs', ['played_at' => time(), 'call_id' => $call['id']], ['id' => $chair['id'], 'call_id' => $chair['call_id'] === $call['id'] ? 0 : $chair['call_id']]) === 1;
		if ($first && $call['transcript'] === 1 && $chair['body'] !== '') {
			$this->db->insert('rtv_lines', ['room_id' => $room['id'], 'call_id' => $call['id'], 'point_id' => $chair['point_id'], 'actor' => $chair['uid'], 'actor_name' => $this->rooms->name($chair['uid']),
				'at' => time(), 'seconds' => $chair['seconds'], 'body' => $chair['body'], 'state' => 'ok', 'uid' => $chair['uid'], 'file_id' => 0, 'lang' => $chair['lang']]);
		}
		$this->db->bump($room['id']);
	}

	public function film(array $chair): File {
		return $this->files->find($chair['uid'], $chair['file_id']);
	}

	/** Taken back: the video goes to the trash of whoever made it, the answers to it stay with those who gave them. */
	public function remove(array $room, Actor $me, array $chair): void {
		if ($chair['uid'] !== $me->uid && !$me->isModerator()) {
			throw new Refused('not_yours');
		}
		$this->db->delete('rtv_chairs', ['answer_to' => $chair['id']]);
		$this->db->delete('rtv_chairs', ['id' => $chair['id']]);
		if ($chair['uid'] === $me->uid) {
			try {
				$this->film($chair)->delete();
			} catch (\Exception) {
				// moved or deleted by hand already
			}
		}
		$this->db->bump($room['id']);
	}
}
