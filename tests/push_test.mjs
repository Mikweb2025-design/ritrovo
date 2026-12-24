// Opens a sealed notification the way a browser does (RFC 8291) and checks the signature of the server (RFC 8292). node tests/push_test.mjs [container]
import { execFileSync } from 'node:child_process'
import { createDecipheriv, createECDH, createPublicKey, hkdfSync, randomBytes, verify } from 'node:crypto'
const c = process.argv[2] ?? 'nc-roundtable', me = createECDH('prime256v1'); me.generateKeys()
const auth = randomBytes(16), pub = me.getPublicKey(), text = 'Anna: Hëllo 🎉', b = (x) => Buffer.from(x, 'base64url'); let bad = 0
const ok = (n, x) => { console.log(x ? 'ok   ' : 'FAIL ', n); if (!x) bad++ }
const php = `require '/var/www/html/lib/base.php'; $p = \\OCP\\Server::get(\\OCA\\RoundTable\\Service\\PushService::class); $u = fn ($s) => \\OCA\\RoundTable\\Service\\PushService::unb64($s);
$v = (new ReflectionMethod($p, 'vapid'))->invoke($p, 'https://web.push.apple.com/abc'); $bad = []; foreach (['https://evil.example/x', 'http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.evil.example/x', 'https://fcm.googleapis.com@evil.example/x', 'https://127.0.0.1/x', 'https://x.push.apple.com:22/x'] as $e) { try { $p->add('anna', $e, '${pub.toString('base64url')}', '${auth.toString('base64url')}'); $bad[] = $e; } catch (\\OCA\\RoundTable\\Exception\\Refused) {} }
echo json_encode(['sealed' => base64_encode($p::seal($argv[1], $u('${pub.toString('base64url')}'), $u('${auth.toString('base64url')}'))), 'vapid' => $v, 'key' => $p->publicKey(), 'bad' => $bad]);`
const out = JSON.parse(execFileSync('docker', ['exec', '-u', 'www-data', c, 'php', '-r', php, text], { encoding: 'utf8' }).split('\n').pop())
const s = Buffer.from(out.sealed, 'base64'), salt = s.subarray(0, 16), from = s.subarray(21, 86), rest = s.subarray(86)
const ikm = Buffer.from(hkdfSync('sha256', me.computeSecret(from), auth, Buffer.concat([Buffer.from('WebPush: info\0'), pub, from]), 32))
const cek = Buffer.from(hkdfSync('sha256', ikm, salt, 'Content-Encoding: aes128gcm\0', 16)), nonce = Buffer.from(hkdfSync('sha256', ikm, salt, 'Content-Encoding: nonce\0', 12))
const d = createDecipheriv('aes-128-gcm', cek, nonce); d.setAuthTag(rest.subarray(-16)); const plain = Buffer.concat([d.update(rest.subarray(0, -16)), d.final()])
ok('the phone can read it', plain.subarray(0, -1).toString() === text && plain.at(-1) === 2)
const [, jwt, k] = out.vapid.match(/^vapid t=(\S+), k=(\S+)$/), [h, p, sig] = jwt.split('.'), key = b(k), claim = JSON.parse(b(p))
ok('the server signs correctly', verify('sha256', Buffer.from(h + '.' + p), { key: createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: key.subarray(1, 33).toString('base64url'), y: key.subarray(33).toString('base64url') }, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }, b(sig)))
ok('for this push service and not for long', claim.aud === 'https://web.push.apple.com' && claim.exp - Date.now() / 1000 < 86400 && k === out.key)
ok('no other address is ever called', out.bad.length === 0); if (out.bad.length) console.log(out.bad)
process.exit(bad ? 1 : 0)
