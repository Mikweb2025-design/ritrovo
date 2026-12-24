"""End-to-end checks against a throwaway Nextcloud. ROUNDTABLE_URL, ROUNDTABLE_PASS; users anna, marco, sofia, jonas."""
import base64, json, os, re, sys, time, urllib.request, urllib.error
URL = os.environ.get('ROUNDTABLE_URL', 'http://localhost:8495'); PW = os.environ['ROUNDTABLE_PASS']
fails = 0
def req(method, path, body=None, user=None, headers=None, raw=False):
    h = {'Content-Type': 'application/json', 'OCS-APIRequest': 'true', **(headers or {})}
    if user: h['Authorization'] = 'Basic ' + base64.b64encode(f'{user}:{PW}'.encode()).decode()
    data = None if body is None else (body if isinstance(body, bytes) else json.dumps(body).encode())
    r = urllib.request.Request(URL + path, data=data, method=method, headers=h)
    try:
        with urllib.request.urlopen(r, timeout=60) as x: s, t = x.status, x.read()
    except urllib.error.HTTPError as e: s, t = e.code, e.read()
    if raw: return s, t.decode('utf-8', 'replace')
    try: return s, json.loads(t)
    except Exception: return s, t.decode('utf-8', 'replace')[:300]
def api(m, p, b=None, u=None, h=None): return req(m, '/index.php/apps/roundtable/api' + p, b, u, h)
def ok(name, cond, info=''):
    global fails
    print(('ok   ' if cond else 'FAIL ') + name + ('' if cond else f'  -> {info}')); fails += 0 if cond else 1
def ics(user, token):
    s, t = req('REPORT', f'/remote.php/dav/calendars/{user}/personal/', b'<c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><c:calendar-data/></d:prop><c:filter><c:comp-filter name="VCALENDAR"/></c:filter></c:calendar-query>', user, {'Depth': '1', 'Content-Type': 'application/xml'}, raw=True)
    return next((b for b in re.findall(r'BEGIN:VCALENDAR.*?END:VCALENDAR', t, re.S) if 'roundtable-' + token in b), '')
def times(c): return re.findall(r'DT(?:START|END)[^:]*:(\S+)', c)
def join(tok, u=None, **k):
    s, j = api('POST', f'/r/{tok}/join', k, u); return s, ({'X-RoundTable-Sid': j['sid'], 'X-RoundTable-Key': j['key']} if s == 200 else j), j

start = (int(time.time()) // 3600 + 26) * 3600
s, r = api('POST', '/rooms', {'name': 'Launch plan', 'kind': 'meeting', 'members': ['marco', 'sofia'], 'start': start, 'autoShrink': True, 'calendar': True, 'guests': True, 'lobby': True, 'password': 'quiet-lamp',
    'points': [{'title': 'Budget', 'minutes': 20}, {'title': 'Date', 'minutes': 15, 'owner': 'marco'}, {'title': 'Name', 'minutes': 10}]}, 'anna')
ok('create meeting', s == 200, r); T = r['token']
s, st = api('GET', f'/r/{T}/state', None, 'anna'); ok('state', s == 200 and len(st['points']) == 3 and st['room']['hasCalendar'], st)
A = [p['id'] for p in st['points']]
a0, m0 = ics('anna', T), ics('marco', T)
ok('event with organiser', 'ORGANIZER' in a0 and 'LOCATION' in a0, a0[:300]); ok('invitee has the event', bool(m0), 'missing')
for u in ('anna', 'marco'): api('POST', f'/r/{T}/points/{A[0]}/stance', {'stance': 'ok'}, u)
_, st = api('GET', f'/r/{T}/state', None, 'anna'); ok('not settled by two of three', st['points'][0]['state'] == 'open')
api('POST', f'/r/{T}/points/{A[0]}/stance', {'stance': 'ok', 'remark': 'Fine with 12k'}, 'sofia')
_, st = api('GET', f'/r/{T}/state', None, 'anna')
ok('settled by all', st['points'][0]['state'] == 'settled'); ok('shrunk to 25 min', st['room']['endsAt'] - start == 1500 and st['room']['savedMin'] == 20, st['room'])
a1, m1 = ics('anna', T), ics('marco', T)
ok('organiser calendar shorter', times(a1) != times(a0), times(a1)); ok('invitee calendar shorter', times(m1) == times(a1) != times(m0), (times(m1), times(a1)))
tk = api('POST', f'/r/{T}/points/{A[0]}/stance', {'stance': 'talk'}, 'sofia')
_, st = api('GET', f'/r/{T}/state', None, 'anna'); ok('objection grows it back', st['room']['endsAt'] - start == 2700 and st['points'][0]['state'] == 'open', (tk, st['room']))
api('POST', f'/r/{T}/points/{A[2]}/stance', {'callMe': True}, 'sofia')
# permissions
ok('outsider sees nothing', api('GET', f'/r/{T}/state', None, 'jonas')[0] == 401); ok('anonymous without session', api('GET', f'/r/{T}/state')[0] == 401)
ok('member cannot change settings', api('PUT', f'/r/{T}', {'name': 'x'}, 'marco')[0] == 403); ok('member cannot cancel', api('POST', f'/r/{T}/cancel', {}, 'marco')[0] == 403)
ok('wrong password', join(T, name='Guest', password='nope')[0] == 403)
s, G, _ = join(T, name='Kim', password='quiet-lamp'); ok('guest joins lobby', s == 200, G)
ok('lobby blocks state', api('GET', f'/r/{T}/state', None, None, G)[0] == 403); ok('lobby sync says wait', api('POST', f'/r/{T}/sync', {}, None, G)[1].get('admitted') is False)
ok('guest cannot admit itself', api('POST', f'/r/{T}/admit', {'sid': G['X-RoundTable-Sid']}, None, G)[0] in (401, 403, 412))
ok('admit', api('POST', f'/r/{T}/admit', {'sid': G['X-RoundTable-Sid']}, 'anna')[0] == 200); s, gs = api('GET', f'/r/{T}/state', None, None, G); ok('guest inside', s == 200, gs)
ok('no mail address leaks', 'example.test' not in json.dumps(gs)); ok('stolen sid without key', api('GET', f'/r/{T}/state', None, None, {**G, 'X-RoundTable-Key': 'x' * 40})[0] == 401)
ok('guest cannot add points', api('POST', f'/r/{T}/points', {'title': 'x'}, None, G)[0] in (401, 403))
# foreign ids
_, r2 = api('POST', '/rooms', {'name': 'Other'}, 'jonas'); ok('foreign point id refused', api('POST', f'/r/{r2["token"]}/points/{A[0]}/go', {}, 'jonas')[0] == 404)
# call
s, HA, _ = join(T, 'anna'); s, HM, _ = join(T, 'marco')
s, y = api('POST', f'/r/{T}/sync', {'inCall': True, 'live': {'mic': True, 'talk': 90, 'hand': 1}}, 'anna', HA); ok('call starts', s == 200, y)
api('POST', f'/r/{T}/sync', {'inCall': True, 'live': {'mic': True, 'talk': 5, 'hand': 2}}, 'marco', HM)
_, y = api('POST', f'/r/{T}/sync', {'inCall': True, 'live': {'mic': True, 'talk': 90, 'hand': 1}}, 'anna', HA)
q = {x['actor']: x.get('queue') for x in y['sessions']}; ok('fair queue: quieter person first', q.get('marco') == 1 and q.get('anna') == 2, q); ok('speaking time stays private', 'talk' not in json.dumps(y['sessions']))
def notes(u): return [n['subject'] for n in req('GET', '/ocs/v2.php/apps/notifications/api/v2/notifications?format=json', None, u)[1]['ocs']['data'] if n['app'] == 'roundtable']
ok('call-me person is not rung at the start', not any('calling' in n for n in notes('sofia')), notes('sofia'))
api('POST', f'/r/{T}/points/{A[1]}/go', {}, 'anna'); api('POST', f'/r/{T}/points/{A[2]}/go', {}, 'anna'); ok('rung when the topic starts', any('Name' in n for n in notes('sofia')), notes('sofia'))
api('POST', f'/r/{T}/signal', {'signals': [{'to': HM['X-RoundTable-Sid'], 'data': {'t': 1}}]}, 'anna', HA); _, y = api('POST', f'/r/{T}/sync', {'inCall': True}, 'marco', HM); ok('signal delivered once', len(y['signals']) == 1 and api('POST', f'/r/{T}/sync', {'inCall': True}, 'marco', HM)[1]['signals'] == [])
_, us = req('GET', '/ocs/v2.php/apps/user_status/api/v1/statuses/anna?format=json', None, 'marco'); ok('status in a call', us['ocs']['data'].get('status') == 'busy', us)
api('POST', f'/r/{T}/moments', {'kind': 'decision', 'body': 'We call it Aurora'}, 'anna'); api('POST', f'/r/{T}/moments', {'kind': 'task', 'body': 'Print flyers', 'assignee': 'marco', 'due': '2027-01-15'}, 'anna')
_, h = api('GET', '/home', None, 'marco'); h['tasks'] = [x for x in h['tasks'] if x['token'] == T]; ok('task waits for consent', len(h['tasks']) == 1, h['tasks']); ok('foreign task refused', api('POST', f'/tasks/{h["tasks"][0]["id"]}', {}, 'anna')[0] == 404)
s, x = api('POST', f'/tasks/{h["tasks"][0]["id"]}', {}, 'marco'); ok('task added to Tasks', x.get('added') is True, x)
api('POST', f'/r/{T}/rounds', {'question': 'Which colour?'}, 'anna'); _, st = api('GET', f'/r/{T}/state', None, 'anna'); R = st['rounds'][0]['id']
api('POST', f'/r/{T}/rounds/{R}/answer', {'body': 'Deep blue'}, 'marco'); _, st = api('GET', f'/r/{T}/state', None, 'anna'); ok('answers hidden, even for the owner', st['rounds'][0]['count'] == 1 and 'Deep blue' not in json.dumps(st))
api('POST', f'/r/{T}/rounds/{R}/reveal', {}, 'anna'); _, st = api('GET', f'/r/{T}/state', None, 'anna'); ok('reveal', st['rounds'][0]['answers'][0]['body'] == 'Deep blue')
api('POST', f'/r/{T}/messages', {'body': '<img src=x onerror=alert(1)> @Sofia Lindholm look'}, 'anna'); ok('mention notifies', any('mentioned' in n for n in notes('sofia')))
time.sleep(5)
_, before = api('GET', f'/r/{T}/state', None, 'anna'); CID = before['call']['id']
ok('end call', api('POST', f'/r/{T}/call/end', {}, 'anna')[0] == 200); _, st = api('GET', f'/r/{T}/state', None, 'anna')
api('POST', f'/r/{T}/sync', {'inCall': True, 'callId': CID}, 'marco', HM); ok('a late heartbeat does not restart an ended call', api('GET', f'/r/{T}/state', None, 'anna')[1]['call'] is None)
f = [m for m in st['messages'] if m['kind'] == 'file']; ok('minutes saved and shared', len(f) == 1 and 'uid' not in f[0]['meta'], f)
s, md = req('GET', f'/index.php/apps/roundtable/api/r/{T}/files/{f[0]["id"]}', None, 'marco', raw=True) if f else (0, ''); ok('minutes content', 'We call it Aurora' in md and 'Deep blue' in md, md); print(md)
_, us = req('GET', '/ocs/v2.php/apps/user_status/api/v1/statuses/anna?format=json', None, 'marco'); ok('status restored', 'In a call' not in json.dumps(us), us)
ok('files listing stays at home', api('GET', '/files?path=/../../marco/files', None, 'anna')[0] in (404, 200) and 'marco' not in json.dumps(api('GET', '/files?path=/../../marco/files', None, 'anna')[1]))
s, sl = api('POST', '/slots', {'members': ['marco'], 'minutes': 30, 'tz': 'Europe/Berlin'}, 'anna'); ok('free slots', s == 200 and len(sl) > 0, sl)
ok('cancel', api('POST', f'/r/{T}/cancel', {}, 'anna')[0] == 200); c = ics('marco', T); ok('invitee sees the cancellation', c == '' or 'CANCELLED' in c, c[:600])
ok('unsigned media request refused', api('POST', '/signaling/backend/ocs/v2.php/apps/spreed/api/v1/signaling/backend', {'type': 'auth'})[1]['ocs']['data'].get('type') == 'error')
ok('search', T in json.dumps(req('GET', '/ocs/v2.php/search/providers/roundtable/search?term=Launch&format=json', None, 'anna')[1])); ok('search is private', T not in json.dumps(req('GET', '/ocs/v2.php/search/providers/roundtable/search?term=Launch&format=json', None, 'jonas')[1]))
ok('delete', api('DELETE', f'/r/{T}', None, 'anna')[0] == 200 and api('GET', f'/r/{T}/info', None, 'anna')[0] == 404)
print('failures:', fails); sys.exit(1 if fails else 0)
