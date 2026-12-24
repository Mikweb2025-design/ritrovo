import{aM as M,aN as O}from"./app-BhwGlpVx.mjs";const P=["none","soft","blur","studio","shelves","loft","winter","dusk","aurora","sea","cosmos","rain","forest","beach","skyline","orbit","office","evening","plaster","reception","meeting","lounge","bookwall","brick","podcast","garden","stage","slate","gallery","news","panelled","clinic","alps","hall","chamber","own"],U=["none","warm","cool","mono","film","dream","comic","neon","vintage","sketch","paint","pop","pixel","vhs","holo","heat"],D=["none","snow","gold","hearts","petals","fireflies","bubbles"],_={back:"none",filter:"none",light:!1,aura:!1,air:"none",power:1},T=["dusk","aurora","sea","cosmos","rain","studio","shelves","winter","loft","forest","beach","skyline","orbit"],X=["office","evening","alps","plaster","slate","reception","meeting","lounge","panelled","bookwall","gallery","clinic","brick","garden","podcast","news","stage"],C=["hall","chamber"],te=T,E=o=>X.includes(o)||C.includes(o),j=(o,s=!1)=>M(`img/places/${o}${s?"-s":""}.jpg`),x=[.664,.262,.28,.258];let W=null;const z=()=>W??=new Promise(o=>{let s="";try{s=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(document.getElementById("initial-state-core-capabilities").value),a=>a.charCodeAt(0)))).theming?.logo??""}catch{}if(!s||s.includes("/core/img/"))return o(null);const t=new URL(s,location.href),i=t.pathname+t.search,e=new Image;e.onerror=()=>o(null),e.onload=async()=>{if(e.naturalWidth&&e.naturalHeight)return o(e);try{const a=new DOMParser().parseFromString(await(await fetch(i)).text(),"image/svg+xml").documentElement,r=(a.getAttribute("viewBox")??"").split(/[\s,]+/).map(Number);if(!(r[2]>0&&r[3]>0))return o(null);a.setAttribute("width","800"),a.setAttribute("height",String(800*r[3]/r[2]));const c=new Image;c.onload=()=>o(c),c.onerror=()=>o(null),c.src="data:image/svg+xml,"+encodeURIComponent(new XMLSerializer().serializeToString(a))}catch{o(null)}},e.src=i}),y=new Set,k=(o,s)=>{s?y.add(o):y.delete(o),document.documentElement.toggleAttribute("data-rtv-sign",y.size>0)};async function H(o){const s=document.createElement("canvas");s.width=o.width,s.height=o.height;const t=s.getContext("2d");t.drawImage(o,0,0);const i=await z();if(!i)return s;try{const[e,a,r,c]=[x[0]*s.width,x[1]*s.height,x[2]*s.width,x[3]*s.height],n=Math.min(r*.7/i.width,c*.56/i.height),h=Math.max(1,Math.round(i.width*n)),l=Math.max(1,Math.round(i.height*n)),v=document.createElement("canvas");v.width=h,v.height=l;const f=v.getContext("2d",{willReadFrequently:!0});f.imageSmoothingQuality="high",f.drawImage(i,0,0,h,l);const m=f.getImageData(0,0,h,l).data;let q=0,g=0;for(let u=0;u<m.length;u+=4)m[u+3]>128&&(q+=(m[u]*.299+m[u+1]*.587+m[u+2]*.114)/255,g++);const p=g>h*l*.97;!p&&g&&q/g<.42&&(f.globalCompositeOperation="source-in",f.fillStyle="#fff3e0",f.fillRect(0,0,h,l));const G=e+(r-h)/2,N=a+(c-l)/2;t.imageSmoothingQuality="high",t.filter="blur(0.6px)",t.shadowColor=p?"#0009":"#ffd9a0aa",t.shadowBlur=p?8:16,t.shadowOffsetY=p?3:0,t.globalAlpha=.95,t.drawImage(v,G,N)}catch{}return s}const R=o=>T.includes(o),se=o=>R(o)||E(o);let A=null;const ie=()=>{if(A)return A;try{const o={..._,...JSON.parse(localStorage.getItem("roundtable.look")??"{}")};return{back:!P.includes(o.back)||o.back==="own"&&!L()?"blur":o.back,filter:U.includes(o.filter)?o.filter:"none",light:!!o.light,aura:!!o.aura,air:D.includes(o.air)?o.air:"none",power:o.power>=0&&o.power<=1?+o.power:1}}catch{return _}},oe=o=>{A=o;try{localStorage.setItem("roundtable.look",JSON.stringify(o))}catch{}};let w="";const L=()=>{try{return localStorage.getItem("roundtable.picture")||w}catch{return w}};async function ae(o){const s=await createImageBitmap(o),t=document.createElement("canvas"),i=Math.max(1280/s.width,720/s.height);t.width=1280,t.height=720,t.getContext("2d").drawImage(s,(1280-s.width*i)/2,(720-s.height*i)/2,s.width*i,s.height*i),w=t.toDataURL("image/jpeg",.82);try{localStorage.setItem("roundtable.picture",w)}catch{}}const Y=`#version 300 es
precision highp float;
uniform vec3 res; uniform float time, phase, late, loud, shift; uniform int world;
`,V=`#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`,K=Y+`out vec4 o;
`+O+`
vec3 studio(vec2 uv, vec2 q) {
	float floor_ = smoothstep(.80, .83, uv.y), n = fbm(q * 3.) * .06;
	vec3 wall = mix(vec3(.20, .23, .34), vec3(.42, .36, .42), uv.y) + n;
	vec2 l = q - vec2(1.42, .26); wall += vec3(1., .66, .34) * exp(-dot(l, l) * 5.) * .85;
	vec2 b = q - vec2(.22, .55); wall += vec3(.32, .42, 1.) * exp(-dot(b, b) * 6.) * .5;
	vec3 c = mix(wall, vec3(.20, .13, .13) + noise(vec2(q.x * 3., uv.y * 60.)) * .06 + wall * .16, floor_);
	float pole = smoothstep(.006, .002, abs(q.x - 1.42)) * step(.30, uv.y) * step(uv.y, .87); c = mix(c, vec3(.05), pole);
	float shade = smoothstep(.01, .0, max(abs(q.x - 1.42) - .07 - (uv.y - .19) * .35, abs(uv.y - .25) - .06)); c = mix(c, vec3(1., .84, .60), shade);
	for (int i = 0; i < 7; i++) { float k = float(i), a = -1.35 + k * .45 + sin(time * .3 + k) * .02; vec2 r = q - vec2(.24, .80); r = mat2(cos(a), -sin(a), sin(a), cos(a)) * r; float t = -r.y / .42; float w = .045 * sin(clamp(t, 0., 1.) * 3.14) ; c = mix(c, mix(vec3(.05, .20, .15), vec3(.16, .42, .27), t), smoothstep(.006, 0., abs(r.x) - w) * step(0., t) * step(t, 1.)); }
	c = mix(c, vec3(.50, .27, .20) * (1.1 - abs(q.x - .24) * 4.), smoothstep(.004, 0., max(abs(q.x - .24) - .075 + (uv.y - .8) * .2, abs(uv.y - .86) - .07)));
	return c;
}
vec3 shelves(vec2 uv, vec2 q) {
	float rows = 4.6, y = uv.y * rows + .2, row = floor(y), f = fract(y), z = 17. + 5. * hash(vec2(row, 3.));
	float x = q.x * z + row * 7.3, id = floor(x), h = hash(vec2(id, row)), tall = .56 + .30 * hash(vec2(id, row + 9.)), g = fract(x);
	vec3 wood = vec3(.24, .13, .085) * (.75 + .5 * noise(vec2(q.x * 3., uv.y * 90.)));
	vec3 ink = h < .2 ? vec3(.50, .15, .13) : h < .4 ? vec3(.14, .27, .38) : h < .6 ? vec3(.62, .47, .27) : h < .78 ? vec3(.16, .32, .25) : vec3(.70, .64, .54);
	float book = step(1. - tall, f + .08) * step(f, .92) * smoothstep(.0, .05, g) * smoothstep(1., .95, g) * step(.07, hash(vec2(id, row + 4.)));
	float band = smoothstep(.02, .0, abs(f - (1.1 - tall))) * step(.5, h) * .5;
	vec3 c = mix(vec3(.055, .032, .030), ink * (.45 + .75 * sin(g * 3.14)) + vec3(.9, .7, .3) * band, book);
	c = mix(c, wood * 1.25, step(.92, f)); c *= .62 + .38 * smoothstep(.0, .25, f);
	vec2 l = q - vec2(1.45, .1); return c * (.42 + 1.45 * exp(-dot(l, l) * 1.5)) * vec3(1.12, .96, .80);
}
vec3 winter(vec2 uv, vec2 q) {
	vec3 c = mix(vec3(.030, .055, .15), vec3(.20, .28, .47), pow(uv.y, 1.2)) + vec3(.8, .9, 1.) * stars(q, 30.) * (1. - uv.y);
	vec2 m = q - vec2(1.36, .22); c += vec3(1., .95, .82) * (smoothstep(.062, .055, length(m)) * .85 + exp(-dot(m, m) * 22.) * .22);
	for (int i = 0; i < 3; i++) {
		float k = float(i), z = 7. - k * 1.7, gx = q.x * z + k * 5.3, id = floor(gx), g = fract(gx) - .5, h = hash(vec2(id, k)), base = .74 + k * .075 + .03 * sin(q.x * (2. + k) + k * 2.);
		float tip = base - (.13 + .10 * h) * (1. + k * .35), t = (uv.y - tip) / (base - tip), wide = clamp(t, 0., 1.) * .17 + fract(t * 4.) * .10;
		float tree = smoothstep(.02, 0., abs(g - (h - .5) * .3) - wide) * step(0., t) * step(t, 1.05) * step(.25, h);
		vec3 far = mix(vec3(.13, .20, .33), vec3(.035, .075, .12), k * .5);
		c = mix(c, far + vec3(.35, .42, .52) * smoothstep(.55, .15, fract(t * 4.)) * .35, tree);
		c = mix(c, mix(vec3(.38, .47, .66), vec3(.72, .79, .92), k * .5) * (1. - (uv.y - base) * .8), smoothstep(-.002, .004, uv.y - base));
	}
	for (int i = 0; i < 4; i++) { float s = 7. + float(i) * 5.; vec2 g = vec2(q.x + sin(time * .4 + float(i)) * .03, uv.y - time * (.055 - .007 * float(i))) * s, id = floor(g), f = fract(g) - .5; float h = hash(id + float(i) * 31.); vec2 d = f - (vec2(hash(id + 2.), hash(id + 5.)) - .5) * .7; c += vec3(.9, .95, 1.) * smoothstep(.10, .02, length(d)) * step(.45, h) * (.85 - .14 * float(i)); }
	return c;
}
vec3 loft(vec2 uv, vec2 q) {
	vec3 c = mix(vec3(.80, .74, .67), vec3(.62, .55, .50), uv.y) * (.93 + .12 * fbm(q * 5.));
	vec2 s = q; s.x += uv.y * .42; vec2 w = (s - vec2(.95, .46)) / vec2(.62, .36);
	float pane = smoothstep(1., .96, abs(w.x)) * smoothstep(1., .95, abs(w.y)) * smoothstep(.02, .05, abs(w.x)) * smoothstep(.04, .08, abs(w.y));
	float leaf = 0.; for (int i = 0; i < 6; i++) { float k = float(i); vec2 r = s - vec2(.62 + k * .13 + sin(time * .35 + k) * .015, .42 + .16 * sin(k * 2.4)); float a = k * 1.1 + sin(time * .4 + k) * .06; r = mat2(cos(a), -sin(a), sin(a), cos(a)) * r; leaf = max(leaf, smoothstep(1.1, .7, length(r / vec2(.10, .035)))); }
	c *= mix(vec3(.60, .60, .70), vec3(1.22, 1.08, .86), pane * (1. - leaf * .75));
	return mix(c, vec3(.40, .27, .20) * (.8 + .3 * noise(vec2(q.x * 2., uv.y * 70.))), smoothstep(.885, .89, uv.y));
}
vec3 forest(vec2 uv, vec2 q) {
	vec3 c = mix(vec3(.62, .78, .58), vec3(.20, .36, .24), uv.y);
	c += vec3(1., .92, .55) * exp(-dot(q - vec2(1.15, .12), q - vec2(1.15, .12)) * 3.) * .6;
	for (int i = 0; i < 4; i++) {
		float k = float(i), z = 9. - k * 1.9, gx = q.x * z + k * 7.7, id = floor(gx), g = fract(gx) - .5, h = hash(vec2(id, k + 2.));
		float x = g - (h - .5) * .5 + (noise(vec2(uv.y * 3. + h * 9., id)) - .5) * .12, w = (.045 + .05 * h) * (1. + k * .32) * (1. + .5 * smoothstep(.6, 1., uv.y));
		vec3 bark = mix(vec3(.34, .48, .36), vec3(.075, .10, .065), k / 3.) * (.8 + .5 * noise(vec2(q.x * 60., uv.y * 7.)));
		c = mix(c, bark + vec3(.25, .22, .08) * smoothstep(0., w, x) * (1. - k * .2), smoothstep(w, w - .02, abs(x)) * step(.22, h));
		float leaf = fbm(q * (5. + k * 1.6) + vec2(sin(time * .25 + k) * .05, k * 11.));
		c = mix(c, mix(vec3(.45, .66, .28), vec3(.07, .20, .08), k / 3.) * (.6 + leaf), smoothstep(.02, .10, leaf - .36 - uv.y * 1.1 + k * .04));
	}
	float a = atan(q.x - 1.2, uv.y + .35), ray = noise(vec2(a * 14., time * .10)) * noise(vec2(a * 31. + 3., time * .16));
	c += vec3(1., .90, .55) * ray * ray * 1.6 * exp(-uv.y * 1.3);
	float fern = uv.y - .86 - .05 * noise(vec2(q.x * 9., 1.)) - .03 * noise(vec2(q.x * 40., 4.)); c = mix(c, vec3(.05, .15, .06) * (1. + 1.2 * noise(q * 26.)), smoothstep(0., .02, fern));
	return c;
}
vec3 beach(vec2 uv, vec2 q) {
	float sea_ = .56; vec2 s = vec2(1.28, .50); vec3 warm = vec3(1., .62, .34);
	vec3 c = mix(vec3(.25, .30, .58), mix(vec3(.95, .50, .46), vec3(1., .80, .52), smoothstep(.30, .56, uv.y)), smoothstep(0., .45, uv.y));
	float cl = fbm(vec2(q.x * 1.5 + time * .008, uv.y * 7.)); c = mix(c, vec3(1., .74, .62), smoothstep(.5, .75, cl) * .55 * step(uv.y, sea_));
	float d = length(q - s); c += vec3(1., .85, .55) * (smoothstep(.085, .078, d) + exp(-d * d * 9.) * .45);
	if (uv.y > sea_) {
		float e = (uv.y - sea_) / (1. - sea_), wave = noise(vec2(q.x * (16. - 11. * e), e * 60. - time * 1.1)), gx = (q.x - s.x) / (.06 + e * .32), glit = exp(-gx * gx);
		c = mix(vec3(.80, .50, .46), vec3(.08, .27, .38), smoothstep(0., .7, e)) * (.78 + .35 * wave) + warm * glit * smoothstep(.52, .85, wave) * 1.1;
		float shore = .70 + .035 * sin(q.x * 2.2 + 1.) + .022 * sin(time * .5 + q.x * 1.3), sand = smoothstep(shore, shore + .012, e);
		c = mix(c, vec3(1., .95, .9), smoothstep(.05, 0., abs(e - shore)) * (.45 + .5 * noise(vec2(q.x * 30., time * .4))));
		c = mix(c, vec3(.74, .55, .42) * (.86 + .22 * noise(q * 80.)) * (1. - .25 * smoothstep(shore + .12, shore, e)), sand);
	}
	for (int i = 0; i < 7; i++) { float k = float(i), a = -2.6 + k * .42 + sin(time * .5 + k) * .03; vec2 r = q - vec2(.06, .20); r = mat2(cos(a), -sin(a), sin(a), cos(a)) * r; float t = r.x / .46, y = r.y - t * t * .16; c = mix(c, vec3(.09, .12, .10), smoothstep(.007, 0., abs(y) - .032 * sin(clamp(t, 0., 1.) * 3.14) * (.6 + .4 * step(.35, fract(t * 22.)))) * step(0., t) * step(t, 1.)); }
	float tr = abs(q.x - .06 + (uv.y - .2) * .10 + sin(uv.y * 3.) * .02) - .014 - uv.y * .008; c = mix(c, vec3(.11, .09, .08), smoothstep(.004, 0., tr) * step(.19, uv.y) * step(uv.y, .93));
	return c;
}
vec3 skyline(vec2 uv, vec2 q) {
	vec3 c = mix(vec3(.025, .03, .10), vec3(.34, .17, .34), pow(uv.y, 1.6)) + stars(q, 30.) * vec3(.7, .8, 1.) * (1. - uv.y) * .8;
	for (int i = 0; i < 4; i++) {
		float k = float(i), z = 8.5 - k * 1.5, gx = q.x * z + k * 3.1, id = floor(gx), g = fract(gx), h = hash(vec2(id, k)), top = .68 - .44 * h * h - .10 * hash(vec2(id, 7.)) + k * .085;
		float in_ = step(top, uv.y) * step(.03, g) * step(g, .97); vec3 wall = mix(vec3(.17, .12, .25), vec3(.030, .032, .075), k / 3.);
		vec2 w = vec2(g * 7., (uv.y - top) * (46. - k * 7.)), wi = floor(w), wf = fract(w); float on = step(.56, hash(wi + vec2(id * 13., k * 29.) + floor(time * .05 + hash(wi) * 9.))), pane = step(.2, wf.x) * step(wf.x, .8) * step(.25, wf.y) * step(wf.y, .8);
		vec3 lamp = hash(wi + id) < .7 ? vec3(1., .74, .38) : vec3(.55, .78, 1.);
		c = mix(c, wall + lamp * on * pane * (.35 + .20 * k), in_);
		c += vec3(1., .15, .12) * smoothstep(.013, .0, length(vec2((g - .5) / z, uv.y - top + .008))) * step(.72, h) * (.5 + .5 * sin(time * 2. + h * 30.));
	}
	return c + vec3(.95, .40, .30) * .10 * smoothstep(.55, 1., uv.y);
}
vec3 orbit(vec2 uv, vec2 q) {
	vec3 c = vec3(.004, .006, .016) + vec3(.9, .94, 1.) * (stars(q, 40.) + .6 * stars(q + 5., 75.));
	vec2 e = q - vec2(1.05, 2.02); float d = length(e), R = 1.45;
	if (d < R) {
		vec3 n = vec3(e / R, sqrt(max(0., 1. - d * d / (R * R)))); vec2 m = vec2(atan(n.x, n.z) * 2.2 + time * .010, n.y * 2.6);
		float land = smoothstep(.50, .56, fbm(m * 2.3 + 3.)), cl = smoothstep(.50, .78, fbm(m * 4. + vec2(time * .006, 2.) + fbm(m * 7.))), day = clamp(dot(n, normalize(vec3(.55, -.75, .35))) * 1.5 + .12, 0., 1.);
		vec3 g = mix(vec3(.03, .16, .42), mix(vec3(.15, .33, .14), vec3(.52, .42, .25), noise(m * 9.)), land); g = mix(g, vec3(.95), cl * .85) * (.04 + day);
		g += vec3(1., .75, .35) * land * (1. - cl) * smoothstep(.22, 0., day) * smoothstep(.62, .85, noise(m * 60.)) * .9; c = g + vec3(.25, .55, 1.) * pow(1. - n.z, 3.) * (.25 + day);
	} else c += vec3(.25, .55, 1.) * exp(-(d - R) * 26.) * .85;
	vec2 w = abs(uv - vec2(.5, .48)) - vec2(.455, .435); float fr = length(max(w + .06, 0.)) - .06, rib = abs(uv.x - .66) - .010;
	vec3 metal = vec3(.17, .19, .23) * (.75 + .4 * uv.y) + .05 * smoothstep(.012, 0., abs(fr - .02)); c = mix(c, metal, max(smoothstep(-.002, .002, fr), smoothstep(.002, -.002, rib)));
	vec2 b = vec2(fract(uv.x * 16.) - .5, (uv.y < .5 ? uv.y - .018 : uv.y - .965) * 9.); return c + .10 * smoothstep(.09, .06, length(b));
}
void main() {
	vec2 uv = gl_FragCoord.xy / res.xy, at = vec2(uv.x + (world == 0 ? 0. : shift), uv.y), q = vec2(at.x * res.x / res.y, uv.y);
	vec3 c = world < 5 ? sky(at) : world == 5 ? studio(uv, vec2(uv.x * res.x / res.y, uv.y)) : world == 6 ? shelves(uv, q) : world == 7 ? winter(uv, q) : world == 8 ? loft(uv, vec2(uv.x * res.x / res.y, uv.y)) : world == 9 ? forest(uv, q) : world == 10 ? beach(uv, vec2(uv.x * res.x / res.y, uv.y)) : world == 11 ? skyline(uv, q) : orbit(uv, vec2(uv.x * res.x / res.y, uv.y));
	o = vec4(world < 5 ? c / (1. + .22 * max(c - .55, 0.) * 4.) : c, 1.);
}`,J=`#version 300 es
precision highp float;
uniform sampler2D a, mask; uniform vec2 size, dir; uniform int first; out vec4 o;
void main() {
	vec2 uv = gl_FragCoord.xy / size; vec4 s = vec4(0.);
	for (int i = -7; i <= 7; i++) { float k = float(i); vec2 u = uv + dir * k / size; vec4 c = texture(a, u); float w = exp(-k * k / 24.) * ((first == 1 ? 1. - texture(mask, u).a : c.a) + .004); s += vec4(c.rgb * w, w); }
	o = vec4(s.rgb / s.a, clamp(s.a / 8.6, 0., 1.));
}`,S=`#version 300 es
precision highp float;
uniform sampler2D cam, mask, back, soft; uniform vec2 size; uniform float gain, time, voice, power, fire; uniform vec3 ambL, ambR; uniform int cut, filt, light, airy; out vec4 o;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float lum(vec3 c) { return dot(c, vec3(.299, .587, .114)); }
vec3 lit(vec3 c) { return light == 1 ? mix(vec3(lum(pow(c, vec3(1. / gain)))), pow(c, vec3(1. / gain)), 1.06) * vec3(1.02, 1., .975) : c; }
/** The finished picture at another point. Filters that look around use this one, so they never find the real room. */
vec3 at(vec2 u) { vec3 c = lit(texture(cam, u).rgb); return cut == 1 ? mix(texture(back, u).rgb, c, smoothstep(.45, .8, texture(mask, u).a)) : c; }
vec3 hue(float h) { return clamp(abs(fract(h + vec3(0., .667, .333)) * 6. - 3.) - 1., 0., 1.); }
/** One layer of things in the air; the last value says how much it covers. */
vec4 drift(vec2 q, float z, float speed, float seed, float often) {
	float up = airy == 3 || airy == 5 || airy == 6 ? 1. : -1.; vec2 g = vec2(q.x + sin(time * .5 + seed + q.y * 2.) * .05, q.y + up * time * speed) * z, id = floor(g), f = fract(g) - .5; float h = hash(id + seed);
	if (h > often) return vec4(0.);
	h /= often; vec2 d = f - (vec2(hash(id + seed + 2.), hash(id + seed + 5.)) - .5) * .5; float l = length(d), tw = .5 + .5 * sin(time * (1. + h * 2.) + h * 40.), r = .10 + .08 * h;
	if (airy == 1) return vec4(1., 1., 1., smoothstep(r, r * .25, l) * .92);
	if (airy == 2) { float st = exp(-abs(d.x * d.y) * 2600.) * smoothstep(.24, .0, l) + smoothstep(.05, .0, l); return vec4(vec3(1., .80, .38) * (1. + st * .4), min(1., st) * tw); }
	if (airy == 3) { vec2 p = vec2(d.x, -d.y + .02) / r * .95; float a = dot(p, p) - 1.; return vec4(mix(vec3(1., .25, .36), vec3(1., .55, .66), h) + .25 * smoothstep(.5, 0., length(p - vec2(-.45, .45))), smoothstep(.06, -.06, a * a * a - p.x * p.x * p.y * p.y * p.y) * .92); }
	if (airy == 4) { float a = time * (.6 + h) + h * 30.; vec2 p = mat2(cos(a), -sin(a), sin(a), cos(a)) * d; p.y /= .35 + .3 * abs(sin(a * 1.3)); return vec4(mix(vec3(1., .72, .80), vec3(1., .90, .93), h), smoothstep(r, r * .8, length(p)) * .92); }
	if (airy == 5) return vec4(.85, 1., .42, (exp(-l * l * 160.) * .9 + exp(-l * l * 22.) * .28 * smoothstep(.5, .3, l)) * tw);
	float ring = smoothstep(r * 1.25, r * 1.15, l) * smoothstep(r * .8, r * 1.2, l); return vec4(.6 + .4 * hue(h + d.x * 2. + time * .1), ring * .75 + smoothstep(.03, .0, length(d - vec2(-r, -r) * .5)) * .9);
}
vec3 fill(vec3 c, vec4 a) { return mix(c, a.rgb, clamp(a.a, 0., 1.)); }
void main() {
	vec2 uv = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / size, px = 1. / size; vec3 raw = texture(cam, uv).rgb, c = raw;
	if (light == 1) { // smooths skin, keeps edges
		vec3 s = c; float n = 1.;
		for (int i = 0; i < 8; i++) { float a = float(i) * .7854; vec3 t = texture(cam, uv + vec2(cos(a), sin(a)) * px * (i % 2 == 0 ? 5. : 2.5)).rgb; float w = exp(-dot(t - c, t - c) * 130.); s += t * w; n += w; }
		c = mix(c, s / n, .7);
	}
	c = lit(c); vec2 q = vec2(uv.x * size.x / size.y, uv.y);
	float seen = 1.; // filters that look at the camera again must not find the real room there
	if (cut == 1) {
		// the outline is coarse; the colours of the picture show where it really runs
		float m = 0., n = 0.; vec2 st = vec2(1. / 256., 1. / 144.) * 1.1;
		for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 u = uv + vec2(x, y) * st; vec3 d = texture(cam, u).rgb - raw; float w = exp(-dot(d, d) * 26.) + .02; m += texture(mask, u).a * w; n += w; }
		m = smoothstep(.36, .74, m / n); seen = smoothstep(.6, 1., m);
		vec3 b = texture(back, uv).rgb;
		// candles and the fire in the hearth never stand quite still
		if (fire > 0.) { float f = sin(time * 9.1 + sin(time * 4.7) * 2.3) * .6 + sin(time * 17.3 + uv.x * 40.) * .4; b *= 1. + fire * f * (.025 + .16 * smoothstep(.55, .95, b.r) * smoothstep(.12, .4, b.r - b.b)); }
		if (airy > 0) { b = fill(b, drift(q, 13., .045, 3., .5)); b = fill(b, drift(q, 8., .07, 17., .5)); }
		if (voice > .01) { float g = 0.; for (int i = 0; i < 12; i++) { float a = float(i) * .5236; g += texture(mask, uv + vec2(cos(a), sin(a) * 1.7) * (i % 2 == 0 ? .055 : .026)).a; } b += vec3(1., .74, .34) * pow(g / 12., 1.4) * voice * 1.5; }
		c = mix(b, c * mix(ambL, ambR, smoothstep(.25, .75, uv.x)) + b * m * (1. - m) * .5, m);
	}
	float l = lum(c); vec2 v = uv - .5; vec3 pure = c;
	if (filt == 1) c = mix(c, c * vec3(1.13, 1.01, .82) + vec3(.03, .012, 0.), .9);
	else if (filt == 2) c = mix(c, c * vec3(.88, 1., 1.16) + vec3(0., .012, .03), .9);
	else if (filt == 3) c = vec3(smoothstep(.02, .95, l));
	else if (filt == 4) { c = mix(vec3(l), c, .78); c = mix(vec3(.055, .045, .075), vec3(1., .955, .87), c); c *= 1. - dot(v, v) * .85; c += (hash(gl_FragCoord.xy + fract(time)) - .5) * .075; }
	else if (filt == 5) { vec3 g = vec3(0.); for (int i = 0; i < 12; i++) { float a = float(i) * 2.4, r = sqrt(float(i) + .5) * 5.5; vec2 u = uv + vec2(cos(a), sin(a)) * r * px; vec3 t = texture(cam, u).rgb; g += max(t - .35, 0.) * (cut == 1 ? smoothstep(.6, .9, texture(mask, u).a) : 1.); } c = 1. - (1. - c * .90) * (1. - g / 12. * vec3(.62, .44, .54)); c = mix(vec3(lum(c)), c, .92) + .015; }
	else if (filt == 8) { c = mix(vec3(l), c, .45); c = mix(vec3(.16, .09, .05), vec3(1., .92, .74), smoothstep(0., 1., c)); c *= 1. - pow(length(v) * 1.35, 3.) * .75; float scr = step(.9985, hash(vec2(floor(gl_FragCoord.x / 2.), floor(time * 9.)))); c += scr * .22 + (hash(gl_FragCoord.xy + fract(time * 3.)) - .5) * .06; }
	else if (filt == 9) { // pencil on paper
		vec2 e = px * 1.3; float a = lum(at(uv - e)), b = lum(at(uv + e)), d = lum(at(uv + vec2(e.x, -e.y))), f = lum(at(uv + vec2(-e.x, e.y))), k = length(vec2(b - a, d - f));
		vec2 g = gl_FragCoord.xy * 720. / size.y; float h1 = smoothstep(.25, .75, abs(fract((g.x + g.y) / 7.) - .5) * 2.), h2 = smoothstep(.25, .75, abs(fract((g.x - g.y) / 7.) - .5) * 2.), grain = hash(floor(g)) * .12;
		float ink = smoothstep(.03, .22, k) * .85 + (1. - h1) * smoothstep(.60, .25, l) * .42 + (1. - h2) * smoothstep(.38, .08, l) * .5; c = mix(vec3(.965, .945, .90) - grain * .4, vec3(.16, .17, .22), clamp(ink - grain, 0., 1.)); c = mix(c, c * (.55 + pure), .22);
	}
	else if (filt == 10) { // brush strokes: of four neighbourhoods the calmest one gives the colour
		vec3 best = c; float low = 9.; vec2 st = px * size.y / 720. * 2.;
		for (int k = 0; k < 4; k++) { vec2 dir = vec2(k % 2 == 0 ? 1. : -1., k < 2 ? 1. : -1.); vec3 m = vec3(0.), s = vec3(0.); for (int y = 0; y < 3; y++) for (int x = 0; x < 3; x++) { vec3 t = at(uv + vec2(x, y) * dir * st); m += t; s += t * t; } m /= 9.; s = abs(s / 9. - m * m); float va = s.r + s.g + s.b; if (va < low) { low = va; best = m; } }
		c = mix(vec3(lum(best)), best, 1.35); c = floor(c * 11. + .5) / 11. * .55 + c * .45; vec2 g = gl_FragCoord.xy * 720. / size.y; c *= .95 + .10 * hash(floor(vec2(g.x + g.y * .4, g.y - g.x * .4) / vec2(9., 2.)));
	}
	else if (filt == 11) { // screen print
		vec2 g = mat2(.8, -.6, .6, .8) * gl_FragCoord.xy * 720. / size.y / 7.; float dotted = length(fract(g) - .5); float t = l + (.33 - dotted) * .22; float side = step(.5, fract(time * .04)) ;
		vec3 dark = mix(vec3(.13, .10, .42), vec3(.30, .05, .32), side), mid = mix(vec3(.98, .28, .47), vec3(.10, .62, .74), side), hi = mix(vec3(1., .84, .28), vec3(1., .66, .74), side); c = t < .30 ? dark : t < .58 ? mid : t < .86 ? hi : vec3(1., .97, .90);
	}
	else if (filt == 12) { vec2 n = vec2(size.x / size.y, 1.) * 66., id = floor(uv * n), f = fract(uv * n) - .5; c = at((id + .5) / n); c = floor(c * 6. + .5) / 6.; c = mix(vec3(lum(c)), c, 1.35) * (1. - .28 * smoothstep(.36, .5, max(abs(f.x), abs(f.y)))); }
	else if (filt == 13) { // a worn tape
		float row = floor(uv.y * 240.), jerk = (hash(vec2(row, floor(time * 12.))) - .5) * .003, band = smoothstep(.05, 0., abs(fract(uv.y - time * .13) - .5)); vec2 u = uv + vec2(jerk + band * .018 * sin(uv.y * 240.), 0.);
		c = vec3(at(u + vec2(.0045, 0.)).r, at(u).g, at(u - vec2(.0045, 0.)).b); c = mix(vec3(lum(c)), c, 1.2) * vec3(1.06, .98, 1.04) + band * .10; c *= .90 + .10 * sin(uv.y * 240. * 6.283); c += (hash(gl_FragCoord.xy + fract(time * 7.)) - .5) * .09; c *= 1. - dot(v, v) * .5;
	}
	else if (filt == 14) { // a figure of light
		float jump = step(.97, hash(vec2(floor(time * 10.), floor(uv.y * 14.)))) * .02; vec2 u = uv + vec2(jump, 0.), e = px * 1.6; float a = lum(at(u - e)), b = lum(at(u + e)), k = abs(b - a), m = cut == 1 ? smoothstep(.45, .8, texture(mask, u).a) : 1.;
		vec3 light_ = vec3(.10, .75, 1.) * (lum(at(u)) * 1.05 + .06) + vec3(.55, 1., 1.) * smoothstep(.03, .25, k) * .8; light_ *= .78 + .22 * sin(uv.y * size.y * 1.4 * 720. / size.y - time * 9.); light_ *= .94 + .06 * sin(time * 31.);
		c = mix(cut == 1 ? pure * .8 : vec3(.01, .03, .07), (cut == 1 ? texture(back, u).rgb * .35 : vec3(.01, .03, .07)) + light_, m);
	}
	else if (filt == 15) { float t = clamp(l * 1.15, 0., 1.); c = t < .25 ? mix(vec3(.02, .0, .12), vec3(.30, .02, .55), t * 4.) : t < .5 ? mix(vec3(.30, .02, .55), vec3(.92, .15, .30), t * 4. - 1.) : t < .75 ? mix(vec3(.92, .15, .30), vec3(1., .68, .10), t * 4. - 2.) : mix(vec3(1., .68, .10), vec3(1., 1., .86), t * 4. - 3.); }
	else if (filt >= 6) {
		vec2 e = px * 1.4; float a = lum(texture(cam, uv - e).rgb), b = lum(texture(cam, uv + e).rgb), d = lum(texture(cam, uv + vec2(e.x, -e.y)).rgb), f = lum(texture(cam, uv + vec2(-e.x, e.y)).rgb), k = length(vec2(b - a, d - f)) * seen;
		if (filt == 6) { float q = floor(l * 5. + .5) / 5.; c = c / max(l, .04) * mix(l, q, .85); c = mix(vec3(lum(c)), c, 1.45); vec2 h = mat2(.7, -.7, .7, .7) * gl_FragCoord.xy / 5.; c -= (1. - smoothstep(.1, .3, length(fract(h) - .5) - .22 * (1. - l))) * .10 * step(l, .55); c *= 1. - smoothstep(.10, .24, k) * .85; }
		else c = c * .20 + vec3(.02, .01, .06) + mix(vec3(.15, .95, 1.), vec3(1., .25, .75), uv.x + .25 * sin(time * .6 + uv.y * 4.)) * smoothstep(.03, .26, k) * 1.5;
	}
	c = mix(pure, clamp(c, 0., 1.), power);
	if (airy > 0) { if (cut == 0) c = fill(c, drift(q, 9., .06, 17., .4)); c = fill(c, drift(q, 4.2, .11, 31., .30)); }
	o = vec4(clamp(c, 0., 1.), 1.);
}`;let I=null,d=0;const B=()=>I??=(async()=>{if(d&&performance.now()-d<15e3)throw new Error("segmentation failed a moment ago");const o=M("js/seg/");window.SelfieSegmentation||await new Promise((t,i)=>{const e=document.createElement("script");e.src=o+"selfie_segmentation.js",e.nonce=document.querySelector("script[nonce]")?.nonce??"",e.onload=()=>t(),e.onerror=()=>i(new Error("segmentation")),document.head.append(e)});const s=new window.SelfieSegmentation({locateFile:t=>o+(t.endsWith(".binarypb")?"graph.tflite":t)});return s.setOptions({modelSelection:1,selfieMode:!1}),await s.initialize(),s})().catch(o=>{throw I=null,(!d||performance.now()-d>15e3)&&(d=performance.now()),o});let F=Promise.resolve();const $=(o,s)=>{const t=F.then(async()=>{const i=await B();let e=!1;i.onResults(a=>{e||s(a.segmentationMask)}),await Promise.race([i.send({image:o}),new Promise((a,r)=>setTimeout(()=>r(new Error("outline takes too long")),4e3))]).finally(()=>{e=!0})});return F=t.catch(()=>{}),t},Q=(o,s)=>{try{const t=URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${o})`],{type:"text/javascript"})),i=new Worker(t);return i.onmessage=s,URL.revokeObjectURL(t),()=>i.terminate()}catch{const t=window.setInterval(s,o);return()=>clearInterval(t)}};class Z{constructor(s,t,i=!1){this.raw=s,this.look=t;const e=this.canvas.getContext("webgl2",{alpha:!1,antialias:!1,desynchronized:!1,powerPreference:"high-performance"});if(!e)throw new Error("no webgl");this.gl=e;const a=n=>{const h=e.createProgram();for(const[v,f]of[[e.VERTEX_SHADER,V],[e.FRAGMENT_SHADER,n]]){const m=e.createShader(v);e.shaderSource(m,f),e.compileShader(m),e.getShaderParameter(m,e.COMPILE_STATUS)||console.error("roundtable: look",e.getShaderInfoLog(m)),e.attachShader(h,m)}e.bindAttribLocation(h,0,"p"),e.linkProgram(h);const l=new Map;return{p:h,u:v=>(l.has(v)||l.set(v,e.getUniformLocation(h,v)),l.get(v))}};this.progs=i?{final:a(S)}:{scene:a(K),blur:a(J),final:a(S)},e.bindBuffer(e.ARRAY_BUFFER,e.createBuffer()),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),e.STATIC_DRAW),e.enableVertexAttribArray(0),e.vertexAttribPointer(0,2,e.FLOAT,!1,0,0);for(const n of["cam","mask","own","scene","b1","b2","trial"]){const h=this.tex[n]=e.createTexture();e.bindTexture(e.TEXTURE_2D,h);for(const[v,f]of[[e.TEXTURE_MIN_FILTER,e.LINEAR],[e.TEXTURE_MAG_FILTER,e.LINEAR],[e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE],[e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE]])e.texParameteri(e.TEXTURE_2D,v,f);const l={scene:[640,360],b1:[320,180],b2:[320,180],trial:[160,90]}[n]??[1,1];if(e.texImage2D(e.TEXTURE_2D,0,e.RGBA,l[0],l[1],0,e.RGBA,e.UNSIGNED_BYTE,null),l[0]>1){const v=e.createFramebuffer();e.bindFramebuffer(e.FRAMEBUFFER,v),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,h,0),this.fbo[n]={f:v,w:l[0],h:l[1]}}}this.video.muted=!0,this.video.playsInline=!0,this.video.srcObject=new MediaStream([s]),this.video.play().catch(()=>{});const r=window.MediaStreamTrackGenerator;if(i)this.out=s;else if(r){const n=new r({kind:"video"});this.writer=n.writable.getWriter(),this.out=n}else this.out=this.canvas.captureStream(30).getVideoTracks()[0];if(i){this.halt=()=>{};return}const c=this.out.stop.bind(this.out);this.out.stop=()=>{c(),this.close(),s.stop()},s.addEventListener("ended",()=>{this.over||this.out.stop()}),this.set(t),this.halt=Q(33,()=>this.frame())}raw;look;out;voice=0;shift=0;away=!1;onAway=()=>{};onFail=()=>{};stats={draw:0,cut:0,frames:0,masks:0};video=document.createElement("video");canvas=document.createElement("canvas");small=Object.assign(document.createElement("canvas"),{width:256,height:144});mask=Object.assign(document.createElement("canvas"),{width:256,height:144});probe=Object.assign(document.createElement("canvas"),{width:16,height:18});gl;progs={};tex={};fbo={};halt;writer=null;over=!1;busy=!1;cutAt=0;maskAt=0;told=!1;lookAt=0;gone=0;gain=1;glow=0;fresh=!1;top=720;enough=720;born=performance.now();sceneAt=-1;set(s){const t=this.look;if(this.look=s,this.sceneAt=-1,s.back!=="reception"&&k(this,!1),s.back!==this.hung&&(this.hung=""),s.back==="own"||E(s.back)&&!this.hung){const i=new Image;i.onload=async()=>{const e=s.back==="reception"?await H(i):i;if(this.over||this.look.back!==s.back)return;const a=s.back==="reception"&&!!await z();if(this.over||this.look.back!==s.back)return;k(this,a),this.hung=s.back;const r=this.gl;r.bindTexture(r.TEXTURE_2D,this.tex.own),r.texImage2D(r.TEXTURE_2D,0,r.RGBA,r.RGBA,r.UNSIGNED_BYTE,e),this.measure(e)},i.src=s.back==="own"?L():j(s.back)}s.back==="none"?(this.setAway(!1),this.mask.getContext("2d").clearRect(0,0,256,144),this.fresh=!0):(t.back==="none"||!this.stats.masks)&&(this.told=!1,this.maskAt=performance.now(),B().catch(i=>{console.error("roundtable: background",i),this.told=!0,this.onFail()}))}amb=[1,1,1,1,1,1];hung="";measure(s){const t=document.createElement("canvas");t.width=16,t.height=9;const i=t.getContext("2d",{willReadFrequently:!0});i.drawImage(s,0,0,16,9);const e=i.getImageData(0,0,16,9).data;this.amb=[0,1].flatMap(a=>{const r=[0,0,0];for(let h=0;h<9;h++)for(let l=0;l<8;l++)for(let v=0;v<3;v++)r[v]+=e[(h*16+l+a*8)*4+v]/255/72;const c=Math.max(.03,r[0]*.299+r[1]*.587+r[2]*.114),n=Math.min(1.04,Math.max(.84,.8+c*.45));return r.map(h=>n*(1+(Math.min(1.8,Math.max(.4,h/c))-1)*.16))})}setAway(s){this.gone=0,s!==this.away&&(this.away=s,this.onAway(s))}async cut(){if(this.busy||this.over||performance.now()-this.cutAt<Math.min(400,Math.max(45,this.stats.cut*1.6)))return;this.busy=!0;const s=this.cutAt=performance.now();try{this.small.getContext("2d").drawImage(this.video,0,0,256,144),await $(this.small,t=>{if(this.over||this.look.back==="none")return;const i=this.mask.getContext("2d");i.globalCompositeOperation="destination-out",i.fillStyle="rgba(0,0,0,.68)",i.fillRect(0,0,256,144),i.globalCompositeOperation="lighter",i.globalAlpha=.68,i.drawImage(t,0,0,256,144),i.globalAlpha=1,i.globalCompositeOperation="source-over",this.fresh=!0,this.stats.masks++,this.maskAt=performance.now(),this.told=!1}),this.stats.masks>3&&(this.stats.cut+=(performance.now()-s-this.stats.cut)*.2)}catch{this.cutAt=performance.now()+1e3}finally{this.busy=!1}}expire(){const s=performance.now()-this.maskAt;s>1500&&this.stats.masks&&(this.stats.masks=0,this.mask.getContext("2d").clearRect(0,0,256,144),this.fresh=!0),s>2e4&&!this.told&&(this.told=!0,this.onFail())}judge(){const s=this.probe.getContext("2d",{willReadFrequently:!0});s.clearRect(0,0,16,18),s.drawImage(this.video,0,0,16,9),s.drawImage(this.mask,0,9,16,9);const t=s.getImageData(0,0,16,18).data;let i=0,e=0,a=0;for(let c=0;c<144;c++){const n=t[(c+144)*4+3]/255,h=.15+n;i+=(t[c*4]*.299+t[c*4+1]*.587+t[c*4+2]*.114)/255*h,e+=h,a+=n}const r=Math.max(.04,i/e);this.gain+=(Math.min(2.1,Math.max(1.05,Math.log(r)/Math.log(.52)))-this.gain)*.35,!(this.look.back==="none"||this.stats.masks<5)&&(a/144<.02?++this.gone>=4&&this.setAway(!0):this.setAway(!1))}paint(s,t,i,e){const a=this.gl,{p:r,u:c}=this.progs[s];a.bindFramebuffer(a.FRAMEBUFFER,t?.f??null),a.viewport(0,0,t?.w??this.canvas.width,t?.h??this.canvas.height),a.useProgram(r),Object.entries(i).forEach(([n,h],l)=>{a.activeTexture(a.TEXTURE0+l),a.bindTexture(a.TEXTURE_2D,this.tex[h]),a.uniform1i(c(n),l)}),e(c),a.drawArrays(a.TRIANGLES,0,3)}frame(){const s=this.video,t=this.gl,i=this.look;if(this.over||s.readyState<2||!s.videoWidth||t.isContextLost()||this.writer&&(this.writer.desiredSize??1)<=0)return;const e=performance.now(),a=(e-this.born)/1e3,r=Math.min(1,Math.min(this.top,this.enough)/s.videoHeight),c=Math.round(s.videoWidth*r/2)*2,n=Math.round(s.videoHeight*r/2)*2;(this.canvas.width!==c||this.canvas.height!==n)&&(this.canvas.width=c,this.canvas.height=n),e-this.lookAt>1e3&&(this.lookAt=e,this.judge()),i.back!=="none"&&(this.cut(),this.expire()),t.activeTexture(t.TEXTURE0),t.bindTexture(t.TEXTURE_2D,this.tex.cam),t.texImage2D(t.TEXTURE_2D,0,t.RGBA,t.RGBA,t.UNSIGNED_BYTE,s),this.fresh&&(this.fresh=!1,t.bindTexture(t.TEXTURE_2D,this.tex.mask),t.texImage2D(t.TEXTURE_2D,0,t.RGBA,t.RGBA,t.UNSIGNED_BYTE,this.mask)),this.glow+=(this.voice-this.glow)*(this.voice>this.glow?.4:.1);const h=this.behind();if(R(i.back))(a-this.sceneAt>.09||this.sceneAt<0)&&(this.sceneAt=a,this.paint("scene",this.fbo.scene,{},l=>{t.uniform3f(l("res"),640,360,1),t.uniform1f(l("time"),a%3600),t.uniform1f(l("phase"),.6),t.uniform1f(l("late"),0),t.uniform1f(l("loud"),.25+Math.min(.75,this.glow)),t.uniform1f(l("shift"),this.shift),t.uniform1i(l("world"),T.indexOf(i.back))}));else if(i.back==="soft"||i.back==="blur")for(let l=0;l<(i.back==="blur"?3:1);l++)this.paint("blur",this.fbo.b1,{a:l?"b2":"cam",mask:"mask"},v=>{t.uniform2f(v("size"),320,180),t.uniform2f(v("dir"),1+l*.5,0),t.uniform1i(v("first"),l?0:1)}),this.paint("blur",this.fbo.b2,{a:"b1",mask:"mask"},v=>{t.uniform2f(v("size"),320,180),t.uniform2f(v("dir"),0,1+l*.5),t.uniform1i(v("first"),0)});this.finish(null,c,n,i,h,a),this.writer&&this.hand(new VideoFrame(this.canvas,{timestamp:Math.round(e*1e3)})),this.stats.frames++,this.stats.draw+=(performance.now()-e-this.stats.draw)*.05,this.stats.frames%90===0&&this.stats.draw>22&&this.top>360&&(this.top=this.top===720?540:360)}finish(s,t,i,e,a,r){const c=this.gl;this.paint("final",s,{cam:"cam",mask:"mask",back:a},n=>{c.uniform2f(n("size"),t,i),c.uniform1f(n("gain"),this.gain),c.uniform1f(n("time"),r%3600),c.uniform1f(n("voice"),e.aura?Math.min(1,this.glow*1.6):0),c.uniform1f(n("power"),e.power);const h=a==="own"?this.amb:[1,1,1,1,1,1];c.uniform3f(n("ambL"),h[0],h[1],h[2]),c.uniform3f(n("ambR"),h[3],h[4],h[5]),c.uniform1f(n("fire"),C.includes(e.back)?1:0),c.uniform1i(n("cut"),e.back==="none"?0:1),c.uniform1i(n("filt"),U.indexOf(e.filter)),c.uniform1i(n("light"),e.light?1:0),c.uniform1i(n("airy"),D.indexOf(e.air))})}sample(s,t){const i=this.gl,e=this.video;if(this.over||e.readyState<2||!e.videoWidth||i.isContextLost()||this.look.back!=="none"&&!this.stats.masks)return!1;i.activeTexture(i.TEXTURE0),i.bindTexture(i.TEXTURE_2D,this.tex.cam),i.texImage2D(i.TEXTURE_2D,0,i.RGBA,i.RGBA,i.UNSIGNED_BYTE,e),this.finish(this.fbo.trial,160,90,{...this.look,filter:s,air:"none",aura:!1,power:1},this.behind(),(performance.now()-this.born)/1e3);const a=new Uint8Array(14400*4),r=new ImageData(160,90);i.readPixels(0,0,160,90,i.RGBA,i.UNSIGNED_BYTE,a);for(let c=0;c<90;c++)r.data.set(a.subarray((89-c)*640,(90-c)*640),c*640);return t.width=160,t.height=90,t.getContext("2d").putImageData(r,0,0),!0}behind(){return this.look.back==="own"||E(this.look.back)?"own":R(this.look.back)?"scene":"b2"}bytes=[];lent=!1;async hand(s){if(this.lent){s.close();return}this.lent=!0;try{const t=s.codedWidth,i=s.codedHeight,e=s.timestamp,a=this.bytes.pop()??new Uint8Array(t*i*4),r=a.length===t*i*4?a:new Uint8Array(t*i*4),c=await s.copyTo(r,{format:"RGBA",layout:[{offset:0,stride:t*4}]}),n=new VideoFrame(r,{format:"RGBA",codedWidth:t,codedHeight:i,timestamp:e,layout:c});this.bytes.length<2&&this.bytes.push(r),this.over?n.close():this.writer.write(n).catch(()=>n.close())}catch(t){this.over||console.warn("roundtable: picture",t)}finally{s.close(),this.lent=!1}}close(){k(this,!1),!this.over&&(this.over=!0,this.halt(),this.video.srcObject=null,this.writer?.close().catch(()=>{}),this.gl.getExtension("WEBGL_lose_context")?.loseContext())}}const b=new WeakMap,ce=o=>o?b.get(o):void 0;function re(o,s){const t=b.get(o),i=s.back==="none"&&s.filter==="none"&&!s.light&&s.air==="none";if(t)return i?(t.close(),b.delete(o),t.raw):(t.set(s),o);if(i)return o;const e=new Z(o,s);return b.set(e.out,e),e.out}export{D as AIRS,P as BACKS,Z as Dresser,U as FILTERS,C as KNIGHTS,te as NATURE,X as WORK,re as dress,ce as dresser,se as isPlace,ae as keepPicture,ie as loadLook,$ as outline,L as ownPicture,j as roomPicture,oe as saveLook,H as signed,Q as ticker};
