export interface Stance { id: string, name: string, stance: '' | 'ok' | 'talk', callMe: boolean, remark: string }
export interface Point { id: number, title: string, minutes: number, owner: string, ownerName: string, state: 'open' | 'settled' | 'active' | 'done', startedAt: number, spent: number, stances: Stance[] }
export interface Film { id: number, actor: string, name: string, seconds: number, at: number, body: string, lang: string }
/** Left by somebody who can not come, for one topic. */
export interface Chair extends Film { pointId: number, playedAt: number, answers: Film[] }
export interface Moment { id: number, callId: number, pointId: number, kind: 'decision' | 'task' | 'question' | 'note', body: string, assignee: string, assigneeName: string, due: string, name: string, actor: string, at: number, inTasks: boolean, replaced: boolean, sealed: number, seal: string[], fate: '' | 'done' | 'dropped' }
export interface Horn { uid: string, name: string, why: string, at: number, reply: number, replyAt: number }
export interface Goal { text: string, by: string, left: string, won: number, need: number, judged: boolean, fill: number, yes: { id: string, name: string }[] }
export interface Seal { id: number, body: string, table: { id: string, name: string }[], hands: { id: string, name: string, yes: boolean, why: string }[] }
export interface Knight { id: number, state: 'summon' | 'fight' | 'done', body: string, by: string, maySend: boolean, blows: { text: string, state: 'open' | 'weigh' | 'back' | 'parried' | 'stands', answer: string, by: string, reply: string }[] }
export interface Mirror { id: number, state: 'write' | 'read' | 'open' | 'whole' | 'broken', body: string, by: string, endsAt: number, mine: string | null, maySend: boolean, ready: string[], shards: { id: string, name: string, body: string }[], same: string, cracks: { what: string, versions: { who: string[], says: string }[], right: number }[] | null }
export interface Quest { id: number, body: string, who: string, whoName: string, due: string, at: number, fate: '' | 'done' | 'dropped', moved: boolean, may: boolean }
export interface Joust { id: number, state: 'first' | 'second' | 'done', a: string, b: string, by: string, mayGo: boolean, first: number, second: number, why: string, whys: { side: number, why: string }[], chose: number, of: number, end: { before: number[], after: number[], moved: number, winner: number } | null }
export interface Place { id: string, name: string, kind: 'idea' | 'agreed' | 'open' | 'risk', size: number, note: string, line: number, roads: string[], spot: number }
export interface Round { id: number, callId: number, question: string, sky: boolean, state: 'open' | 'revealed', at: number, count: number, mine: string | null, answers: { name: string, body: string }[] }
/** `pct` and `why` only once the well has been told. */
export interface Coin { id: string, name: string, pct?: number, why?: string }
export interface Message { ticks?: Record<number, string>, was?: boolean, coins?: Coin[], id: number, actor: string, name: string, kind: 'text' | 'file' | 'system', body: string, meta: any, replyTo: number, at: number, edited: boolean, deleted: boolean, reacts: { e: string, by: string[] }[], thread: number, pinned: boolean, ends: number, wants?: boolean, votes?: Record<number, string[]>, replies: { n: number, at: number, who: string[] } | null }
export interface Member { id: string, name: string, role: 'owner' | 'moderator' | 'member' }
export interface Room { token: string, name: string, about: string, expire: number, kind: 'space' | 'meeting' | 'direct', hue: number, picture?: string, guests: boolean, lobby: boolean, hasPassword: boolean, startsAt: number, endsAt: number, plannedEnd: number, autoShrink: boolean, state: 'open' | 'cancelled', savedMin: number, hasCalendar: boolean, rev: number, link: string, owner: string }
export interface Line { id: number, actor: string, name: string, at: number, body: string, lang?: string, seconds?: number }
export interface Speech { can: boolean, live: boolean, tr: boolean, say?: string[], ai: boolean, sum: boolean, callId: number, ended: boolean, waiting: number, summary: string, summaryState: 0 | 1 | 2 | 3 | 4, minutes: boolean, due: boolean, lines: Line[] }
export interface GroupState { count: number, endsAt: number, task: string, free: boolean, help: number[], results: { group: number, body: string, name: string }[] }
export interface Ask { id: number, body: string, state: 'wait' | 'open' | 'live' | 'done' | 'no', at: number, anon: boolean, name: string, actor: string, mine: boolean, up: number, voted: boolean }
export interface Seat { sid: string, actor: string, name: string, hand: number, asked: boolean }
/** A livestream. `seat`: this window only watches. `seats` is known to those on stage. */
export interface Cast { live: boolean, since: number, seat: boolean, invited: boolean, watching: number, asks: Ask[], seats?: Seat[] }
/** Recording: `every` meeting of this room, `off` for this call, who does it right now, and whether a film still has to be finished. */
export interface Taped { every: boolean, off: boolean, on: { id: number, sid: string, name: string, since: number, auto: boolean }[], due: boolean }
export interface Raven { out: boolean, name: boolean, topic: boolean, decision: boolean, words: string, at: number, news: { kind: 'name' | 'word' | 'topic' | 'decision', hit: string, by: string, text: string, at: number }[] }
export interface State { changed?: number, outside: Outsider[], raven: Raven | null, herald: { callId: number, sent: number, done: number, mine: string } | null, tape: Taped, now: number, realm: { can: boolean, places: Place[] }, promises: number, cast: Cast | null, room: Room, me: { id: string, name: string, role: string, notify?: Level, fav?: boolean, lastRead?: number, stars?: number[], later?: Waiting[], recalls?: Record<number, number> | null }, pins: Message[], wells?: Message[], members: Member[], points: Point[], chairs: Chair[], startsIn: Record<string, number>, moments: Moment[], rounds: Round[], call: { id: number, startedAt: number, people: string[], transcript: boolean, grail: Goal | null, seal: Seal | null, horns: Horn[], ravens: { uid: string, name: string, at: number, rang: number }[], joust: Joust | null, knight: Knight | null, mirror: Mirror | null, quests: Quest[] | null, groups: GroupState | null } | null, speech: Speech, messages: Message[], lastId: number }
export interface Session { sid: string, actor: string, name: string, inCall: boolean, admitted: boolean, queue: number, joinedAt: number, group?: number, mic?: boolean, cam?: boolean, screen?: boolean, rec?: boolean, direct?: boolean, hand?: number, here?: boolean, typing?: number }
export interface HomePoint { id: number, title: string, minutes: number, state: Point['state'], mine: '' | 'ok' | 'talk', callMe: boolean }
export interface HomeRoom { token: string, name: string, kind: 'space' | 'meeting', hue: number, picture?: string, state: string, startsAt: number, endsAt: number, plannedEnd: number, savedMin: number, unread: number, live: { since: number, people: string[] } | null, points: HomePoint[], activeAt: number, role: string }
export interface Home { now: number, rooms: HomeRoom[], day: { title: string, start: number, end: number, location: string, token: string, allDay: boolean }[], savedMinutes: number, tasks: { id: number, title: string, due: string, room: string, token: string }[] }
/** `mail` is the address of somebody without an account. */
export interface Person { id: string, name: string, group?: boolean, mail?: string }
/** Somebody without an account who takes part: said yes, or was here through the invitation. */
export interface Outsider { id: string, name: string, yes: boolean }
export interface Invitee { reply: '' | 'yes' | 'no' | 'maybe', actor: string, id: number, email: string, name: string, post: 'wait' | 'sent' | 'failed' | 'cal', sentAt: number, seenAt: number, link: string }
export type Level = 'all' | 'mention' | 'none'
export interface Waiting { id: number, body: string, at: number, thread: number }
export interface Presence { s: string, icon: string, text: string }
/** A conversation in the list of the chat. */
export interface Talk { token: string, kind: 'space' | 'meeting' | 'direct', hue: number, picture?: string, name: string, with: string, self: boolean, status: Presence | null, unread: number, notify: Level, fav: boolean, folder?: string, may?: boolean, live: boolean, at: number, last: { id: number, mine: boolean, name: string, kind: string, body: string, voice: boolean } | null }
export interface Found extends Message { room: string, token: string }
