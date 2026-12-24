#!/usr/bin/env python3
"""Makes the film from what film.mjs recorded. python3 cut.py <dir> <out.mp4>   (needs ffmpeg, numpy, playwright via node)"""
import json, os, subprocess, sys, wave
from concurrent.futures import ThreadPoolExecutor
import numpy as np
D, OUT = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2])
ROOT = os.path.abspath(os.path.dirname(__file__) + '/../..')
cuts = json.load(open(D + '/cuts.json')); os.makedirs(D + '/c', exist_ok=True)
FPS, XF = 30, 0.4
END = 'Round Table', 'For Nextcloud 32 to 35. Free, AGPL.'

# Pictures: background with the text for every scene, a rounded mask, two cards.
html = '''<style>@font-face{font-family:B;src:url(file://%s/css/fonts/bricolage-grotesque-latin-wght-normal.woff2);font-weight:200 800}
*{margin:0;box-sizing:border-box}body{width:1920px;height:1080px;color:#fff;font-family:B;background:radial-gradient(70%% 60%% at 50%% 112%%,#7a4a86,transparent 70%%),radial-gradient(90%% 80%% at 50%% 110%%,#494fae,transparent 70%%),#12142b}
.t{position:absolute;left:130px;right:130px;top:950px;display:flex;align-items:baseline;gap:30px}.t b{font-size:44px;font-weight:700;letter-spacing:-.01em;white-space:nowrap}.t span{font-size:28px;color:#d3d6f0;font-weight:420}
.k{height:100%%;display:grid;place-content:center;justify-items:center;text-align:center;gap:26px}.k img{width:150px}.k h1{font-size:132px;font-weight:750;letter-spacing:-.03em;line-height:1}.k p{font-size:42px;color:#ffd98a}</style>''' % ROOT
pages = {c['id']: f'<div class="t"><b>{c["title"]}</b><span>{c["text"]}</span></div>' for c in cuts}
logo = f'<img src="file://{ROOT}/img/app.svg">'
pages['intro'] = f'<div class="k">{logo}<h1>Round Table</h1><p>The best meeting is the shorter one</p></div>'
pages['outro'] = f'<div class="k">{logo}<h1>{END[0]}</h1><p>{END[1]}</p></div>'
json.dump({k: html + v for k, v in pages.items()}, open(D + '/pages.json', 'w'))
open(D + '/pages.mjs', 'w').write('''import{chromium}from'%s/node_modules/playwright-core/index.mjs';import fs from'node:fs';const D='%s';const b=await chromium.launch({channel:'chrome'});const p=await b.newPage({viewport:{width:1920,height:1080}});
for(const[k,h]of Object.entries(JSON.parse(fs.readFileSync(D+'/pages.json')))){fs.writeFileSync(D+'/p.html','<!doctype html><meta charset=utf8>'+h);await p.goto('file://'+D+'/p.html');await p.evaluate(()=>document.fonts.ready);await p.screenshot({path:`${D}/c/${k}.png`})}
await p.setViewportSize({width:1536,height:864});await p.setContent('<body style="margin:0;background:#000"><div style="height:864px;background:#fff;border-radius:22px">');await p.screenshot({path:D+'/c/mask.png'});await b.close()''' % (ROOT, D))
subprocess.run(['node', D + '/pages.mjs'], check=True)

def scene(c):
    if c['id'] in ('intro', 'outro'):
        d = 3.4; o = f'{D}/c/{c["id"]}.mp4'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-loop', '1', '-t', str(d), '-i', f'{D}/c/{c["id"]}.png', '-r', str(FPS), '-pix_fmt', 'yuv420p', '-c:v', 'h264_videotoolbox', '-b:v', '14M', o], check=True); return o, d
    f = c['frames']; t0 = f[0][1]
    def film(t):  # real time -> film time, without the waits
        return t - t0 - sum(max(0, min(t, b) - a) for a, b in c['skips'] if t > a)
    total = film(c['end']); lines = []
    for i, (n, t) in enumerate(f):
        d = (film(f[i + 1][1]) if i + 1 < len(f) else total) - film(t)
        if d > 0.0005: lines += [f"file '{D}/f/{c['id']}/{n}'", f'duration {d:.4f}']
        last = n
    lines.append(f"file '{D}/f/{c['id']}/{last}'")
    open(f'{D}/c/{c["id"]}.txt', 'w').write('\n'.join(lines)); o = f'{D}/c/{c["id"]}.mp4'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-loop', '1', '-i', f'{D}/c/{c["id"]}.png', '-f', 'concat', '-safe', '0', '-i', f'{D}/c/{c["id"]}.txt', '-loop', '1', '-i', f'{D}/c/mask.png',
        '-filter_complex', f'[1:v]fps={FPS},scale=1536:864:flags=lanczos,format=rgb24[v];[2:v]fps={FPS},format=gray[m];[v][m]alphamerge[r];[0:v]fps={FPS}[b];[b][r]overlay=192:52:shortest=0,format=yuv420p',
        '-t', f'{total:.3f}', '-c:v', 'h264_videotoolbox', '-b:v', '16M', o], check=True)
    return o, total
allc = [{'id': 'intro'}] + cuts + [{'id': 'outro'}]
with ThreadPoolExecutor(3) as ex: parts = list(ex.map(scene, allc))
for c, (_, d) in zip(allc, parts): print(c['id'], round(d, 1), end='  ')
total = sum(d for _, d in parts) - XF * (len(parts) - 1); print('\ntotal', round(total, 1))

# Music: slow pads and a soft bell, made here, so nobody else holds rights in it.
SR = 44100; T = np.arange(int(SR * (total + 1))) / SR; L = np.zeros_like(T); R = np.zeros_like(T); bar = 4.8
hz = lambda m: 440 * 2 ** ((m - 69) / 12); rng = np.random.default_rng(4)
chords = [[45, 57, 60, 64, 71], [41, 53, 60, 64, 69], [48, 55, 60, 67, 71], [43, 55, 59, 62, 69]]
for k in range(int(total / bar) + 1):
    a, b = int(k * bar * SR), min(len(T), int((k * bar + bar + 2.2) * SR)); x = T[a:b] - k * bar
    env = np.clip(x / 1.6, 0, 1) * np.clip((bar + 2.2 - x) / 2.2, 0, 1)
    for i, m in enumerate(chords[k % 4]):
        for det, g in ((-0.12, (1, .5)), (0.13, (.5, 1))):
            w = sum(np.sin(2 * np.pi * (hz(m) + det) * h * x) / h ** 2.1 for h in (1, 2, 3)) * env * (0.05 if i else 0.09)
            L[a:b] += w * g[0]; R[a:b] += w * g[1]
    if k:
        for j in range(8):
            if rng.random() < 0.62:
                s = int((k * bar + j * bar / 8) * SR); e = min(len(T), s + int(2.4 * SR))
                if s >= e: continue
                y = np.arange(e - s) / SR; f = hz(chords[k % 4][rng.integers(1, 5)] + 12); w = (np.sin(2 * np.pi * f * y) + .3 * np.sin(2 * np.pi * f * 2.76 * y) * np.exp(-y * 6)) * np.exp(-y * 2.6) * np.clip(y / .006, 0, 1) * 0.05; p = rng.random()
                L[s:e] += w * (1 - p * .7); R[s:e] += w * (.3 + p * .7)
fade = np.clip(T / 1.5, 0, 1) * np.clip((total - T) / 3, 0, 1); M = np.stack([L, R], 1) * fade[:, None]; M = M / np.abs(M).max() * 0.5
with wave.open(D + '/music.wav', 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((M * 32767).astype('<i2').tobytes())

args = ['ffmpeg', '-v', 'error', '-y']; fc = ''; at = parts[0][1]; prev = '[0:v]'
for o, _ in parts: args += ['-i', o]
for i in range(1, len(parts)):
    fc += f'{prev}[{i}:v]xfade=transition=fade:duration={XF}:offset={at - XF:.3f}[x{i}];'; prev = f'[x{i}]'; at += parts[i][1] - XF
subprocess.run(args + ['-i', D + '/music.wav', '-filter_complex', fc.rstrip(';'), '-map', prev, '-map', f'{len(parts)}:a', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-shortest', OUT], check=True)
print(OUT, round(os.path.getsize(OUT) / 1e6, 1), 'MB')
