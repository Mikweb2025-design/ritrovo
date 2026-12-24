// Composes the presentation from the pictures of shots.mjs. node tests/store/cards.mjs <dir with pictures> <dir for the cards>
import { chromium } from 'playwright-core'
import { existsSync, readFileSync } from 'node:fs'
const [, , from, to, ...only] = process.argv, root = new URL('../../', import.meta.url).pathname
const data = (p, type) => `data:${type};base64,${readFileSync(p).toString('base64')}`
const pic = (n) => { const p = `${from}/${n}.png`, j = `${root}docs/screenshots/${n}.jpg`; return existsSync(p) ? data(p, 'image/png') : existsSync(j) ? data(j, 'image/jpeg') : '' }
const ratio = (n) => { if (!existsSync(`${from}/${n}.png`)) return 1; const b = readFileSync(`${from}/${n}.png`); return b.readUInt32BE(20) / b.readUInt32BE(16) }
const mark = readFileSync(root + 'img/app.svg', 'utf8').replace('fill="#fff"', 'fill="currentColor"')
const css = `
@font-face { font-family: B; src: url(${data(root + 'css/fonts/bricolage-grotesque-latin-wght-normal.woff2', 'font/woff2')}); font-weight: 200 800; }
* { box-sizing: border-box; margin: 0; } body { width: var(--w, 1600px); height: var(--h, 1000px); overflow: hidden; position: relative; font-family: B; color: #fff; background: #12142b; -webkit-font-smoothing: antialiased; }
h1 { font-size: 92px; line-height: .98; letter-spacing: -.035em; font-weight: 700; text-wrap: balance; } p { font-size: 31px; line-height: 1.32; color: #cfd2f3; font-weight: 420; text-wrap: pretty; } em { font-style: normal; color: #ffc65c; }
img { display: block; } .abs { position: absolute; } .shot { position: absolute; border-radius: 26px; overflow: hidden; box-shadow: 0 0 0 1.5px #ffffff2b, 0 50px 120px #04051499; } .shot img { position: absolute; }
.glow { position: absolute; border-radius: 50%; filter: blur(90px); } .logo { position: absolute; display: flex; align-items: center; gap: 13px; font-size: 29px; font-weight: 650; letter-spacing: -.02em; } .logo svg { width: 38px; height: 38px; color: #ffc65c; } .mk { display: block; color: #fff; } .mk svg { display: block; width: 100%; height: 100%; }
.soft { -webkit-mask: linear-gradient(90deg, #0000, #000 9%, #000 91%, #0000); }`
const logo = (s = 'left:80px;bottom:62px') => `<div class="logo" style="${s}">${mark}Round Table</div>`
/** A window onto a part of a picture: x, y, w of what is shown, in pixels of the 1600 wide original. */
const crop = (n, box, view, more = '') => { const k = box[2] / view[2]; return `<div class="shot" style="left:${box[0]}px;top:${box[1]}px;width:${box[2]}px;height:${box[3]}px;${more}"><img src="${pic(n)}" style="width:${1600 * k}px;left:${-view[0] * k}px;top:${-view[1] * k}px"></div>` }
const text = (x, y, w, h, p, size = 92) => `<div class="abs" style="left:${x}px;top:${y}px;width:${w}px"><h1 style="font-size:${size}px">${h}</h1><p style="margin-top:28px">${p}</p></div>`

const look = (n, name) => `<figure><img src="${pic('l-' + n)}"><figcaption>${name}</figcaption></figure>`
const cards = {
	// The room itself, seen from the door.
	cover: { html: `<img class="abs" src="${pic('table')}" style="width:1600px;left:0;top:64px">
		<div class="abs" style="inset:0;background:linear-gradient(#0c0d22 0, #0c0d22 12%, #0c0d2200 20%, #0c0d2200 73%, #0c0d22 83%)"></div>
		<div class="abs" style="left:0;right:0;top:50px;display:flex;justify-content:center;align-items:center;gap:22px;font-size:84px;font-weight:720;letter-spacing:-.04em"><span class="mk" style="width:86px;height:86px">${mark}</span>Round Table</div>
		<div class="abs" style="left:0;right:0;bottom:62px;text-align:center"><h1 style="font-size:66px">Everybody has a seat. <em>Nobody sits too long.</em></h1><p style="margin-top:16px">Video calls, rooms and chat for Nextcloud</p></div>` },
	sword: { html: `<img class="abs" src="${pic('sword')}" style="width:1600px;left:0;top:112px"><div class="abs" style="inset:0;background:linear-gradient(#0c0d22 0, #0c0d22 25%, #0c0d2200 28%, #0c0d2200 82%, #0c0d22 90%)"></div>
		<div class="abs" style="left:80px;right:80px;top:64px;display:flex;align-items:end;justify-content:space-between;gap:60px"><h1 style="flex:none;font-size:104px">The <em>sword</em> goes round</h1><p style="font-size:28px;max-width:460px">Whoever holds it has the word and passes it on.</p></div>${logo('left:80px;bottom:44px')}` },
	sky: { html: `<img class="abs" src="${pic('sky')}" style="width:1600px;left:0;top:112px"><div class="abs" style="inset:0;background:linear-gradient(#0c0d22 0, #0c0d22 19%, #0c0d2200 34%)"></div>
		<div class="abs" style="left:80px;right:80px;top:58px;display:flex;align-items:end;justify-content:space-between;gap:60px"><h1 style="flex:none;font-size:88px">End a meeting<br><em>with lanterns.</em></h1><p style="font-size:28px;max-width:540px">Everybody writes one thought. When the last one is lit, they all rise together.</p></div>`, noLogo: true },
	horn: { html: `<img class="abs" src="${pic('horn')}" style="width:1600px;left:0;top:112px"><div class="abs" style="inset:0;background:linear-gradient(#0c0d22 0, #0c0d22 19%, #0c0d2200 31%)"></div>
		<div class="abs" style="left:80px;right:80px;top:58px;display:flex;align-items:end;justify-content:space-between;gap:60px"><h1 style="flex:none;font-size:88px">Somebody missing?<br><em>Blow the horn.</em></h1><p style="font-size:28px;max-width:540px">They read why you need them and answer: in 2 minutes. You see the countdown.</p></div>`, noLogo: true },
	grail: { html: `<img class="abs" src="${pic('grail')}" style="width:1600px;left:0;top:112px"><div class="abs" style="inset:0;background:linear-gradient(#0c0d22 0, #0c0d22 19%, #0c0d2200 31%)"></div>
		<div class="abs" style="left:80px;right:80px;top:58px;display:flex;align-items:end;justify-content:space-between;gap:60px"><h1 style="flex:none;font-size:88px">Say what it is for.<br><em>Watch the grail fill.</em></h1><p style="font-size:28px;max-width:540px">It fills while you get there, and names what is still missing.</p></div>`, noLogo: true },
	seal: { html: `<img class="abs" src="${pic('seal')}" style="width:1600px;left:0;top:112px"><div class="abs" style="inset:0;background:linear-gradient(#0c0d22 0, #0c0d22 19%, #0c0d2200 31%)"></div>
		<div class="abs" style="left:80px;right:80px;top:58px;display:flex;align-items:end;justify-content:space-between;gap:60px"><h1 style="flex:none;font-size:88px">One decision.<br><em>Every hand on it.</em></h1><p style="font-size:28px;max-width:540px">The wax only sets when nobody is missing and nobody has said no.</p></div>`, noLogo: true },
	knight: { html: `<img class="abs" src="${pic('knight')}" style="width:1600px;left:0;top:176px"><div class="abs" style="inset:0;background:linear-gradient(#0c0d22 0, #0c0d22 19%, #0c0d2200 24%)"></div><div class="abs" style="left:-40px;top:160px;width:250px;height:76px;background:#0c0d22;filter:blur(9px)"></div>
		<div class="abs" style="left:80px;right:80px;top:52px;display:flex;align-items:end;justify-content:space-between;gap:60px"><h1 style="flex:none;font-size:86px">Does your decision<br><em>hold?</em></h1><p style="font-size:28px;max-width:560px">He names the three weakest points. Answer them all, and the black knight burns away.</p></div>`, noLogo: true },
	quests: { html: `<img class="abs" src="${pic('quests')}" style="width:1600px;left:0;top:100px"><div class="abs" style="inset:0;background:linear-gradient(#0c0d22 0, #0c0d22 20%, #0c0d2200 32%)"></div>
		<div class="abs" style="left:80px;right:80px;top:52px;display:flex;align-items:end;justify-content:space-between;gap:60px"><h1 style="flex:none;font-size:86px">What became of<br><em>your promises?</em></h1><p style="font-size:28px;max-width:560px">Every meeting opens with what the last one promised. One click turns a banner to gold.</p></div>`, noLogo: true },
	realm: { html: `<img class="abs" src="${pic('realm')}" style="width:1600px;left:0;top:100px"><div class="abs" style="inset:0;background:linear-gradient(#0c0d22 0, #0c0d22 20%, #0c0d2200 32%)"></div>
		<div class="abs" style="left:80px;right:80px;top:52px;display:flex;align-items:end;justify-content:space-between;gap:60px"><h1 style="flex:none;font-size:86px">See what you<br><em>are talking about.</em></h1><p style="font-size:28px;max-width:560px">Castles are settled, tents are open, volcanoes are dangers. Click on one to read the words it came from.</p></div>`, noLogo: true },
	joust: { html: `<img class="abs" src="${pic('joust')}" style="width:1600px;left:0;top:100px"><div class="abs" style="inset:0;background:linear-gradient(#0c0d22 0, #0c0d22 20%, #0c0d2200 32%)"></div>
		<div class="abs" style="left:80px;right:80px;top:52px;display:flex;align-items:end;justify-content:space-between;gap:60px"><h1 style="flex:none;font-size:86px">Two proposals.<br><em>One winner.</em></h1><p style="font-size:28px;max-width:560px">Choose in secret, read the reasons without names, choose again. Then the lances meet.</p></div>`, noLogo: true },
	merlin: { html: `<img class="abs" src="${pic('merlin')}" style="width:1600px;left:0;top:100px"><div class="abs" style="inset:0;background:linear-gradient(#0c0d22 0, #0c0d22 25%, #0c0d2200 37%)"></div>
		<div class="abs" style="left:80px;right:80px;top:58px;display:flex;align-items:end;justify-content:space-between;gap:60px"><h1 style="flex:none;font-size:92px">Merlin remembers<br><em>what you decided.</em></h1><p style="font-size:28px;max-width:540px">When you are about to contradict an earlier decision, the ball rises: what, when, and in whose words.</p></div>`, noLogo: true },
	chair: { html: `<img class="abs" src="${pic('chair')}" style="width:1600px;left:0;top:190px"><div class="abs" style="inset:0;background:linear-gradient(#0c0d22 0, #0c0d22 19%, #0c0d2200 30%, #0c0d2200 88%, #0c0d22)"></div>
		<div class="abs" style="left:80px;right:80px;top:58px;display:flex;align-items:end;justify-content:space-between;gap:60px"><h1 style="flex:none;font-size:92px">Not there?<br><em>Your chair speaks.</em></h1><p style="font-size:28px;max-width:560px">Leave a short video for a topic. It is played when that topic comes up, and the answers come back to you.</p></div>` , noLogo: true },
	stream: { html: `<div class="glow" style="width:1000px;height:800px;left:-200px;top:200px;background:#d8241f66"></div>${text(240, 56, 1200, 'You go <em style="color:#ff7a70">live</em>. They ask.', 'A few speak, everybody else watches. You decide which question goes on screen.', 92)}
		${crop('stream', [240, 268, 1120, 690], [0, 6, 1600])}`, noLogo: true },
	front: { html: `<div class="glow" style="width:900px;height:800px;left:760px;top:260px;background:#ff8a5c77"></div>${text(80, 70, 1440, 'Stand <em>in front of</em> your slides', 'Cut out of your camera, on your own computer. Everybody sees you point at it.')}
		${crop('front', [205, 318, 1190, 632], [18, 82, 1334])}`, noLogo: true },
	board: { html: `<div class="glow" style="width:900px;height:800px;left:100px;top:300px;background:#3fc1b455"></div>${text(80, 70, 1440, 'Think <em>with your hands</em>', 'One board for everybody, on paper or slate. Who comes later sees it all.')}
		${crop('board', [130, 330, 1340, 790], [16, 70, 1560])}`, noLogo: true },
	follow: { html: `<div class="glow" style="width:1000px;height:600px;left:300px;top:500px;background:#3fd0b466"></div>${text(80, 74, 1440, 'They speak Spanish.<br><em style="color:#6fe3cd">You hear yours.</em>', 'Original captions, translated captions, or translated and read aloud: your choice, sentence by sentence.', 100)}
		${crop('follow', [80, 490, 1440, 340], [250, 652, 1100], 'border-radius:44px')}${logo()}` },
	rooms: { html: `<style>.g{position:absolute;left:80px;right:80px;top:286px;bottom:50px;display:grid;grid-template-columns:repeat(5,1fr);grid-template-rows:repeat(3,1fr);gap:12px}figure{position:relative;border-radius:22px;overflow:hidden;box-shadow:0 0 0 1.5px #ffffff2b}figure img{width:100%;height:100%;object-fit:cover}figcaption{position:absolute;left:0;right:0;bottom:0;padding:44px 20px 14px;font-size:21px;font-weight:620;background:linear-gradient(transparent,#000c)}</style>
		${text(80, 54, 1440, 'Tidy room? <em>Nineteen of them.</em>', 'For work and for knights. Worked out on your own computer; your real room never leaves it.', 96)}
		<div class="g">${[['Officeatdusk', 'Office at dusk'], ['Officeinthemountains', 'Office in the mountains'], ['Darkslate', 'Dark slate'], ['Panelledoffice', 'Panelled office'], ['Artgallery', 'Art gallery'], ['Newsstudio', 'News studio'], ['Brightpractice', 'Bright practice'], ['Morninglight', 'Morning light'], ['Receptionwithyourlogo', 'Reception with your logo'], ['Brightoffice', 'Bright office'], ['Wallofbooks', 'Wall of books'], ['Brickloft', 'Brick loft'], ['Recordingstudio', 'Recording studio'], ['Halloftheroundtable', 'Hall of the round table'], ['Knightschamber', 'Knight’s chamber']].map(([a, b]) => look(a, b)).join('')}</div>`, noLogo: true },
	chat: { html: `<div class="glow" style="width:1000px;height:800px;left:200px;top:260px;background:#6d5ce088"></div><div class="glow" style="width:600px;height:600px;left:1080px;top:300px;background:#ffc65c55"></div>
		${text(80, 62, 1440, 'Write now. <em>Talk with one click.</em>', 'Private, in groups, in threads. On your computer, and as an app on iPhone and Android.', 96)}
		<div class="shot" style="left:80px;top:306px;width:1180px;height:664px"><img src="${pic('chat')}" style="width:1180px;left:0;top:0"></div>
		<div class="shot" style="left:1170px;top:258px;width:342px;height:719px;border-radius:52px;box-shadow:0 0 0 11px #05060f,0 0 0 13px #ffffff3a,0 40px 110px #000c"><img src="${pic('chatphone')}" style="width:342px;left:0;top:0"></div>`, noLogo: true },
	looks: { html: `<style>.g{position:absolute;inset:0;display:grid;grid-template-columns:repeat(4,1fr);grid-template-rows:repeat(4,1fr);gap:10px;padding:10px}figure{position:relative;border-radius:20px;overflow:hidden}figure img{width:100%;height:100%;object-fit:cover;object-position:50% 40%}figcaption{position:absolute;left:0;right:0;bottom:0;padding:34px 18px 12px;font-size:21px;font-weight:620;background:linear-gradient(#0000,#000b)}.t{grid-area:2/2/4/4;background:#12142b;border-radius:20px;display:grid;align-content:center;justify-items:center;text-align:center;gap:20px;padding:30px}</style>
		<div class="g"><div class="t"><h1 style="font-size:80px">Be anywhere.<br><em>Look like art.</em></h1><p style="font-size:27px">13 living places, 15 filters, snow, hearts and gold dust.<br>Worked out on your own computer.</p></div>
		${[['Morningforest', 'Morning forest'], ['Painting', 'Painting'], ['Inorbit', 'In orbit'], ['Pencil', 'Pencil'], ['Hologram', 'Hologram'], ['Beachatsunset', 'Beach at sunset'], ['Underthesea', 'Under the sea'], ['Screenprint', 'Screen print'], ['Videotape', 'Video tape'], ['Cityatnight', 'City at night'], ['Pixels', 'Pixels'], ['Northernlights', 'Northern lights']].map(([n, l]) => look(n, l)).join('')}</div>` },
	whisper: { html: `<div class="glow" style="width:900px;height:700px;left:560px;top:240px;background:#6d5ce0aa"></div>
		${text(80, 74, 1300, 'Whisper to <em style="color:#b9a4ff">one</em> person', 'Your voice leaves the room and goes to one ear only. The others see that you whisper, not with whom.')}
		${crop('whisper', [200, 372, 1480, 832], [0, 60, 1600])}` , noLogo: true },
	stars: { html: `<img class="abs" src="${pic('stars')}" style="width:1800px;left:-60px;top:-140px;"><div class="abs" style="inset:0;background:linear-gradient(#0c0d2200 64%, #0c0d22 76%)"></div>
		<div class="abs" style="left:80px;right:80px;bottom:58px;display:flex;align-items:end;justify-content:space-between;gap:60px"><h1 style="flex:none;font-size:88px">See who <em>answers</em> whom</h1><p style="font-size:27px;max-width:520px">Talk more and you move to the middle. Light runs along the line when somebody replies.</p></div>`, noLogo: true },
	again: { html: `<div class="glow" style="width:1000px;height:500px;left:300px;top:560px;background:#ff8a5c66"></div>
		<div class="abs" style="left:0;right:0;top:86px;text-align:center"><h1 style="font-size:132px">“What was that?”</h1><p style="margin-top:26px">Press <em>R</em> and hear the last seconds again, a little faster, while the call goes on quietly.</p></div>
		${crop('again', [130, 420, 1340, 330], [300, 665, 840], 'border-radius:44px')}
		<p class="abs" style="left:0;right:0;bottom:120px;text-align:center;font-size:27px">Kept for 30 seconds in the memory of your window. Never stored, never sent.</p>`, noLogo: true },
	drops: { html: `<div class="glow" style="width:800px;height:800px;left:900px;top:60px;background:#4a3fd0aa"></div>
		${text(80, 150, 640, 'Agree now.<br><em>Meet less.</em>', 'Every topic has its place, as wide as its minutes. When all say “Fine with me”, it closes in gold and the meeting gets shorter.', 100)}
		${crop('plan', [800, 90, 900, 830], [1138, 122, 460])}${logo()}` },
	// The hall with the wooden table: the first thing you see of every room.
	hall: { html: `<img class="abs" src="${pic('plan')}" style="width:2350px;left:-34px;top:36px"><div class="abs" style="inset:0;background:linear-gradient(#0c0d22 0, #0c0d22 19%, #0c0d2200 33%, #0c0d2200 90%, #0c0d22)"></div>
		<div class="abs" style="left:80px;right:80px;top:58px;display:flex;align-items:end;justify-content:space-between;gap:60px"><h1 style="flex:none;font-size:92px">Take a seat at<br><em>the round table.</em></h1><p style="font-size:28px;max-width:560px">Your topics lie on it, as wide as their minutes. Everybody has a throne, and gold shows who is ready.</p></div>`, noLogo: true },
	home: { html: `<body style="background:#eef0fb"><style>h1{color:#12142b}p{color:#4a4e78}em{color:#5b4fd6}</style>${crop('home', [80, 300, 1440, 780], [150, 60, 1300], 'box-shadow:0 0 0 1.5px #12142b1f,0 50px 120px #12142b3d')}
		<div class="abs" style="left:80px;top:64px;width:1440px;display:flex;justify-content:space-between;align-items:end;gap:70px"><h1 style="flex:none;font-size:88px">Your rooms<br><em>at a glance</em></h1><p style="font-size:28px;max-width:560px">Every room is a small round table. You see what waits for you before you open it.</p></div>`, noLogo: true },
	calendar: { html: `<body style="background:#eef0fb"><style>h1{color:#12142b}p{color:#4a4e78}.logo{color:#12142b}.logo svg{color:#5b4fd6}em{color:#5b4fd6}</style>
		${crop('calendar2', [80, 330, 1440, 740], [520, 190, 1080], 'box-shadow:0 0 0 1.5px #12142b1f,0 50px 120px #12142b3d')}
		<div class="abs" style="left:80px;top:70px;width:1440px;display:flex;justify-content:space-between;align-items:end;gap:70px"><h1 style="flex:none;font-size:88px">One click in<br><em>your calendar</em></h1><p style="font-size:28px;max-width:620px">Adds the video call to the event and mails the link to everybody invited. Move the event, and the room follows.</p></div>`, noLogo: true },
	signs: { html: `<div class="glow" style="width:900px;height:700px;left:60px;top:240px;background:#ffc65c44"></div>
		${crop('signs', [-120, 300, 1200, 780], [250, 60, 1100])}
		<div class="abs" style="left:80px;top:74px;width:1440px"><h1>Say it without saying it</h1></div>
		<div class="abs" style="left:1130px;top:360px;width:400px;display:grid;gap:22px">${[['🐢', 'Slower, please'], ['🧭', 'I lost the thread'], ['🔈', 'Hard to hear'], ['⏩', 'We can move on']].map(([e, s]) => `<div style="display:flex;gap:18px;align-items:center;font-size:33px;font-weight:620"><span style="font-size:44px">${e}</span>${s}</div>`).join('')}<p style="font-size:27px;margin-top:20px">The speaker sees how many, never who.</p></div>${logo('left:1130px;bottom:62px')}` },
	minutes: { html: `<div class="glow" style="width:900px;height:800px;left:800px;top:100px;background:#ffc65c55"></div>
		${text(80, 130, 640, 'You talk.<br><em>The notes</em> write themselves.', 'What was said on every topic, what was decided, who does what until when. In Files and in everybody’s mail when the call ends.', 92)}
		<div class="shot" style="left:830px;top:70px;width:690px;height:1010px;background:#fff;border-radius:34px"><img src="${pic('minutes')}" style="width:690px;left:0;top:0"></div>${logo()}` },
	groups: { html: `<div class="glow" style="width:800px;height:700px;left:760px;top:200px;background:#3fc1b466"></div>
		${text(80, 150, 560, 'Split up.<br><em style="color:#5fe0d2">Come back</em> with results.', 'Groups work apart, ask for help, and show everybody what they found when they return.', 84)}
		${crop('groups', [700, 170, 1100, 660], [130, 70, 1470])}${logo()}` },
	poster: { html: `<div class="glow" style="width:900px;height:700px;left:100px;top:150px;background:#8a5ce088"></div>
		<div class="shot" style="left:70px;top:130px;width:940px;height:${Math.round(940 * ratio('poster'))}px;border-radius:30px"><img src="${pic('poster')}" style="width:940px;left:0;top:0"></div>
		<div class="abs" style="left:1070px;top:220px;width:470px"><h1 style="font-size:72px">Every meeting leaves a <em>poster</em></h1><p style="margin-top:28px;font-size:28px">A ring for every voice, a lamp for every decision. Share it with one click.</p></div>${logo('left:1070px;bottom:62px')}` },
	social: { w: 1280, h: 640, html: `<div class="abs" style="inset:0;background:#0c0d22"></div><img class="abs" src="${pic('table')}" class="soft" style="width:1056px;left:112px;top:40px"><div class="abs" style="inset:0;background:linear-gradient(#0c0d22 0, #0c0d22 14%, #0c0d2200 24%, #0c0d2200 76%, #0c0d22 87%)"></div>
		<div class="abs" style="left:0;right:0;top:30px;display:flex;justify-content:center;align-items:center;gap:16px;font-size:64px;font-weight:720;letter-spacing:-.04em"><span class="mk" style="width:66px;height:66px">${mark}</span>Round Table</div>
		<div class="abs" style="left:0;right:0;bottom:36px;text-align:center;font-size:36px;font-weight:620">Video calls for Nextcloud. <em>Everybody has a seat.</em></div>` },
}
const b = await chromium.launch({ channel: 'chrome' })
for (const [n, c] of Object.entries(cards)) {
	if (only.length && !only.includes(n)) continue
	const w = c.w ?? 1600, h = c.h ?? 1000, p = await b.newPage({ viewport: { width: w, height: h } })
	await p.setContent(`<style>${css}</style><style>:root{--w:${w}px;--h:${h}px}</style>${c.html}`); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(150)
	await p.screenshot({ path: `${to}/${n}.jpg`, type: 'jpeg', quality: 86 }); await p.close(); console.log('ok  ', n)
}
await b.close()
