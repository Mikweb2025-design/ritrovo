<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Controller;

use OCA\RoundTable\AppInfo\Application;
use OCA\RoundTable\Exception\Refused;
use OCA\RoundTable\Service\ProtocolService;
use OCA\RoundTable\Service\HornService;
use OCA\RoundTable\Service\JoustService;
use OCA\RoundTable\Service\KnightService;
use OCA\RoundTable\Service\QuestService;
use OCA\RoundTable\Service\RavenService;
use OCA\RoundTable\Service\RealmService;
use OCA\RoundTable\Service\RecordingService;
use OCA\RoundTable\Service\RiteService;
use OCA\RoundTable\Service\Access;
use OCA\RoundTable\Service\CalendarService;
use OCA\RoundTable\Service\CastService;
use OCA\RoundTable\Service\ChairService;
use OCA\RoundTable\Service\ChatService;
use OCA\RoundTable\Service\Actor;
use OCA\RoundTable\Service\Db;
use OCA\RoundTable\Service\GuestService;
use OCA\RoundTable\Service\FileService;
use OCA\RoundTable\Service\GroupService;
use OCA\RoundTable\Service\MeetingService;
use OCA\RoundTable\Service\MirrorService;
use OCA\RoundTable\Service\Notifier;
use OCA\RoundTable\Service\RoomService;
use OCA\RoundTable\Service\Shrink;
use OCA\RoundTable\Service\SpeechService;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\AnonRateLimit;
use OCP\AppFramework\Http\Attribute\BruteForceProtection;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\Attribute\PublicPage;
use OCP\AppFramework\Http\Attribute\UserRateLimit;
use OCP\AppFramework\Http\ContentSecurityPolicy;
use OCP\AppFramework\Http\DataResponse;
use OCP\AppFramework\Http\FileDisplayResponse;
use OCP\AppFramework\Http\JSONResponse;
use OCP\AppFramework\Http\Response;
use OCP\AppFramework\Http\StreamResponse;
use OCP\IPreview;
use OCP\IRequest;
use OCP\IUserSession;
use OCP\Security\IHasher;
use OCP\Security\ISecureRandom;

class RoomController extends Base {
	public function __construct(
		IRequest $request,
		private Access $access,
		private Db $db,
		private \OCA\RoundTable\Service\HeraldService $herald,
		private RoomService $rooms,
		private MeetingService $meetings,
		private FileService $files,
		private SpeechService $speech,
		private ProtocolService $protocol,
		private RiteService $rites,
		private JoustService $jousts,
		private KnightService $knights,
		private MirrorService $mirrors,
		private QuestService $quests,
		private RealmService $realm,
		private HornService $horns,
		private RavenService $ravens,
		private GroupService $groups,
		private CastService $cast,
		private ChairService $chairs,
		private Notifier $notifier,
		private IUserSession $users,
		private IHasher $hasher,
		private ISecureRandom $random,
		private IPreview $previews,
		private ChatService $chat,
		private RecordingService $tapes,
		private GuestService $outside,
		private CalendarService $calendar,
	) {
		parent::__construct(Application::APP_ID, $request);
	}

	/** What somebody with only the link may know. */
	#[PublicPage]
	#[BruteForceProtection(action: 'roundtable')]
	public function info(string $token, #[\SensitiveParameter] string $invite = ''): JSONResponse {
		return $this->answer(function () use ($token, $invite): array {
			$room = $this->access->room($token);
			$uid = $this->users->getUser()?->getUID();
			$member = $uid !== null && $this->access->memberRole($room, $uid) !== null;
			if (!$member && $room['guests'] !== 1) {
				throw new Refused('not_found', 404);
			}
			$call = $this->meetings->call($room);
			$guest = $member ? null : $this->outside->find($room, $invite);
			return ['name' => $room['name'], 'member' => $member, 'password' => !$member && $guest === null && $room['pass_hash'] !== '', 'lobby' => $guest === null && ($room['lobby'] === 1 || $invite !== ''), 'known' => $guest['guest_name'] ?? null,
				'startsAt' => $room['starts_at'], 'endsAt' => $room['ends_at'], 'state' => $room['state'], 'hue' => $room['hue'], 'live' => $call !== null && $this->cast->live($room), 'cast' => $this->cast->on($room),
				'owner' => $this->rooms->name($room['owner']), 'taped' => $this->tapes->told($room, $call)];
		});
	}

	#[PublicPage]
	#[AnonRateLimit(limit: 30, period: 60)]
	#[UserRateLimit(limit: 120, period: 60)]
	#[BruteForceProtection(action: 'roundtable')]
	public function join(string $token, string $name = '', string $password = '', bool $member = false, string $have = '', #[\SensitiveParameter] string $invite = ''): JSONResponse {
		$known = $member;
		return $this->answer(function () use ($token, $name, $password, $known, $have, $invite): array {
			$room = $this->access->room($token);
			$user = $this->users->getUser();
			$role = $user !== null ? $this->access->memberRole($room, $user->getUID()) : null;
			$member = $role !== null;
			$guest = $member ? null : $this->outside->find($room, $invite);
			if (!$member) {
				if ($known && $room['guests'] === 1) {
					return ['member' => false]; // comes in by the door, like every visitor
				}
				if ($room['guests'] !== 1) {
					throw new Refused('not_found', 404);
				}
				if ($guest === null && $room['pass_hash'] !== '' && !$this->hasher->verify($password, $room['pass_hash'])) {
					throw new Refused('bad_password');
				}
			}
			$name = $user !== null ? mb_substr($user->getDisplayName(), 0, 120) : RoomService::clean($name, 60);
			if ($name === '') {
				throw new Refused('name_missing', 400);
			}
			if ($this->db->count('rtv_sessions', ['room_id' => $room['id']]) > 500 || (!$member && $user !== null && $this->db->count('rtv_sessions', ['room_id' => $room['id'], 'actor' => $user->getUID()]) > 20)) {
				throw new Refused('full', 409);
			}
			$sid = $this->random->generate(24, ISecureRandom::CHAR_ALPHANUMERIC);
			$key = $this->random->generate(40, ISecureRandom::CHAR_ALPHANUMERIC);
			$admitted = $member || $guest !== null || ($room['lobby'] !== 1 && $invite === ''); // whose invitation is gone has to knock
			$this->db->insert('rtv_sessions', ['room_id' => $room['id'], 'sid' => $sid, 'key_hash' => hash('sha256', $key),
				'actor' => $user !== null ? $user->getUID() : ($guest['actor'] ?? 'guest:' . strtolower($this->random->generate(16, ISecureRandom::CHAR_ALPHANUMERIC))),
				'actor_name' => $name, 'invite_id' => $guest['id'] ?? 0, 'speaks' => $guest['speaks'] ?? 0, 'in_call' => 0, 'admitted' => (int)$admitted, 'live' => '', 'joined_at' => time(), 'seen_at' => time()]);
			if ($guest !== null) {
				$this->db->update('rtv_guests', ['seen_at' => time()] + ($guest['guest_name'] === '' ? ['guest_name' => $name] : []), ['id' => $guest['id']]);
			}
			if (!$admitted) {
				$this->db->bump($room['id']);
			}
			if ($admitted && ($member || !$this->cast->on($room))) {
				Db::$moved[$room['id']] = true;
			}
			$in = ['sid' => $sid, 'key' => $key, 'admitted' => $admitted];
			// Members get everything at once instead of asking three times.
			return $known && $member ? $in + ['member' => true, 'state' => self::news($this->view($token, $room, new Actor($user->getUID(), $name, $user->getUID(), $role, $this->db->one('rtv_sessions', ['sid' => $sid]))), $have)] : $in;
		});
	}

	#[PublicPage]
	#[NoCSRFRequired]
	public function leave(string $token): JSONResponse {
		// Sent while the page closes; it only ever ends the session whose secret key it carries.
		return $this->answer(function () use ($token): void {
			$room = $this->access->room($token);
			$s = $this->access->session($room);
			if ($s !== null) {
				$this->db->delete('rtv_sessions', ['id' => $s['id']]);
				$this->db->delete('rtv_signals', ['to_sid' => $s['sid']]);
				$this->tapes->parted($s['sid']);
				if ($this->cast->onStage($room, $s['actor'], $s)) {
					Db::$moved[$room['id']] = true;
				}
				if ($s['in_call'] === 1) {
					$this->meetings->leftCall($room, $s['actor']);
				}
			}
		});
	}

	#[PublicPage]
	public function state(string $token, string $have = ''): JSONResponse {
		return $this->answer(function () use ($token, $have): array {
			[$room, $me] = $this->access->enter($token, false, true);
			return self::news($this->view($token, $room, $me), $have);
		});
	}

	/** Every small change makes everybody ask again. Large parts somebody already has in just this form stay at home. */
	private static function news(array $out, string $known): array {
		if ($known === '') {
			return $out;
		}
		$have = explode(',', $known);
		// The messages go in blocks: a new one sends the last few again, not all of them.
		$blocks = [];
		foreach ($out['messages'] as $m) {
			$blocks[intdiv($m['id'], 32)][] = $m;
		}
		$out['messages'] = [];
		$out['marks'] = ['blocks' => []];
		foreach ($blocks as $b) {
			$mark = 'ms' . substr(md5(json_encode($b, JSON_THROW_ON_ERROR)), 0, 12);
			$out['marks']['blocks'][] = $mark;
			$out['messages'][] = in_array($mark, $have, true) ? 0 : $b;
		}
		// What was said goes the same way: one more sentence is one more sentence, not the whole talk again.
		// Only for those who say that they can put it together: a page opened before an update can not.
		$said = in_array('ln', $have, true) ? $out['speech']['lines'] ?? [] : [];
		if ($said) {
			$blocks = [];
			foreach ($said as $l) {
				$blocks[intdiv($l['id'], 16)][] = $l;
			}
			$out['speech']['lines'] = $out['marks']['lines'] = [];
			foreach ($blocks as $b) {
				$mark = 'ln' . substr(md5(json_encode($b, JSON_THROW_ON_ERROR)), 0, 12);
				$out['marks']['lines'][] = $mark;
				$out['speech']['lines'][] = in_array($mark, $have, true) ? 0 : $b;
			}
		}
		foreach (['pins', 'moments', 'points', 'members', 'rounds'] as $part) {
			$mark = $part[0] . $part[1] . substr(md5(json_encode($out[$part], JSON_THROW_ON_ERROR)), 0, 12);
			$out['marks'][$part] = $mark;
			if (in_array($mark, $have, true)) {
				unset($out[$part]);
			}
		}
		return $out;
	}

	private function view(string $token, array $room, Actor $me): array {
		$this->meetings->sweep($room);
		$this->speech->settle($room);
		$room = $this->access->room($token);
		$members = array_map(fn ($m) => ['id' => $m['uid'], 'name' => $this->rooms->name($m['uid']), 'role' => $m['role']], $this->db->all('rtv_members', ['room_id' => $room['id']]));
		$stances = [];
		foreach ($this->db->all('rtv_stances', ['room_id' => $room['id']]) as $s) {
			$stances[$s['point_id']][] = ['id' => $s['uid'], 'name' => $this->rooms->name($s['uid']), 'stance' => $s['stance'], 'callMe' => $s['call_me'] === 1, 'remark' => $s['remark']];
		}
		$raw = $this->meetings->points($room);
		$this->rites->settle($room, $this->meetings->call($room));
		$this->jousts->settle($room, $this->meetings->call($room));
		$call = $this->meetings->call($room);
		$moments = array_reverse($this->db->all('rtv_moments', ['room_id' => $room['id']], 'id', true, 200));
		$seals = RiteService::seals($this->db, $moments);
		$answers = [];
		$rounds = $this->db->all('rtv_rounds', ['room_id' => $room['id']], 'id', true, 20);
		foreach ($this->db->all('rtv_answers', ['round_id' => array_column($rounds, 'id')]) as $a) {
			$answers[$a['round_id']][] = $a;
		}
		// The words of the running call, or of the last one that was written down.
		$heard = $call !== null && $call['transcript'] > 0 ? $call : $this->db->one('rtv_calls', ['room_id' => $room['id'], 'transcript' => [1, 2]], 'id', true);
		$last = $this->db->one('rtv_messages', ['room_id' => $room['id']], 'id', true);
		$out = [
			'now' => time(),
			'cast' => $this->cast->view($room, $me, $this->cast->on($room) ? $this->rooms->sessions($room) : [], $call),
			'room' => ['token' => $room['token'], 'name' => $this->rooms->nameFor($room, $me->uid), 'expire' => $room['expire'], 'about' => $room['about'], 'kind' => $room['kind'], 'hue' => $room['hue'], 'picture' => $room['picture'] ?? '',
				'guests' => $room['guests'] === 1, 'lobby' => $room['lobby'] === 1, 'hasPassword' => $room['pass_hash'] !== '', 'startsAt' => $room['starts_at'],
				'endsAt' => $room['ends_at'], 'plannedEnd' => $room['planned_end'], 'autoShrink' => $room['auto_shrink'] === 1, 'state' => $room['state'],
				'savedMin' => $room['saved_min'], 'hasCalendar' => $room['cal_object'] !== '', 'rev' => $room['rev'], 'link' => $this->rooms->link($room), 'owner' => $room['owner']],
			'me' => ['id' => $me->id, 'name' => $me->name, 'role' => $me->role] + $this->mine($room, $me),
			'wells' => $this->rooms->views($this->db->all('rtv_messages', ['room_id' => $room['id'], 'wants' => \OCA\RoundTable\Service\WellService::OPEN], 'id', true, 100)),
			'pins' => $this->rooms->views($this->db->all('rtv_messages', ['room_id' => $room['id'], 'pinned' => 1], 'id', true, 30)),
			'members' => $members,
			'outside' => $this->outside->taking($room, $me->isModerator()),
			'points' => array_map(fn ($p) => ['id' => $p['id'], 'title' => $p['title'], 'minutes' => $p['minutes'], 'owner' => $p['owner'],
				'ownerName' => $p['owner'] !== '' ? $this->rooms->name($p['owner']) : '', 'state' => $p['state'], 'startedAt' => $p['started_at'],
				'spent' => $p['spent'], 'outcome' => $p['outcome'], 'stances' => $stances[$p['id']] ?? []], $raw),
			'tape' => $this->tapes->view($room, $me, $call),
			'chairs' => $this->chairs->view($room),
			'raven' => $this->ravens->own($room, $me),
			'herald' => $this->herald->brief($room, $me, $call),
			'startsIn' => (object)Shrink::startsIn($raw, time()),
			'moments' => array_map(fn ($m) => ['id' => $m['id'], 'callId' => $m['call_id'], 'pointId' => $m['point_id'], 'kind' => $m['kind'], 'body' => $m['body'],
				'assignee' => $m['assignee'], 'assigneeName' => $m['assignee'] !== '' ? $this->rooms->name($m['assignee']) : '', 'due' => $m['due'],
				'name' => $m['actor_name'], 'actor' => $m['actor'], 'at' => $m['created_at'], 'inTasks' => $m['task_uri'] !== '', 'replaced' => $m['replaced_by'] !== 0, 'sealed' => $m['sealed'], 'fate' => (string)$m['fate'], 'seal' => $seals[$m['id']] ?? []], $moments),
			'rounds' => array_map(fn ($r) => ['id' => $r['id'], 'callId' => $r['call_id'], 'question' => $r['question'], 'sky' => $r['sky'] === 1, 'state' => $r['state'], 'at' => $r['created_at'],
				'count' => count($answers[$r['id']] ?? []),
				'mine' => array_values(array_filter($answers[$r['id']] ?? [], fn ($a) => $a['actor'] === $me->id))[0]['body'] ?? null,
				// Nobody, not even a moderator, sees an answer before the round is revealed.
				'answers' => $r['state'] === 'revealed' ? array_map(fn ($a) => ['name' => $a['actor_name'], 'body' => $a['body']], $answers[$r['id']] ?? []) : []],
				array_reverse($rounds)),
			'call' => $call ? ['id' => $call['id'], 'startedAt' => $call['started_at'], 'people' => json_decode($call['people'], true) ?: [], 'transcript' => $call['transcript'] === 1, 'groups' => $this->groups->view($call)] + $this->rites->view($room, $call) + ['horns' => $this->horns->view($room, $call), 'ravens' => $this->ravens->view($room), 'joust' => $this->jousts->view($room, $call, $me), 'knight' => $this->knights->view($room, $call, $me), 'mirror' => $this->mirrors->view($room, $call, $me), 'quests' => $this->quests->view($room, $call, $me)] : null,
			'speech' => ['can' => $this->speech->canWrite(), 'live' => $this->speech->isLive(), 'tr' => $this->speech->canTranslate(), 'ai' => $this->speech->canAsk(), 'say' => $this->speech->speaks(), 'sum' => $this->speech->canSummarise(), 'callId' => $heard['id'] ?? 0, 'ended' => ($heard['ended_at'] ?? 0) > 0,
				'waiting' => $heard ? $this->db->count('rtv_lines', ['call_id' => $heard['id'], 'state' => 'wait']) : 0, 'summary' => $heard['summary'] ?? '', 'summaryState' => $heard['summary_state'] ?? 0, 'minutes' => $this->protocol->able(), 'due' => $heard !== null && $this->protocol->due($heard),
				'lines' => $heard ? array_map(fn ($x) => ['id' => $x['id'], 'actor' => $x['actor'], 'name' => $x['actor_name'], 'at' => $x['at'], 'body' => $x['body'], 'lang' => (string)($x['lang'] ?? '')], $this->speech->lines($heard['id'], 400)) : []],
			'promises' => $me->isMember() ? $this->quests->waiting($room, $call) : 0,
			'realm' => ['can' => $this->realm->able(), 'places' => RealmService::places($heard)],
			'messages' => $this->rooms->messages($room, 120),
			'lastId' => $last['id'] ?? 0,
			'changed' => $me->isMember() ? $this->db->one('rtv_messages', ['room_id' => $room['id']], 'changed_ms', true)['changed_ms'] ?? 0 : 0,
		];
		if (($out['cast']['seat'] ?? false) && $out['call'] !== null) {
			$out['call'] = ['grail' => null, 'seal' => null, 'horns' => [], 'ravens' => [], 'joust' => null, 'knight' => null, 'mirror' => null, 'quests' => null] + $out['call']; // for those at the table
			$out['rounds'] = array_values(array_filter($out['rounds'], fn ($r) => !$r['sky']));
		}
		if (($out['cast']['seat'] ?? false) && !$out['cast']['live']) {
			$out['call'] = null; // what is said before the beginning stays behind the curtain
			$out['speech']['lines'] = [];
			$out['realm'] = ['can' => false, 'places' => []];
		}
		if (($out['cast']['seat'] ?? false) && !$me->isMember()) {
			// An audience sees the stage, not what is written behind it.
			$out = ['chairs' => [], 'outside' => [], 'messages' => [], 'wells' => [], 'pins' => [], 'moments' => [], 'rounds' => [], 'members' => array_values(array_filter($members, fn ($m) => $m['role'] !== 'member'))] + $out;
			$out['points'] = array_map(fn ($p) => ['stances' => []] + $p, $out['points']);
			$out['speech']['summary'] = '';
			$out['realm'] = ['can' => false, 'places' => []];
			// Nor what was said in earlier calls, or before the curtain went up.
			$out['speech']['lines'] = $out['cast']['live'] && $heard !== null && $heard['id'] === $call['id']
				? array_values(array_filter($out['speech']['lines'], fn ($l) => $l['at'] >= $room['cast_on'])) : [];
		}
		return $out;
	}

	/** What only this member decides about the room. */
	private function mine(array $room, Actor $me): array {
		$m = $me->isMember() ? $this->db->one('rtv_members', ['room_id' => $room['id'], 'uid' => $me->uid]) : null;
		return $m === null ? [] : ['notify' => $this->chat->level($room, $m), 'fav' => $m['fav'] > 0, 'lastRead' => $m['last_read'],
			'stars' => array_column($this->db->all('rtv_stars', ['room_id' => $room['id'], 'uid' => $me->uid]), 'message_id'),
			'later' => array_map(fn ($l) => ['id' => $l['id'], 'body' => $l['body'], 'at' => $l['at'], 'thread' => $l['thread_id']], $this->db->all('rtv_later', ['room_id' => $room['id'], 'uid' => $me->uid, 'message_id' => 0], 'at')),
			'recalls' => array_column($this->db->all('rtv_later', ['room_id' => $room['id'], 'uid' => $me->uid, 'body' => 'recall', 'message_id' => ['>', 0]]), 'at', 'message_id') ?: null];
	}

	/** The heartbeat: presence, new messages and connection signals in one request. */
	#[PublicPage]
	public function sync(string $token, int $after = -1, bool $inCall = false, array $live = [], int $read = 0, int $callId = 0): JSONResponse {
		return $this->answer(function () use ($token, $after, $inCall, $live, $read, $callId): array {
			[$room, $me] = $this->access->enter($token, true, true);
			$s = $me->session ?? throw new Refused('join_first', 401);
			if ($s['admitted'] !== 1) {
				$this->db->update('rtv_sessions', ['seen_at' => time()], ['id' => $s['id']]);
				return ['now' => time(), 'admitted' => false];
			}
			// Somebody ended this call for everyone: a late heartbeat must not start a new one.
			if ($inCall && $callId > 0 && ($this->meetings->call($room)['id'] ?? 0) !== $callId) {
				$inCall = false;
			}
			$seat = !$this->cast->onStage($room, $me->id, $s);
			// An audience does not begin a call, it waits for one.
			if ($seat && $inCall && (!$this->cast->live($room) || $this->meetings->call($room) === null)) {
				$inCall = false;
			}
			if ($seat) {
				$live = ['hand' => $live['hand'] ?? 0, 'here' => $live['here'] ?? false];
			}
			$clean = ['mic' => !empty($live['mic']), 'cam' => !empty($live['cam']), 'screen' => !empty($live['screen']), 'rec' => !empty($live['rec']), 'direct' => !empty($live['direct']), 'here' => !empty($live['here']), 'typing' => max(0, (int)($live['typing'] ?? 0)),
				'hand' => max(0, (int)($live['hand'] ?? 0)), 'talk' => max(0, min(86400, (int)($live['talk'] ?? 0)))];
			$this->db->update('rtv_sessions', ['seen_at' => time(), 'in_call' => (int)$inCall, 'live' => json_encode($clean)], ['id' => $s['id']]);
			$was = json_decode($s['live'], true) ?: [];
			if (!$seat && ((int)$inCall !== $s['in_call'] || ($was['typing'] ?? 0) !== $clean['typing'] || ($was['hand'] ?? 0) !== $clean['hand'])) {
				Db::$moved[$room['id']] = true;
			}
			if ($seat) {
				// Comes and goes quietly.
			} elseif ($inCall && $s['in_call'] !== 1) {
				$this->groups->place($room, $s, $this->meetings->enterCall($room, $me));
			} elseif (!$inCall && $s['in_call'] === 1) {
				$this->meetings->leftCall($room, $me->id);
			}
			if (random_int(0, 7) === 0) {
				$this->meetings->sweep($room);
			}
			$now = $this->meetings->call($room);
			$this->groups->tick($room, $now);
			if ($now !== null ? $now['transcript'] > 0 || random_int(0, 9) === 0 : random_int(0, 2) === 0) { // while nobody writes along there is hardly anything to finish
				$this->speech->settle($room);
			}
			if ($read > 0 && $me->isMember()) {
				if ($this->db->update('rtv_members', ['last_read' => $read], ['room_id' => $room['id'], 'uid' => $me->uid, 'last_read' => ['<', $read]]) > 0) {
					$this->notifier->withdraw($room, 'chat', '', $me->uid);
					if ($room['kind'] === 'direct') {
						Db::$moved[$room['id']] = true; // the other one sees that it was read
					}
				}
			}
			$signals = $this->db->all('rtv_signals', ['to_sid' => $s['sid']], 'id', false, 200);
			$this->db->delete('rtv_signals', ['id' => array_column($signals, 'id')]);
			$every = $this->rooms->sessions($room);
			$sessions = $this->cast->on($room) ? [...$this->cast->stage($room, $every), ...array_filter($every, fn ($x) => $x['admitted'] !== 1)] : $every;
			$queue = [];
			foreach ($sessions as $x) {
				$l = json_decode($x['live'], true) ?: [];
				if (($l['hand'] ?? 0) > 0 && $x['in_call'] === 1) {
					$queue[$x['sid']] = [$l['talk'] ?? 0, $l['hand']];
				}
			}
			// Fair queue: whoever has spoken least comes first. The seconds themselves never leave the server.
			uasort($queue, fn ($a, $b) => $a <=> $b);
			$place = array_flip(array_keys($queue));
			$fresh = $this->access->room($token);
			$readers = $me->isMember() ? $this->db->all('rtv_members', ['room_id' => $room['id']], 'id', false, 61) : [];
			// In rooms this large nobody is called; there every window has to ask by itself.
			$called = count($every) <= 100 && (count($readers) < 61 || $this->db->count('rtv_members', ['room_id' => $room['id']]) <= 200);
			return ['now' => time(), 'admitted' => true, 'rev' => $fresh['rev'], 'called' => $called, 'tape' => $this->tapes->view($room, $me, $this->meetings->call($room)),
				// Who has read how far. Among many people nobody needs to know.
				'reads' => (object)(count($readers) > 60 ? [] : array_column(array_filter($readers, fn ($m) => $m['last_read'] > $m['from_id']), 'last_read', 'uid')), 'cast' => $this->cast->view($room, $me, $every, $this->cast->on($room) ? $this->meetings->call($room) : null),
				'messages' => $after >= 0 && !($seat && !$me->isMember()) ? $this->rooms->messages($room, 100, $after) : [],
				'signals' => array_map(fn ($g) => ['from' => $g['from_sid'], 'data' => json_decode($g['payload'], true)], $signals),
				'sessions' => array_map(function ($x) use ($place, $me): array {
					$l = json_decode($x['live'], true) ?: [];
					unset($l['talk']);
					return ['sid' => $x['sid'], 'actor' => $x['actor'], 'name' => $x['actor_name'], 'inCall' => $x['in_call'] === 1, 'admitted' => $x['admitted'] === 1,
						'queue' => isset($place[$x['sid']]) ? $place[$x['sid']] + 1 : 0, 'joinedAt' => $x['joined_at'], 'group' => $x['grp']] + $l;
				}, array_values(array_filter($sessions, fn ($x) => $x['admitted'] === 1 || $me->isModerator()))),
			];
		});
	}

	#[PublicPage]
	public function signal(string $token, array $signals = []): JSONResponse {
		return $this->answer(function () use ($token, $signals): void {
			[$room, $me] = $this->access->enter($token, false, true);
			$s = $me->session ?? throw new Refused('join_first', 401);
			// Groups can not reach each other, not even by a direct connection. An audience only reaches the stage.
			$here = array_filter($this->rooms->sessions($room), fn ($x) => $x['grp'] === $s['grp']);
			$here = array_column($this->cast->onStage($room, $me->id, $s) ? $here : ($this->cast->live($room) ? $this->cast->stage($room, $here) : []), 'sid');
			foreach (array_slice($signals, 0, 60) as $g) {
				$data = json_encode($g['data'] ?? null);
				if (in_array($g['to'] ?? '', $here, true) && strlen($data) < 60000) {
					$this->db->insert('rtv_signals', ['room_id' => $room['id'], 'to_sid' => $g['to'], 'from_sid' => $s['sid'], 'payload' => $data, 'created_at' => time()]);
				}
			}
		});
	}

	#[PublicPage]
	#[AnonRateLimit(limit: 60, period: 60)]
	#[UserRateLimit(limit: 120, period: 60)]
	public function message(string $token, string $body = '', int $replyTo = 0, int $thread = 0, bool $quiet = false, string $seal = ''): JSONResponse {
		return $this->answer(function () use ($token, $body, $replyTo, $thread, $quiet, $seal): array {
			[$room, $me] = $this->access->enter($token);
			if (mb_strlen($body) > 8000) {
				throw new Refused('long_message', 413);
			}
			$body = $seal !== '' ? (ChatService::SEALS[$seal] ?? '') : RoomService::clean($body, 8000);
			if ($body === '') {
				throw new Refused('empty', 400);
			}
			if ($replyTo > 0) {
				$this->access->owned('rtv_messages', $replyTo, $room);
			}
			$id = $this->chat->say($room, $me, 'text', $body, ($seal !== '' ? ['seal' => $seal] : []) + ($quiet && $me->isMember() ? ['quiet' => true] : []), $replyTo, $thread);
			return $this->rooms->views([$this->db->one('rtv_messages', ['id' => $id])])[0];
		});
	}

	#[PublicPage]
	public function editMessage(string $token, int $id, string $body = ''): JSONResponse {
		return $this->answer(function () use ($token, $id, $body): void {
			[$room, $me] = $this->access->enter($token);
			$m = $this->access->owned('rtv_messages', $id, $room);
			if (mb_strlen($body) > 8000) {
				throw new Refused('long_message', 413);
			}
			$body = RoomService::clean($body, 8000);
			if ($m['actor'] !== $me->id || $m['kind'] !== 'text' || $m['deleted'] || $body === '' || array_intersect_key(json_decode($m['meta'], true) ?: [], ['ask' => 1, 'well' => 1, 'list' => 1, 'seal' => 1]) !== []) { // nobody's answer may stand under another question
				throw new Refused('not_yours');
			}
			if ($body === $m['body']) {
				return;
			}
			// A slip put right within a minute is nobody's business. After that the others may have read it already.
			$was = json_decode((string)($m['was'] ?? ''), true) ?: [];
			if ($m['created_at'] < time() - 60) {
				$was = array_slice([...$was, ['at' => $m['edited_at'] ?: $m['created_at'], 'body' => $m['body']]], -10);
			}
			$this->db->update('rtv_messages', ['body' => $body, 'edited_at' => time(), 'was' => $was ? json_encode($was, JSON_THROW_ON_ERROR) : null], ['id' => $id, 'deleted' => 0, 'edited_at' => $m['edited_at']]) === 1 || throw new Refused('not_now', 409); // deleted or changed in the same moment
			$this->db->touch($id);
			$this->db->bump($room['id']);
		});
	}

	#[PublicPage]
	public function deleteMessage(string $token, int $id): JSONResponse {
		return $this->answer(function () use ($token, $id): void {
			[$room, $me] = $this->access->enter($token);
			$m = $this->access->owned('rtv_messages', $id, $room);
			// Between two people nobody is in charge of the other's words.
			if (($m['actor'] !== $me->id && (!$me->isModerator() || $room['kind'] === 'direct')) || $m['kind'] === 'system') {
				throw new Refused('not_yours');
			}
			$this->db->update('rtv_messages', ['body' => '', 'meta' => '', 'was' => null, 'deleted' => 1, 'wants' => 0], ['id' => $id]);
			$this->db->update('rtv_messages', ['pinned' => 0], ['id' => $id]);
			$this->db->touch($m['thread_id'] ?: $id);
			$this->db->delete('rtv_reacts', ['message_id' => $id]);
			$this->db->delete('rtv_coins', ['message_id' => $id]);
			$this->db->delete('rtv_stars', ['message_id' => $id]);
			$this->db->delete('rtv_later', ['message_id' => $id]);
			$this->notifier->withdraw($room, 'nudge', (string)$id);
			$this->notifier->withdraw($room, 'well', (string)$id);
			$this->chat->revive($room, $m);
			$this->db->bump($room['id']); // a note about this message vanishes by itself, one about another stays
		});
	}

	#[PublicPage]
	public function react(string $token, int $id, string $emoji = ''): JSONResponse {
		return $this->answer(function () use ($token, $id, $emoji): void {
			[$room, $me] = $this->access->enter($token);
			$this->access->owned('rtv_messages', $id, $room);
			if ($emoji === '' || mb_strlen($emoji) > 8 || preg_match('/[<>&"\'\sA-Za-z0-9]/', $emoji)) {
				throw new Refused('bad_emoji', 400);
			}
			$w = ['message_id' => $id, 'actor' => $me->id, 'emoji' => $emoji];
			if ($this->db->delete('rtv_reacts', $w) === 0) {
				$this->db->insertNew('rtv_reacts', $w + ['room_id' => $room['id']]);
			}
			$this->db->touch($id);
			$this->db->bump($room['id']);
		});
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 120, period: 60)]
	public function shareFile(string $token, int $fileId = 0, int $callId = 0, int $from = 0, int $thread = 0, string $album = '', int $n = 0, int $replyTo = 0): JSONResponse {
		return $this->answer(function () use ($token, $fileId, $callId, $from, $thread, $album, $n, $replyTo): void {
			[$room, $me] = $this->access->member($token);
			$f = $this->files->find($me->uid, $fileId);
			// A recording knows its call and its first second, so that words and pictures find each other again.
			$rec = $callId > 0 && $this->db->one('rtv_calls', ['id' => $callId, 'room_id' => $room['id']]) !== null ? ['call' => $callId, 'from' => $from] : [];
			$this->chat->say($room, $me, 'file', $f->getName(), $this->files->meta($me->uid, $f) + $rec + self::album($album, $n), $replyTo > 0 ? $this->access->owned('rtv_messages', $replyTo, $room)['id'] : 0, $thread);
		});
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 120, period: 60)]
	public function upload(string $token, int $thread = 0, int $voice = 0, int $replyTo = 0, string $album = '', int $n = 0, int $w = 0, int $h = 0): JSONResponse {
		return $this->answer(function () use ($token, $thread, $voice, $replyTo, $album, $n, $w, $h): array {
			[$room, $me] = $this->access->member($token);
			if ($replyTo > 0) {
				$this->access->owned('rtv_messages', $replyTo, $room);
			}
			$album = self::album($album, $n);
			// The answer got lost on the way and it was sent once more.
			if ($album && ($there = $this->chat->sibling($room, $me, $album['album'], $album['n'])) !== null) {
				return $this->rooms->views([$there])[0];
			}
			$meta = $this->files->upload($me->uid, $room, $this->request->getUploadedFile('file') ?? []);
			$id = $this->chat->say($room, $me, 'file', $meta['name'], $meta + ($voice > 0 ? ['voice' => min(3600, $voice)] : [])
				+ $album + ($w > 0 && $h > 0 && $w < 30000 && $h < 30000 ? ['w' => $w, 'h' => $h] : []), $replyTo, $thread);
			return $this->rooms->views([$this->db->one('rtv_messages', ['id' => $id])])[0];
		});
	}

	/** A voice message as words, for whoever can not listen now. Written down once, then there for everybody. */
	#[NoAdminRequired]
	#[UserRateLimit(limit: 40, period: 300)]
	public function words(string $token, int $id): JSONResponse {
		return $this->answer(function () use ($token, $id): array {
			[$room, $me] = $this->access->member($token);
			$m = $this->access->owned('rtv_messages', $id, $room);
			[$meta, $file] = $this->sharedFile($token, $id);
			if (empty($meta['voice'])) {
				throw new Refused('not_found', 404);
			}
			if (!isset($meta['words'])) {
				$words = $this->speech->read($file, (string)$me->uid);
				$meta['words'] = $words;
				// It may have been deleted while it was being listened to. Then nothing of it comes back.
				if ($this->db->update('rtv_messages', ['meta' => json_encode($meta, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE)], ['id' => $id, 'deleted' => 0]) === 0) {
					throw new Refused('not_found', 404);
				}
				$this->db->touch($id);
				$this->db->bump($room['id']);
			}
			return ['words' => $meta['words']];
		});
	}

	/** Pictures that were sent together are shown together. */
	private static function album(string $album, int $n): array {
		return preg_match('/^[a-z0-9]{6,20}$/', $album) ? ['album' => $album, 'n' => max(0, min(200, $n))] : [];
	}

	/** @return array{0:array,1:\OCP\Files\File} */
	private function sharedFile(string $token, int $id): array {
		[$room, $me] = $this->access->enter($token);
		$m = $this->access->reads($room, $me, $this->access->owned('rtv_messages', $id, $room));
		$meta = json_decode($m['meta'], true) ?: [];
		if ($m['kind'] !== 'file' || $m['deleted'] || empty($meta['fileId'])) {
			throw new Refused('not_found', 404);
		}
		return [$meta, $this->files->find((string)$meta['uid'], (int)$meta['fileId'])];
	}

	#[PublicPage]
	public function download(string $token, int $id): Response {
		try {
			[, $f] = $this->sharedFile($token, $id);
		} catch (Refused $e) {
			return new DataResponse(['error' => $e->getMessage()], $e->getCode());
		}
		$r = new StreamResponse($f->fopen('rb'));
		// Always a download: a shared HTML or SVG file must never run inside Nextcloud.
		$r->addHeader('Content-Type', 'application/octet-stream');
		$r->addHeader('Content-Length', (string)$f->getSize());
		$r->addHeader('Content-Disposition', "attachment; filename*=UTF-8''" . rawurlencode($f->getName()));
		$r->addHeader('X-Content-Type-Options', 'nosniff');
		$csp = new ContentSecurityPolicy();
		$r->setContentSecurityPolicy($csp);
		return $r;
	}

	#[PublicPage]
	public function preview(string $token, int $id, int $size = 720): Response {
		try {
			[, $f] = $this->sharedFile($token, $id);
			if (!$this->previews->isMimeSupported($f->getMimeType())) {
				throw new Refused('not_found', 404);
			}
			$p = $this->previews->getPreview($f, $size > 720 ? 2048 : 720, $size > 720 ? 2048 : 720);
			$r = new FileDisplayResponse($p, Http::STATUS_OK, ['Content-Type' => $p->getMimeType()]);
			// Photos hardly ever change once they were sent, documents do.
			$r->cacheFor(str_starts_with($f->getMimeType(), 'image/') || str_starts_with($f->getMimeType(), 'video/') ? 86400 : 3600);
			return $r;
		} catch (Refused|\OCP\Files\NotFoundException|\InvalidArgumentException) {
			return new DataResponse([], Http::STATUS_NOT_FOUND);
		}
	}

	#[NoAdminRequired]
	public function update(string $token): JSONResponse {
		return $this->answer(function () use ($token): void {
			[$room, $me] = $this->access->moderator($token);
			$in = $this->request->getParams();
			$set = [];
			if (isset($in['expire']) && in_array((int)$in['expire'], [0, 86400, 604800, 2592000], true)) {
				$set['expire'] = (int)$in['expire'];
			}
			if ($room['kind'] === 'direct') {
				$in = array_intersect_key($in, ['about' => 1]); // it stays between the two
			}
			if (isset($in['name']) && RoomService::clean((string)$in['name'], 200) !== '') {
				$set['name'] = RoomService::clean((string)$in['name'], 200);
			}
			if (isset($in['about'])) {
				$set['about'] = RoomService::clean((string)$in['about'], 4000);
			}
			foreach (['guests' => 'guests', 'lobby' => 'lobby', 'autoShrink' => 'auto_shrink', 'tape' => 'tape'] as $k => $col) {
				if (isset($in[$k])) {
					$set[$col] = filter_var($in[$k], FILTER_VALIDATE_BOOLEAN) ? 1 : 0;
				}
			}
			if (isset($in['password'])) {
				$set['pass_hash'] = (string)$in['password'] === '' ? '' : $this->hasher->hash((string)$in['password']);
			}
			if ($set) {
				$this->db->update('rtv_rooms', $set, ['id' => $room['id']]);
				if (($set['guests'] ?? 1) === 0 && $room['guests'] === 1) {
					// The door is shut: whoever came in through it goes, also from the call.
					$in = $this->rooms->memberIds($room);
					$out = array_column(array_filter($this->db->all('rtv_sessions', ['room_id' => $room['id']]), fn ($s) => !in_array($s['actor'], $in, true)), 'id');
					if ($out) {
						$this->meetings->expel($room, ['id' => $out]);
					}
				}
				if (($set['name'] ?? $room['name']) !== $room['name'] && $room['state'] === 'open') {
					$this->calendar->rename($room, $set['name']); // or the calendar brings the old name back
				}
				if (($set['auto_shrink'] ?? 0) === 1 && $room['auto_shrink'] !== 1) {
					$this->meetings->reshape($room, $me); // topics may be settled already
				}
				$this->db->bump($room['id']);
			}
		});
	}

	#[NoAdminRequired]
	public function members(string $token): JSONResponse {
		return $this->answer(function () use ($token): array {
			[$room] = $this->access->member($token);
			return array_map(fn ($m) => ['id' => $m['uid'], 'name' => $this->rooms->name($m['uid']), 'role' => $m['role']], $this->db->all('rtv_members', ['room_id' => $room['id']]));
		});
	}

	/** Ends a room for everybody, when its owner says so. With $leave only the one who asks goes, and an owner hands it over first. */
	#[NoAdminRequired]
	public function destroy(string $token, bool $leave = false, string $to = '', bool $draft = false): JSONResponse {
		return $this->answer(function () use ($token, $leave, $to, $draft): void {
			[$room, $me] = $this->access->member($token);
			if ($draft && $room['cal_uri'] !== CalendarService::PENDING) {
				return; // the calendar only wanted to drop the link; by now the meeting is a real one
			}
			if ($room['kind'] === 'direct') {
				throw new Refused('between_two');
			}
			$handed = $leave && $me->role === 'owner' && $this->rooms->handOver($room, (string)$me->uid, $to);
			if ($me->role === 'owner' && !$handed) {
				if ($room['cal_uri'] !== CalendarService::PENDING && $room['starts_at'] > time() && $room['state'] === 'open') {
					$this->meetings->cancel($room, $me);
				}
				$this->meetings->expel($room, []);
				$this->speech->forgetRoom($room['id']);
				$this->rooms->delete($room);
				return;
			}
			$this->db->delete('rtv_members', ['room_id' => $room['id'], 'uid' => $me->uid]);
			$this->db->delete('rtv_scrolls', ['room_id' => $room['id'], 'who' => $me->uid]);
			$this->meetings->expel($room, ['actor' => $me->uid]);
			$this->rooms->forget($room, (string)$me->uid);
			$this->rooms->system($room, $me, 'left');
			$this->meetings->resettle($room, $me);
			$this->db->bump($room['id']);
		});
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 40, period: 3600)]
	public function addMembers(string $token, array $members = []): JSONResponse {
		return $this->answer(function () use ($token, $members): array {
			[$room, $me] = $this->access->moderator($token);
			if ($room['kind'] === 'direct') {
				throw new Refused('between_two');
			}
			[$members, $mails] = GuestService::split($members);
			$this->outside->fits($mails, $room['id']);
			$new = array_values(array_diff($this->rooms->expand($members, $me->uid), $this->rooms->memberIds($room)));
			foreach ($new as $uid) {
				$this->rooms->join($room, $uid);
			}
			if ($new) {
				$this->rooms->parted($room['id'], [], $new);
				$this->rooms->system($room, $me, 'added', ['names' => array_map(fn ($u) => $this->rooms->name($u), array_slice($new, 0, 20)), 'count' => count($new)]);
				$this->notifier->send($new, 'added', $room, ['by' => $me->uid, 'chat' => ($room['hear'] ?? '') === 'all'], 'invite');
				$this->rooms->invite($room, (string)$me->uid, $new, []);
				$this->db->bump($room['id']);
			}
			$bad = 0;
			if ($mails) {
				$bad = $this->rooms->inviteGuests($room, (string)$me->uid, $mails);
				$this->db->bump($room['id']);
			}
			return ['added' => count($new), 'invited' => count($mails), 'unsent' => $bad];
		});
	}

	/** Invites people without an account. The link has to work for them, so the room opens for guests. */
	#[NoAdminRequired]
	#[UserRateLimit(limit: 40, period: 3600)]
	public function invite(string $token, array $emails = []): JSONResponse {
		return $this->answer(function () use ($token, $emails): array {
			[$room, $me] = $this->access->moderator($token);
			if ($room['kind'] === 'direct') {
				throw new Refused('between_two');
			}
			$list = RoomService::emails($emails);
			if (!$list) {
				throw new Refused('bad_mail', 400);
			}
			$this->outside->fits(array_fill_keys($list, ''), $room['id']);
			$bad = $this->rooms->inviteGuests($room, (string)$me->uid, array_fill_keys($list, ''));
			$this->db->bump($room['id']);
			return ['sent' => count($list) - $bad, 'unsent' => $bad];
		});
	}

	/** Who was invited by mail. Addresses are only for those who look after the room. */
	#[NoAdminRequired]
	public function invited(string $token): JSONResponse {
		return $this->answer(function () use ($token): array {
			[$room] = $this->access->moderator($token);
			$this->calendar->replies($room);
			return $this->outside->view($room);
		});
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 40, period: 3600)]
	public function inviteAgain(string $token, int $id): JSONResponse {
		return $this->answer(function () use ($token, $id): array {
			[$room, $me] = $this->access->moderator($token);
			$guest = $this->access->owned('rtv_guests', $id, $room);
			$bad = $this->rooms->inviteAgain($room, (string)$me->uid, $guest);
			$this->db->bump($room['id']);
			return ['unsent' => $bad];
		});
	}

	#[NoAdminRequired]
	public function uninvite(string $token, int $id): JSONResponse {
		return $this->answer(function () use ($token, $id): void {
			[$room] = $this->access->moderator($token);
			$guest = $this->access->owned('rtv_guests', $id, $room);
			$this->meetings->expel($room, ['invite_id' => $guest['id']]);
			$this->rooms->uninvite($room, $guest);
			$this->db->bump($room['id']);
		});
	}

	#[NoAdminRequired]
	public function removeMember(string $token, string $uid): JSONResponse {
		return $this->answer(function () use ($token, $uid): void {
			[$room, $me] = $this->access->moderator($token);
			if ($room['kind'] === 'direct') {
				throw new Refused('between_two');
			}
			if ($uid === $room['owner']) {
				throw new Refused('owner_stays');
			}
			$this->db->delete('rtv_members', ['room_id' => $room['id'], 'uid' => $uid]);
			$this->db->delete('rtv_scrolls', ['room_id' => $room['id'], 'who' => $uid]);
			$this->meetings->expel($room, ['actor' => $uid]);
			$this->rooms->forget($room, $uid);
			$this->meetings->resettle($room, $me);
			$this->db->bump($room['id']);
		});
	}

	#[NoAdminRequired]
	public function admit(string $token, string $sid = '', bool $yes = true): JSONResponse {
		return $this->answer(function () use ($token, $sid, $yes): void {
			[$room] = $this->access->moderator($token);
			$w = ['room_id' => $room['id'], 'sid' => $sid, 'admitted' => 0];
			$yes ? $this->db->update('rtv_sessions', ['admitted' => 1], $w) : $this->db->delete('rtv_sessions', $w);
			$this->db->bump($room['id']);
		});
	}
}
