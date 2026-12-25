<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Service;

use OCA\RoundTable\Exception\Refused;
use OCP\IURLGenerator;
use OCP\IUserManager;
use OCP\Security\ISecureRandom;

/** People from outside: invited by mail, each with a link that opens the door for them alone. */
class GuestService {
	private const MOST = 200;

	public function __construct(
		private Db $db,
		private ISecureRandom $random,
		private IURLGenerator $urls,
		private IUserManager $users,
	) {
	}

	/**
	 * Splits what was chosen in a field for people: "mail:somebody@example.org Some Body" is somebody from outside.
	 * @return array{0:list<string>,1:array<string,string>} ids of the server, and name by address
	 */
	public static function split(array $chosen): array {
		$ids = $mails = [];
		foreach ($chosen as $c) {
			if (!is_string($c)) {
				continue;
			}
			if (!str_starts_with($c, 'mail:')) {
				$ids[] = $c;
				continue;
			}
			[$mail, $name] = explode(' ', substr($c, 5), 2) + [1 => ''];
			foreach (RoomService::emails([$mail]) as $ok) {
				$mails[$ok] = RoomService::clean($name, 60);
			}
		}
		return [$ids, $mails];
	}

	/** Whether there is room for all of them, asked before anything is done. @param array<string,string> $mails */
	public function fits(array $mails, int $roomId = 0): void {
		$known = $roomId > 0 ? array_column($this->db->all('rtv_guests', ['room_id' => $roomId]), 'email') : [];
		if (count($mails) > 50 || count($known) + count(array_diff(array_map('strval', array_keys($mails)), $known)) > self::MOST) {
			throw new Refused('many_mails', 409);
		}
	}

	/**
	 * Remembers them. Whoever is invited twice keeps the same link.
	 * @param array<string,string> $mails name by address
	 * @param string[] $stage addresses of those who speak in a livestream
	 * @return list<array>
	 */
	public function add(array $room, string $by, array $mails, array $stage = []): array {
		$out = [];
		foreach ($mails as $mail => $name) {
			$mail = (string)$mail;
			$row = $this->db->one('rtv_guests', ['room_id' => $room['id'], 'email' => $mail]);
			if ($row === null) {
				$this->db->insertNew('rtv_guests', ['room_id' => $room['id'], 'email' => $mail, 'guest_name' => $name, 'speaks' => (int)in_array($mail, $stage, true), 'by_uid' => $by, 'created_at' => time(),
					'code' => $this->random->generate(32, ISecureRandom::CHAR_ALPHANUMERIC), 'actor' => 'guest:' . strtolower($this->random->generate(16, ISecureRandom::CHAR_ALPHANUMERIC))]);
				$row = $this->db->one('rtv_guests', ['room_id' => $room['id'], 'email' => $mail]);
			}
			if ($row !== null) {
				$out[] = $row;
			}
		}
		return $out;
	}

	/** The secret stands behind the #, so it never reaches the log of a server. */
	public function link(#[\SensitiveParameter] array $room, #[\SensitiveParameter] array $guest): string {
		return $this->urls->linkToRouteAbsolute('roundtable.page.room', ['token' => $room['token']]) . '#i=' . $guest['code'];
	}

	public function find(array $room, #[\SensitiveParameter] string $code): ?array {
		return strlen($code) === 32 ? $this->db->one('rtv_guests', ['room_id' => $room['id'], 'code' => $code]) : null;
	}

	/** What a mail to them needs; the link is only made when it is written. @return array{email:string,name:string,uid:string,guest:int} */
	public function letter(array $guest): array {
		return ['email' => $guest['email'], 'name' => $guest['guest_name'] ?: $guest['email'], 'uid' => '', 'guest' => $guest['id']];
	}

	/** @return list<array> for those who look after the room */
	public function view(array $room): array {
		return array_map(fn ($g) => ['id' => $g['id'], 'actor' => $g['actor'], 'email' => $g['email'], 'name' => $g['guest_name'], 'post' => $g['post'], 'reply' => (string)$g['rsvp'], 'sentAt' => $g['sent_at'], 'seenAt' => $g['seen_at'],
			'link' => $this->link($room, $g)], $this->db->all('rtv_guests', ['room_id' => $room['id']], 'id', true, self::MOST));
	}

	/**
	 * What the calendar says they answered. Whoever was invited in the calendar itself and accepts belongs to it too.
	 * @param iterable $attendees the ATTENDEE lines of the event
	 */
	public function replies(array $room, iterable $attendees): void {
		$known = array_column($this->db->all('rtv_guests', ['room_id' => $room['id']]), null, 'email');
		$moved = false;
		foreach ($attendees as $a) {
			$mail = mb_strtolower((string)preg_replace('/^mailto:/i', '', (string)$a));
			$reply = ['ACCEPTED' => 'yes', 'DECLINED' => 'no', 'TENTATIVE' => 'maybe'][strtoupper((string)($a['PARTSTAT'] ?? ''))] ?? '';
			$g = $known[$mail] ?? null;
			if ($g === null && $reply === 'yes' && count($known) < self::MOST && !in_array(strtoupper((string)($a['CUTYPE'] ?? '')), ['ROOM', 'RESOURCE'], true)
				&& RoomService::emails([$mail]) === [$mail] && !$this->users->getByEmail($mail)) {
				$g = $this->add($room, $room['owner'], [$mail => RoomService::clean((string)($a['CN'] ?? ''), 60)])[0] ?? null;
				if ($g !== null) {
					$known[$mail] = $g;
					$this->db->update('rtv_guests', ['post' => 'cal', 'sent_at' => time()], ['id' => $g['id']]);
				}
			}
			if ($g !== null && (string)$g['rsvp'] !== $reply) {
				$this->db->update('rtv_guests', ['rsvp' => $reply], ['id' => $g['id']]);
				$moved = true;
			}
		}
		if ($moved) {
			$this->db->bump($room['id']);
		}
	}

	/** Those who said yes or were here already: they take part like everybody else. Addresses are only for those who look after the room. */
	public function taking(array $room, bool $all): array {
		$out = [];
		foreach ($this->db->all('rtv_guests', ['room_id' => $room['id']], 'id', false, self::MOST) as $g) {
			if ($g['rsvp'] === 'yes' || ($g['seen_at'] > 0 && $g['rsvp'] !== 'no')) {
				$out[] = ['id' => $g['actor'], 'name' => $g['guest_name'] !== '' ? $g['guest_name'] : ($all ? $g['email'] : (string)strstr($g['email'], '@', true)), 'yes' => $g['rsvp'] === 'yes'];
			}
		}
		return $out;
	}

	/** The link opens nothing any more, and whoever is inside through it is out. */
	public function remove(array $room, array $guest): void {
		$this->db->delete('rtv_guests', ['id' => $guest['id']]);
		$this->db->delete('rtv_sessions', ['room_id' => $room['id'], 'invite_id' => $guest['id']]);
		$this->db->delete('rtv_scrolls', ['room_id' => $room['id'], 'who' => $guest['actor']]);
		$this->db->update('rtv_moments', ['assignee' => ''], ['room_id' => $room['id'], 'assignee' => $guest['actor']]);
	}
}
