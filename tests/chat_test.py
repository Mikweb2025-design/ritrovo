"""Who may read, write and be told what in the chat. Like api_test.py; the container name comes from ROUNDTABLE_DOCKER."""
import os, subprocess, sys, time
sys.argv = [sys.argv[0]]
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'api_test.py')).read().split('\nstart = ')[0]; exec(src)
BOX = os.environ.get('ROUNDTABLE_DOCKER', 'nc-roundtable')
def occ(*a, **e): return subprocess.run(['docker', 'exec', *sum([['-e', f'{k}={v}'] for k, v in e.items()], []), '-u', 'www-data', BOX, 'php', 'occ', *a], capture_output=True, text=True)
def sql(q): return subprocess.run(['docker', 'exec', BOX + '-db', 'psql', '-U', 'nc', '-d', 'nc', '-Atc', q], capture_output=True, text=True).stdout.strip()
def direct(a, b): return api('POST', '/chats/direct', {'uid': b}, a)
def chats(u): return {c['token']: c for c in api('GET', '/chats', None, u)[1]['chats']}
def say(t, u, text, **k): return api('POST', f'/r/{t}/messages', {'body': text, **k}, u)
def messages(t, u): return api('GET', f'/r/{t}/state', None, u)[1].get('messages', [])
def last(t, u): return [m for m in messages(t, u) if m['kind'] != 'system'][-1]
sql("delete from oc_rtv_rooms where kind='direct'"); occ('user:delete', 'tilda'); occ('user:add', '--password-from-env', 'tilda', OC_PASS=PW)

s, r = direct('anna', 'jonas'); T = r['token']; ok('a private conversation', s == 200, r)
ok('the same one from the other side', direct('jonas', 'anna')[1].get('token') == T); ok('nobody unknown', direct('anna', 'nobody-here')[0] == 404)
ok('opened but empty: only the opener sees it', T in chats('anna') and T not in chats('jonas'))
s, r = say(T, 'anna', 'Bring the lanterns'); ok('written', s == 200, r); ok('now it is there', chats('jonas').get(T, {}).get('unread') == 1)
M = last(T, 'jonas')['id']
ok('a third person cannot read', api('GET', f'/r/{T}/state', None, 'marco')[0] in (401, 404)); ok('or page back', api('GET', f'/r/{T}/older', None, 'marco')[0] in (401, 404))
ok('no third person at the table', api('POST', f'/r/{T}/members', {'members': ['marco']}, 'anna')[0] == 403)
ok('the other one cannot delete my words', api('DELETE', f'/r/{T}/messages/{M}', None, 'jonas')[0] == 403); ok('they are still there', last(T, 'anna')['body'] == 'Bring the lanterns')
_, r2 = api('POST', '/rooms', {'name': 'Elsewhere', 'members': ['marco']}, 'sofia'); E = r2['token']
for what, call_ in (('star', ('PUT', f'/r/{E}/messages/{M}/star', {'on': True})), ('forward', ('POST', f'/r/{E}/messages/{M}/forward', {'to': E}))): ok(f'no {what} through another room', api(*call_, 'sofia')[0] in (404, 405), api(*call_, 'sofia'))

note = lambda u: sql(f"select count(*) from oc_notifications where app='roundtable' and object_type='chat' and \"user\"='{u}'")
sql("delete from oc_notifications where app='roundtable'"); say(T, 'anna', 'Secret word'); ok('told once', note('jonas') == '1', note('jonas'))
api('DELETE', f'/r/{T}/messages/{last(T, "anna")["id"]}', None, 'anna'); ok('deleted words leave the notifications', note('jonas') == '0', note('jonas'))

say(T, 'anna', 'Gone at midnight zebra'); Z = last(T, 'anna')['id']; sql(f'update oc_rtv_messages set expires_at={int(time.time()) - 5} where id={Z}')
ok('expired: not in the preview', 'zebra' not in str(chats('jonas')[T]['last'])); ok('not in the search', 'zebra' not in str(api('GET', '/chats/search?q=zebra', None, 'jonas')[1]))
ok('not passed on', api('POST', f'/r/{T}/messages/{Z}/forward', {'to': T}, 'jonas')[0] == 404)

# later
s, r = direct('anna', 'tilda'); X = r['token']; say(X, 'tilda', 'My old secret')
now = int(time.time()); ok('planned', api('POST', f'/r/{X}/later', {'body': 'from tilda', 'at': now + 90}, 'tilda')[0] == 200)
sql(f"update oc_rtv_later set at={now - 5} where uid='tilda'"); occ('user:disable', 'tilda'); chats('anna'); ok('a blocked account says nothing', last(X, 'anna')['body'] == 'My old secret', last(X, 'anna'))
occ('user:enable', 'tilda')
api('POST', f'/r/{T}/later', {'body': 'on time', 'at': now + 90, 'thread': M}, 'anna'); sql(f"update oc_rtv_later set at={now - 5}, thread_id=999999 where uid='anna'"); chats('anna')
ok('a lost thread does not lose the words', last(T, 'anna')['body'] == 'on time', last(T, 'anna'))

# an account name given to somebody new
occ('user:delete', 'tilda'); occ('user:add', '--password-from-env', 'tilda', OC_PASS=PW)
ok('the new one sees nothing old', X not in chats('tilda')); s, r = direct('tilda', 'anna'); ok('and starts afresh', s == 200 and r['token'] != X, r)
c = chats('anna').get(X); ok('the old one stays with its reader', c and not c['self'], c)

# only inside the own groups
occ('group:add', 'lamps'); occ('group:adduser', 'lamps', 'anna'); occ('config:app:set', 'core', 'shareapi_only_share_with_group_members', '--value=yes'); time.sleep(5)
s1, s2 = direct('marco', 'tilda'), direct('marco', 'nobody-here'); ok('no strangers, and no word whether they exist', s1[0] == s2[0] == 404 and s1[1] == s2[1], (s1, s2)); occ('config:app:delete', 'core', 'shareapi_only_share_with_group_members')
time.sleep(5) # the server remembers settings for a moment
w = direct('marco', 'tilda'); ok('without the rule it works', w[0] == 200, w)

# push
k = 'B' + 'A' * 86
def put(u, n): return api('POST', '/push', {'endpoint': f'https://fcm.googleapis.com/fcm/send/{n}', 'p256dh': k, 'auth': 'A' * 22}, u)
sql('delete from oc_rtv_push'); ok('device known', put('anna', 'one')[0] == 200); put('jonas', 'one'); ok('one device, one person', sql('select uid from oc_rtv_push') == 'jonas', sql('select uid from oc_rtv_push'))
ok('no foreign addresses', api('POST', '/push', {'endpoint': 'https://example.org/x', 'p256dh': k, 'auth': 'A' * 22}, 'anna')[0] == 400)
occ('user:resetpassword', '--password-from-env', 'jonas', OC_PASS=PW); ok('a new password ends the messages on every device', sql('select count(*) from oc_rtv_push') == '0')
occ('user:delete', 'tilda'); occ('group:delete', 'lamps'); sql('delete from oc_rtv_push'); api('DELETE', f'/r/{E}', None, 'sofia'); print('FAILED', fails)
