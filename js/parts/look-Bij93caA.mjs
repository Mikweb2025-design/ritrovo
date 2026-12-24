import{b6 as $,b7 as oe,b8 as ae}from"./app-CkRzD9mK.mjs";const T=[0,0,1,1],v=64,w=36;function re(a,e){const t=v*w,i=new Int16Array(t),s=[0],o=[!1],c=[],n=f=>a[f*4+3],r=(f,u,y,E,A)=>{let p=0,W=!1;for(y[f]=u,c.push(f);c.length;){const L=c.pop(),q=L%v,S=(L-q)/v;p++,(!q||!S||q===v-1||S===w-1)&&(W=!0);for(let _=-1;_<=1;_++)for(let F=-1;F<=1;F++)if((A||!F!=!_)&&q+F>=0&&q+F<v&&S+_>=0&&S+_<w){const U=L+_*v+F;!y[U]&&E(U)&&(y[U]=u,c.push(U))}}return[p,W]};for(let f=0;f<t;f++)if(!i[f]&&n(f)>110){const[u,y]=r(f,s.length,i,E=>n(E)>110,!0);s.push(u),o.push(y)}const l=s.indexOf(Math.max(...s));if(e.fill(0),s[l]<6)return null;const h=new Uint8Array(t),m=f=>{for(let u=0;u<t;u++)if(i[u]===f){const y=u%v,E=(u-y)/v;for(let A=Math.max(0,E-3);A<=Math.min(w-1,E+3);A++)for(let p=Math.max(0,y-3);p<=Math.min(v-1,y+3);p++)h[A*v+p]=1}},x=s.map((f,u)=>u>0&&(u===l||f>=s[l]*.03||o[u]&&f>4));x.forEach((f,u)=>{f&&m(u)});for(let f=0;f<t;f++)i[f]&&h[f]&&!x[i[f]]&&(x[i[f]]=!0);let d=v,k=w,b=-1,g=-1;for(let f=0;f<t;f++)if(x[i[f]]){const u=f%v,y=(f-u)/v;d=Math.min(d,u),b=Math.max(b,u),k=Math.min(k,y),g=Math.max(g,y)}else h[f]||(e[f*4+1]=255);const R=new Int16Array(t);let D=0;for(let f=0;f<t;f++)if(!R[f]&&n(f)<=150){const u=++D,[y,E]=r(f,u,R,p=>n(p)<=150,!1);if(E||y>t*.06)continue;let A=0;for(let p=0;p<t;p++)R[p]===u&&(A+=n(p));if(A/y>45)for(let p=0;p<t;p++)R[p]===u&&(e[p*4]=255)}return[d/v,k/w,(b+1-d)/v,(g+1-k)/w]}function Y(a,e,t){if(!a)return T;const i=n=>{let r=a[0]-a[2]*n-.02,l=a[0]+a[2]*(1+n)+.02,h=a[1]-a[3]*n-.03,m=a[1]+a[3]*(1+n)+.03;const x=Math.max(.36,m-h),d=Math.max(l-r,x*.9/t),k=(r+l)/2,b=(h+m)/2;return r=k-d/2,l=k+d/2,h=b-x/2,m=b+x/2,r<0&&(l-=r,r=0),l>1&&(r-=l-1,l=1),h<0&&(m-=h,h=0),m>1&&(h-=m-1,m=1),r=Math.max(0,r),h=Math.max(0,h),[r,h,l-r,m-h]},s=i(.05),o=i(.16);return s[0]>=e[0]-.001&&s[1]>=e[1]-.001&&s[0]+s[2]<=e[0]+e[2]+.001&&s[1]+s[3]<=e[1]+e[3]+.001&&e[2]*e[3]<o[2]*o[3]*1.35?e:o}const B=`#version 300 es
precision highp float;
`,ce=B+`uniform sampler2D a; uniform vec2 size; out vec4 o;
void main() { vec2 uv = gl_FragCoord.xy / size; o = vec4(0.); for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) o += texture(a, uv + (vec2(x, y) - 1.5) * .25 / size) / 16.; }`,ne=B+`uniform sampler2D mask, then, old; uniform vec2 size; uniform vec4 view; uniform float calm; out vec4 o;
void main() {
	vec2 uv = gl_FragCoord.xy / size, u = (uv - view.xy) / view.zw; vec3 c = texture(then, uv).rgb; vec4 h = texture(old, uv);
	float a = all(greaterThanEqual(u, vec2(0.))) && all(lessThanEqual(u, vec2(1.))) ? texture(mask, u).a : 0.;
	vec3 d = abs(c - h.rgb); float moved = smoothstep(.05, .16, max(d.r, max(d.g, d.b))), jump = smoothstep(.25, .7, abs(a - h.a));
	o = vec4(c, mix(h.a, a, calm < 0. ? 1. : max(moved, mix(calm, .6, jump))));
}`,le=B+`uniform sampler2D a, b; uniform vec2 size, dir; uniform int first; layout(location = 0) out vec4 f; layout(location = 1) out vec4 g;
uniform sampler2D cam, fix;
void main() {
	vec2 uv = gl_FragCoord.xy / size; vec4 F = vec4(0.), G = vec4(0.);
	for (int i = -6; i <= 6; i++) {
		float k = float(i); vec2 u = uv + dir * k * 1.7 / size; float w = exp(-k * k / 14.);
		if (first == 1) {
			vec3 c = texture(cam, u).rgb; vec2 x = texture(fix, u).rg; float m = max(texture(a, u).a, x.r) * (1. - x.g), wf = w * smoothstep(.80, .97, m) + 1e-5, wg = w * smoothstep(.20, .03, m) + 1e-5;
			F += vec4(c * wf, wf); G += vec4(c * wg, wg);
		} else { vec4 p = texture(a, u), q = texture(b, u); float wf = w * p.a + 1e-5, wg = w * q.a + 1e-5; F += vec4(p.rgb * wf, wf); G += vec4(q.rgb * wg, wg); }
	}
	f = vec4(F.rgb / F.a, F.a / 6.6); g = vec4(G.rgb / G.a, G.a / 6.6);
}`,he=B+`#define SAY .6
uniform sampler2D cam, line, near, room, fix; uniform vec2 size, step_; out vec4 o;
void main() {
	vec2 uv = gl_FragCoord.xy / size; vec3 c = texture(cam, uv).rgb; vec2 x = texture(fix, uv).rg;
	// Most points are well inside or well outside and need no more than a look around them.
	float lo = 1., hi = 0.; for (int i = 0; i < 5; i++) { float t = texture(line, uv + (i == 4 ? vec2(0.) : vec2(i % 2 == 0 ? -1.5 : 1.5, i < 2 ? -1.5 : 1.5)) * step_).a; lo = min(lo, t); hi = max(hi, t); }
	if (max(lo, x.r) > .97 && x.g < .01) { o = vec4(c, 1.); return; }
	if (max(hi, x.r) < .02 || x.g > .99) { o = vec4(c, 0.); return; }
	// The outline is coarse, but it knows the colours it was drawn on: points of the same colour count most.
	float m = 0., n = 0.;
	for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec4 t = texture(line, uv + vec2(i, j) * step_); vec3 d = t.rgb - c; float w = exp(-dot(d, d) * 40.) + .02; m += t.a * w; n += w; }
	m = max(m / n, x.r) * (1. - x.g);
	// The grain of the camera must not speckle the edge.
	vec3 e = c * .4; for (int i = 0; i < 4; i++) e += texture(cam, uv + (i < 2 ? vec2(float(i) * 2. - 1., 0.) : vec2(0., float(i) * 2. - 5.)) / size).rgb * .15;
	vec4 F = texture(near, uv), G = texture(room, uv); vec3 d = F.rgb - G.rgb; float l = dot(d, d), q = clamp(dot(e - G.rgb, d) / max(l, 1e-4), 0., 1.), off = length(e - mix(G.rgb, F.rgb, q)), both = smoothstep(.02, .10, min(F.a, G.a));
	// Colours have a say only where person and room look different, both were seen nearby, and this point looks like one of them or a mixture.
	float trust = smoothstep(.015, .10, l) * both * smoothstep(.30, .08, off), a = smoothstep(.27, .76, m + (q - .5) * trust * SAY);
	if (a > .01 && a < .99) { vec3 pure = clamp((c - (1. - a) * G.rgb) / max(a, .2), 0., 1.); c = mix(c, mix(F.rgb, pure, smoothstep(.1, .8, a)), both); }
	o = vec4(c, a);
}`,fe=["none","soft","blur","studio","shelves","loft","winter","dusk","aurora","sea","cosmos","rain","forest","beach","skyline","orbit","office","evening","plaster","reception","meeting","lounge","bookwall","brick","podcast","garden","stage","slate","gallery","news","panelled","clinic","alps","hall","chamber","own"],Q=["none","warm","cool","mono","film","dream","comic","neon","vintage","sketch","paint","pop","pixel","vhs","holo","heat"],Z=["none","snow","gold","hearts","petals","fireflies","bubbles"],H={back:"none",filter:"none",light:!1,aura:!1,air:"none",power:1},j=["dusk","aurora","sea","cosmos","rain","studio","shelves","winter","loft","forest","beach","skyline","orbit"],me=["office","evening","alps","plaster","slate","reception","meeting","lounge","panelled","bookwall","gallery","clinic","brick","garden","podcast","news","stage"],ee=["hall","chamber"],Te=j,N=a=>me.includes(a)||ee.includes(a),ve=(a,e=!1)=>$(`img/places/${a}${e?"-s":""}.jpg`),I=[.664,.262,.28,.258];let ue=null;const te=()=>ue??=new Promise(a=>{let e="";try{e=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(document.getElementById("initial-state-core-capabilities").value),o=>o.charCodeAt(0)))).theming?.logo??""}catch{}if(!e||e.includes("/core/img/"))return a(null);const t=new URL(e,location.href),i=t.pathname+t.search,s=new Image;s.onerror=()=>a(null),s.onload=async()=>{if(s.naturalWidth&&s.naturalHeight)return a(s);try{const o=new DOMParser().parseFromString(await(await fetch(i)).text(),"image/svg+xml").documentElement,c=(o.getAttribute("viewBox")??"").split(/[\s,]+/).map(Number);if(!(c[2]>0&&c[3]>0))return a(null);o.setAttribute("width","800"),o.setAttribute("height",String(800*c[3]/c[2]));const n=new Image;n.onload=()=>a(n),n.onerror=()=>a(null),n.src="data:image/svg+xml,"+encodeURIComponent(new XMLSerializer().serializeToString(o))}catch{a(null)}},s.src=i}),G=new Set,P=(a,e)=>{e?G.add(a):G.delete(a),document.documentElement.toggleAttribute("data-rtv-sign",G.size>0)};async function de(a){const e=document.createElement("canvas");e.width=a.width,e.height=a.height;const t=e.getContext("2d");t.drawImage(a,0,0);const i=await te();if(!i)return e;try{const[s,o,c,n]=[I[0]*e.width,I[1]*e.height,I[2]*e.width,I[3]*e.height],r=Math.min(c*.7/i.width,n*.56/i.height),l=Math.max(1,Math.round(i.width*r)),h=Math.max(1,Math.round(i.height*r)),m=document.createElement("canvas");m.width=l,m.height=h;const x=m.getContext("2d",{willReadFrequently:!0});x.imageSmoothingQuality="high",x.drawImage(i,0,0,l,h);const d=x.getImageData(0,0,l,h).data;let k=0,b=0;for(let f=0;f<d.length;f+=4)d[f+3]>128&&(k+=(d[f]*.299+d[f+1]*.587+d[f+2]*.114)/255,b++);const g=b>l*h*.97;!g&&b&&k/b<.42&&(x.globalCompositeOperation="source-in",x.fillStyle="#fff3e0",x.fillRect(0,0,l,h));const R=s+(c-l)/2,D=o+(n-h)/2;t.imageSmoothingQuality="high",t.filter="blur(0.6px)",t.shadowColor=g?"#0009":"#ffd9a0aa",t.shadowBlur=g?8:16,t.shadowOffsetY=g?3:0,t.globalAlpha=.95,t.drawImage(m,R,D)}catch{}return e}const O=a=>j.includes(a),Re=a=>O(a)||N(a);let X=null;const _e=()=>{if(X)return X;try{const a={...H,...JSON.parse(localStorage.getItem("roundtable.look")??"{}")};return{back:!fe.includes(a.back)||a.back==="own"&&!ie()?"blur":a.back,filter:Q.includes(a.filter)?a.filter:"none",light:!!a.light,aura:!!a.aura,air:Z.includes(a.air)?a.air:"none",power:a.power>=0&&a.power<=1?+a.power:1}}catch{return H}},Fe=a=>{X=a;try{localStorage.setItem("roundtable.look",JSON.stringify(a))}catch{}};let z="";const ie=()=>{try{return localStorage.getItem("roundtable.picture")||z}catch{return z}};async function qe(a){const e=await oe(a),t=document.createElement("canvas"),i=Math.max(1280/e.width,720/e.height);t.width=1280,t.height=720,t.getContext("2d").drawImage(e,(1280-e.width*i)/2,(720-e.height*i)/2,e.width*i,e.height*i),z=t.toDataURL("image/jpeg",.82);try{localStorage.setItem("roundtable.picture",z)}catch{}}const ge=`#version 300 es
precision highp float;
uniform vec3 res; uniform float time, phase, late, loud, shift; uniform int world;
`,xe=`#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`,pe=ge+`out vec4 o;
`+ae+`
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
}`,be=`#version 300 es
precision highp float;
uniform sampler2D a, mask; uniform vec2 size, dir; uniform int first; out vec4 o;
void main() {
	vec2 uv = gl_FragCoord.xy / size; vec4 s = vec4(0.);
	for (int i = -7; i <= 7; i++) { float k = float(i); vec2 u = uv + dir * k / size; vec4 c = texture(a, u); float w = exp(-k * k / 24.) * ((first == 1 ? smoothstep(.5, .05, texture(mask, u).a) : c.a) + .004); s += vec4(c.rgb * w, w); }
	o = vec4(s.rgb / s.a, clamp(s.a / 8.6, 0., 1.));
}`,K=`#version 300 es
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
	vec2 uv = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / size, px = 1. / size; vec3 c = cut == 1 ? texture(mask, uv).rgb : texture(cam, uv).rgb;
	if (light == 1) { // smooths skin, keeps edges
		vec3 s = c; float n = 1.;
		for (int i = 0; i < 8; i++) { float a = float(i) * .7854; vec3 t = texture(cam, uv + vec2(cos(a), sin(a)) * px * (i % 2 == 0 ? 5. : 2.5)).rgb; float w = exp(-dot(t - c, t - c) * 130.); s += t * w; n += w; }
		c = mix(c, s / n, .7);
	}
	c = lit(c); vec2 q = vec2(uv.x * size.x / size.y, uv.y);
	float seen = 1.; // filters that look at the camera again must not find the real room there
	if (cut == 1) {
		float m = texture(mask, uv).a; seen = smoothstep(.6, 1., m);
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
}`;let V=null,M=0;const se=()=>V??=(async()=>{if(M&&performance.now()-M<15e3)throw new Error("segmentation failed a moment ago");const a=$("js/seg/");window.SelfieSegmentation||await new Promise((t,i)=>{const s=document.createElement("script");s.src=a+"selfie_segmentation.js",s.nonce=document.querySelector("script[nonce]")?.nonce??"",s.onload=()=>t(),s.onerror=()=>i(new Error("segmentation")),document.head.append(s)});const e=new window.SelfieSegmentation({locateFile:t=>a+(t.endsWith(".binarypb")?"graph.tflite":t)});return e.setOptions({modelSelection:1,selfieMode:!1}),await e.initialize(),e})().catch(a=>{throw V=null,(!M||performance.now()-M>15e3)&&(M=performance.now()),a});let J=Promise.resolve();const we=(a,e)=>{const t=J.then(async()=>{const i=await se();let s=!1;i.onResults(o=>{s||e(o.segmentationMask)}),await Promise.race([i.send({image:a}),new Promise((o,c)=>setTimeout(()=>c(new Error("outline takes too long")),4e3))]).finally(()=>{s=!0})});return J=t.catch(()=>{}),t},ye=(a,e)=>{try{const t=URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${a})`],{type:"text/javascript"})),i=new Worker(t);return i.onmessage=e,URL.revokeObjectURL(t),()=>i.terminate()}catch{const t=window.setInterval(e,a);return()=>clearInterval(t)}},ke=(a,e)=>{const t=Math.min(a[0],e[0]),i=Math.min(a[1],e[1]);return[t,i,Math.max(a[0]+a[2],e[0]+e[2])-t,Math.max(a[1]+a[3],e[1]+e[3])-i]};class Ee{constructor(e,t,i=!1){this.raw=e,this.look=t;const s=this.canvas.getContext("webgl2",{alpha:!1,antialias:!1,desynchronized:!1,powerPreference:"high-performance"});if(!s)throw new Error("no webgl");this.gl=s;const o=r=>{const l=s.createProgram();for(const[m,x]of[[s.VERTEX_SHADER,xe],[s.FRAGMENT_SHADER,r]]){const d=s.createShader(m);s.shaderSource(d,x),s.compileShader(d),s.getShaderParameter(d,s.COMPILE_STATUS)||console.error("roundtable: look",s.getShaderInfoLog(d)),s.attachShader(l,d)}s.bindAttribLocation(l,0,"p"),s.linkProgram(l);const h=new Map;return{p:l,u:m=>(h.has(m)||h.set(m,s.getUniformLocation(l,m)),h.get(m))}};this.progs=i?{final:o(K)}:{scene:o(pe),blur:o(be),copy:o(ce),merge:o(ne),near:o(le),matte:o(he),final:o(K)},s.bindBuffer(s.ARRAY_BUFFER,s.createBuffer()),s.bufferData(s.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),s.STATIC_DRAW),s.enableVertexAttribArray(0),s.vertexAttribPointer(0,2,s.FLOAT,!1,0,0),s.getExtension("EXT_color_buffer_float"),s.getExtension("EXT_color_buffer_half_float");for(const r of["cam","mask","own","fix","cut"])this.texture(r,1,1);for(const[r,l,h]of[["scene",640,360],["b1",320,180],["b2",320,180],["trial",160,90],["tiny",v,w]])this.target(r,l,h);this.video.muted=!0,this.video.playsInline=!0,this.video.srcObject=new MediaStream([e]),this.video.play().catch(()=>{});const c=window.MediaStreamTrackGenerator;if(i)this.out=e;else if(c){const r=new c({kind:"video"});this.writer=r.writable.getWriter(),this.out=r}else this.out=this.canvas.captureStream(30).getVideoTracks()[0];if(i){this.halt=()=>{};return}const n=this.out.stop.bind(this.out);this.out.stop=()=>{n(),this.close(),e.stop()},e.addEventListener("ended",()=>{this.over||this.out.stop()}),this.set(t),this.halt=ye(33,()=>this.frame())}raw;look;out;voice=0;shift=0;away=!1;onAway=()=>{};onFail=()=>{};stats={draw:0,cut:0,frames:0,masks:0};video=document.createElement("video");canvas=document.createElement("canvas");small=Object.assign(document.createElement("canvas"),{width:256,height:144});probe=Object.assign(document.createElement("canvas"),{width:16,height:9});gl;progs={};tex={};fbo={};halt;writer=null;over=!1;busy=!1;cutAt=0;maskAt=0;told=!1;lookAt=0;gone=0;gain=1;glow=0;top=720;enough=720;born=performance.now();sceneAt=-1;set(e){const t=this.look;if(this.look=e,this.sceneAt=-1,e.back!=="reception"&&P(this,!1),e.back!==this.hung&&(this.hung=""),e.back==="own"||N(e.back)&&!this.hung){const i=new Image;i.onload=async()=>{const s=e.back==="reception"?await de(i):i;if(this.over||this.look.back!==e.back)return;const o=e.back==="reception"&&!!await te();if(this.over||this.look.back!==e.back)return;P(this,o),this.hung=e.back;const c=this.gl;c.bindTexture(c.TEXTURE_2D,this.tex.own),c.texImage2D(c.TEXTURE_2D,0,c.RGBA,c.RGBA,c.UNSIGNED_BYTE,s),this.measure(s)},i.src=e.back==="own"?ie():ve(e.back)}e.back==="none"?(this.setAway(!1),this.forget()):(t.back==="none"||!this.stats.masks)&&(this.told=!1,this.maskAt=performance.now(),se().catch(i=>{console.error("roundtable: background",i),this.told=!0,this.onFail()}))}amb=[1,1,1,1,1,1];hung="";measure(e){const t=document.createElement("canvas");t.width=16,t.height=9;const i=t.getContext("2d",{willReadFrequently:!0});i.drawImage(e,0,0,16,9);const s=i.getImageData(0,0,16,9).data;this.amb=[0,1].flatMap(o=>{const c=[0,0,0];for(let l=0;l<9;l++)for(let h=0;h<8;h++)for(let m=0;m<3;m++)c[m]+=s[(l*16+h+o*8)*4+m]/255/72;const n=Math.max(.03,c[0]*.299+c[1]*.587+c[2]*.114),r=Math.min(1.04,Math.max(.84,.8+n*.45));return c.map(l=>r*(1+(Math.min(1.8,Math.max(.4,l/n))-1)*.16))})}texture(e,t,i){const s=this.gl,o=this.tex[e]??=s.createTexture();s.bindTexture(s.TEXTURE_2D,o);for(const[c,n]of[[s.TEXTURE_MIN_FILTER,s.LINEAR],[s.TEXTURE_MAG_FILTER,s.LINEAR],[s.TEXTURE_WRAP_S,s.CLAMP_TO_EDGE],[s.TEXTURE_WRAP_T,s.CLAMP_TO_EDGE]])s.texParameteri(s.TEXTURE_2D,c,n);return s.texImage2D(s.TEXTURE_2D,0,s.RGBA,t,i,0,s.RGBA,s.UNSIGNED_BYTE,null),o}target(e,t,i,s){const o=this.gl,c=this.fbo[e];if(c?.w===t&&c.h===i)return;const n=c?.f??o.createFramebuffer(),r=s?[e,s]:[e],l=r.map(h=>this.texture(h,t,i));o.bindFramebuffer(o.FRAMEBUFFER,n),l.forEach((h,m)=>o.framebufferTexture2D(o.FRAMEBUFFER,o.COLOR_ATTACHMENT0+m,o.TEXTURE_2D,h,0)),o.drawBuffers(l.map((h,m)=>o.COLOR_ATTACHMENT0+m)),o.clearColor(0,0,0,0),o.clear(o.COLOR_BUFFER_BIT),this.fbo[e]={f:n,w:t,h:i}}forget(){const e=this.gl;this.steady=!1,this.view=T,this.there=0,this.reading=null,this.body.fill(0),e.clearColor(0,0,0,0);for(const t of["line","last","cut"])this.fbo[t]&&(e.bindFramebuffer(e.FRAMEBUFFER,this.fbo[t].f),e.clear(e.COLOR_BUFFER_BIT));this.fixed.fill(0),this.mend()}mend(){const e=this.gl;e.bindTexture(e.TEXTURE_2D,this.tex.fix),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,v,w,0,e.RGBA,e.UNSIGNED_BYTE,this.fixed)}view=T;wideAt=0;steady=!1;fixed=new Uint8Array(v*w*4);body=new Uint8Array(v*w*4);there=0;movedAt=0;pack=null;reading=null;ask(e){const t=this.gl;if(this.reading)return;this.pack||(this.pack=t.createBuffer(),t.bindBuffer(t.PIXEL_PACK_BUFFER,this.pack),t.bufferData(t.PIXEL_PACK_BUFFER,v*w*4,t.STREAM_READ)),t.bindFramebuffer(t.FRAMEBUFFER,this.fbo.tiny.f),t.bindBuffer(t.PIXEL_PACK_BUFFER,this.pack),t.readPixels(0,0,v,w,t.RGBA,t.UNSIGNED_BYTE,0),t.bindBuffer(t.PIXEL_PACK_BUFFER,null);const i=t.fenceSync(t.SYNC_GPU_COMMANDS_COMPLETE,0);t.flush(),i&&(this.reading={sync:i,wide:e})}answer(){const e=this.gl,t=this.reading;if(!t||e.getSyncParameter(t.sync,e.SYNC_STATUS)!==e.SIGNALED)return;this.reading=null,e.deleteSync(t.sync);const i=new Uint8Array(v*w*4),s=this.video;e.bindBuffer(e.PIXEL_PACK_BUFFER,this.pack),e.getBufferSubData(e.PIXEL_PACK_BUFFER,0,i),e.bindBuffer(e.PIXEL_PACK_BUFFER,null);const o=re(i,t.wide?new Uint8Array(i.length):this.fixed);if(!t.wide){this.mend();let c=0,n=0;const r=this.body;this.body=i;for(let l=0;l<i.length;l+=4)c+=i[l+3],Math.abs(i[l]-r[l])+Math.abs(i[l+1]-r[l+1])+Math.abs(i[l+2]-r[l+2])+Math.abs(i[l+3]-r[l+3])>60&&n++;this.there=c/255/v/w,n>24&&(this.movedAt=performance.now())}this.view=t.wide&&o&&this.view!==T?Y(ke(o,this.view),this.view,s.videoWidth/s.videoHeight):Y(o,this.view,s.videoWidth/s.videoHeight)}setAway(e){this.gone=0,e!==this.away&&(this.away=e,this.onAway(e))}cut(){const e=performance.now(),t=this.video,i=this.gl;if(this.busy||this.over||e-this.cutAt<(e-this.movedAt<500&&this.stats.cut+this.stats.draw<20?25:Math.min(400,Math.max(45,this.stats.cut*1.6))))return!1;this.busy=!0,this.cutAt=e;const s=this.view!==T&&e-this.wideAt>2e3,[o,c,n,r]=s?T:this.view,l=t.videoWidth,h=t.videoHeight,m=this.taken;(s||this.view===T)&&(this.wideAt=e);const x=448/Math.max(l,h),d=Math.round(l*x),k=Math.round(h*x);for(const b of["then","line","last"])this.target(b,d,k);return this.paint("copy",this.fbo.then,{a:"cam"},b=>i.uniform2f(b("size"),d,k)),this.small.getContext("2d").drawImage(t,o*l,c*h,n*l,r*h,0,0,256,144),we(this.small,b=>{if(!(this.over||this.look.back==="none"||i.isContextLost())){if(i.activeTexture(i.TEXTURE0),i.bindTexture(i.TEXTURE_2D,this.tex.mask),i.texImage2D(i.TEXTURE_2D,0,i.RGBA,i.RGBA,i.UNSIGNED_BYTE,b),s)this.paint("copy",this.fbo.tiny,{a:"mask"},g=>i.uniform2f(g("size"),v,w)),this.ask(!0);else{for(const g of[this.tex,this.fbo])[g.line,g.last]=[g.last,g.line];this.paint("merge",this.fbo.line,{mask:"mask",then:"then",old:"last"},g=>{i.uniform2f(g("size"),d,k),i.uniform4f(g("view"),o,c,n,r),i.uniform1f(g("calm"),this.steady?.3:-1)}),this.steady=!0,this.paint("copy",this.fbo.tiny,{a:"line"},g=>i.uniform2f(g("size"),v,w)),this.ask(!1)}this.stats.masks++,this.maskAt=performance.now(),this.told=!1,this.stats.masks>3&&(this.stats.cut+=(performance.now()-e-this.stats.cut)*.2),this.held&&this.taken===m&&this.draw()}}).catch(()=>{this.cutAt=performance.now()+1e3}).finally(()=>{this.busy=!1}),!0}expire(){const e=performance.now()-this.maskAt;e>1500&&this.stats.masks&&(this.stats.masks=0,this.forget()),e>2e4&&!this.told&&(this.told=!0,this.onFail())}judge(){const e=this.probe.getContext("2d",{willReadFrequently:!0});e.drawImage(this.video,0,0,16,9);const t=e.getImageData(0,0,16,9).data;let i=0,s=0;for(let c=0;c<144;c++){const n=this.body[(((c>>4)*4+2)*v+c%16*4+2)*4+3]/255,r=.15+n;i+=(t[c*4]*.299+t[c*4+1]*.587+t[c*4+2]*.114)/255*r,s+=r}const o=Math.max(.04,i/s);this.gain+=(Math.min(2.1,Math.max(1.05,Math.log(o)/Math.log(.52)))-this.gain)*.35,!(this.look.back==="none"||this.stats.masks<5)&&(this.there<.02?++this.gone>=4&&this.setAway(!0):this.setAway(!1))}paint(e,t,i,s){const o=this.gl,{p:c,u:n}=this.progs[e];o.bindFramebuffer(o.FRAMEBUFFER,t?.f??null),o.viewport(0,0,t?.w??this.canvas.width,t?.h??this.canvas.height),o.useProgram(c),Object.entries(i).forEach(([r,l],h)=>{o.activeTexture(o.TEXTURE0+h),o.bindTexture(o.TEXTURE_2D,this.tex[l]),o.uniform1i(n(r),h)}),s(n),o.drawArrays(o.TRIANGLES,0,3)}frame(){const e=this.video,t=this.gl,i=this.look;if(this.over||e.readyState<2||!e.videoWidth||t.isContextLost()||this.writer&&(this.writer.desiredSize??1)<=0)return;this.held&&this.draw();const s=performance.now();if(s-this.lookAt>1e3&&(this.lookAt=s,this.judge()),t.activeTexture(t.TEXTURE0),t.bindTexture(t.TEXTURE_2D,this.tex.cam),t.texImage2D(t.TEXTURE_2D,0,t.RGBA,t.RGBA,t.UNSIGNED_BYTE,e),this.held=!0,this.taken=s,i.back==="none")return this.draw();this.answer(),this.expire(),s-this.movedAt>500?(this.draw(),this.cut()):!this.cut()&&this.stats.cut<25&&this.draw()}held=!1;taken=0;draw(){const e=this.video,t=this.gl,i=this.look;if(this.held=!1,this.over||!e.videoWidth||t.isContextLost())return;const s=performance.now(),o=(s-this.born)/1e3,c=Math.min(1,Math.min(this.top,this.enough)/e.videoHeight),n=Math.round(e.videoWidth*c/2)*2,r=Math.round(e.videoHeight*c/2)*2;(this.canvas.width!==n||this.canvas.height!==r)&&(this.canvas.width=n,this.canvas.height=r),this.glow+=(this.voice-this.glow)*(this.voice>this.glow?.4:.1);const l=this.behind();if(i.back!=="none"&&this.stats.masks&&this.matte(n,r),O(i.back))(o-this.sceneAt>.09||this.sceneAt<0)&&(this.sceneAt=o,this.paint("scene",this.fbo.scene,{},h=>{t.uniform3f(h("res"),640,360,1),t.uniform1f(h("time"),o%3600),t.uniform1f(h("phase"),.6),t.uniform1f(h("late"),0),t.uniform1f(h("loud"),.25+Math.min(.75,this.glow)),t.uniform1f(h("shift"),this.shift),t.uniform1i(h("world"),j.indexOf(i.back))}));else if(i.back==="soft"||i.back==="blur")for(let h=0;h<(i.back==="blur"?3:1);h++)this.paint("blur",this.fbo.b1,{a:h?"b2":"cam",mask:this.fbo.line?"line":"cut"},m=>{t.uniform2f(m("size"),320,180),t.uniform2f(m("dir"),1+h*.5,0),t.uniform1i(m("first"),h?0:1)}),this.paint("blur",this.fbo.b2,{a:"b1",mask:this.fbo.line?"line":"cut"},m=>{t.uniform2f(m("size"),320,180),t.uniform2f(m("dir"),0,1+h*.5),t.uniform1i(m("first"),0)});this.finish(null,n,r,i,l,o),this.writer&&this.hand(new VideoFrame(this.canvas,{timestamp:Math.round(this.taken*1e3)})),this.stats.frames++,this.stats.draw+=(performance.now()-s-this.stats.draw)*.05,this.stats.frames%90===0&&this.stats.draw>22&&this.top>360&&(this.top=this.top===720?540:360)}matte(e=this.canvas.width,t=this.canvas.height){const i=this.gl,s=256/Math.max(e,t),o=Math.round(e*s),c=Math.round(t*s),n=this.fbo.line;n&&(this.target("f1",o,c,"g1"),this.target("f2",o,c,"g2"),this.target("cut",e,t),this.paint("near",this.fbo.f1,{a:"line",b:"line",cam:"cam",fix:"fix"},r=>{i.uniform2f(r("size"),o,c),i.uniform2f(r("dir"),1,0),i.uniform1i(r("first"),1)}),this.paint("near",this.fbo.f2,{a:"f1",b:"g1",cam:"cam",fix:"fix"},r=>{i.uniform2f(r("size"),o,c),i.uniform2f(r("dir"),0,1),i.uniform1i(r("first"),0)}),this.paint("matte",this.fbo.cut,{cam:"cam",line:"line",near:"f2",room:"g2",fix:"fix"},r=>{i.uniform2f(r("size"),e,t),i.uniform2f(r("step_"),1.1/n.w,1.1/n.h)}))}finish(e,t,i,s,o,c){const n=this.gl;this.paint("final",e,{cam:"cam",mask:"cut",back:o},r=>{n.uniform2f(r("size"),t,i),n.uniform1f(r("gain"),this.gain),n.uniform1f(r("time"),c%3600),n.uniform1f(r("voice"),s.aura?Math.min(1,this.glow*1.6):0),n.uniform1f(r("power"),s.power);const l=o==="own"?this.amb:[1,1,1,1,1,1];n.uniform3f(r("ambL"),l[0],l[1],l[2]),n.uniform3f(r("ambR"),l[3],l[4],l[5]),n.uniform1f(r("fire"),ee.includes(s.back)?1:0),n.uniform1i(r("cut"),s.back==="none"?0:1),n.uniform1i(r("filt"),Q.indexOf(s.filter)),n.uniform1i(r("light"),s.light?1:0),n.uniform1i(r("airy"),Z.indexOf(s.air))})}sample(e,t){const i=this.gl,s=this.video;if(this.over||s.readyState<2||!s.videoWidth||i.isContextLost()||this.look.back!=="none"&&!this.stats.masks)return!1;i.activeTexture(i.TEXTURE0),i.bindTexture(i.TEXTURE_2D,this.tex.cam),i.texImage2D(i.TEXTURE_2D,0,i.RGBA,i.RGBA,i.UNSIGNED_BYTE,s),this.finish(this.fbo.trial,160,90,{...this.look,filter:e,air:"none",aura:!1,power:1},this.behind(),(performance.now()-this.born)/1e3);const o=new Uint8Array(14400*4),c=new ImageData(160,90);i.readPixels(0,0,160,90,i.RGBA,i.UNSIGNED_BYTE,o);for(let n=0;n<90;n++)c.data.set(o.subarray((89-n)*640,(90-n)*640),n*640);return t.width=160,t.height=90,t.getContext("2d").putImageData(c,0,0),!0}behind(){return this.look.back==="own"||N(this.look.back)?"own":O(this.look.back)?"scene":"b2"}bytes=[];lent=!1;async hand(e){if(this.lent){e.close();return}this.lent=!0;try{const t=e.codedWidth,i=e.codedHeight,s=e.timestamp,o=this.bytes.pop()??new Uint8Array(t*i*4),c=o.length===t*i*4?o:new Uint8Array(t*i*4),n=await e.copyTo(c,{format:"RGBA",layout:[{offset:0,stride:t*4}]}),r=new VideoFrame(c,{format:"RGBA",codedWidth:t,codedHeight:i,timestamp:s,layout:n});this.bytes.length<2&&this.bytes.push(c),this.over?r.close():this.writer.write(r).catch(()=>r.close())}catch(t){this.over||console.warn("roundtable: picture",t)}finally{e.close(),this.lent=!1}}close(){P(this,!1),!this.over&&(this.over=!0,this.halt(),this.video.srcObject=null,this.writer?.close().catch(()=>{}),this.gl.getExtension("WEBGL_lose_context")?.loseContext())}}const C=new WeakMap,Me=a=>a?C.get(a):void 0;function Se(a,e){const t=C.get(a),i=e.back==="none"&&e.filter==="none"&&!e.light&&e.air==="none";if(t)return i?(t.close(),C.delete(a),t.raw):(t.set(e),a);if(i)return a;const s=new Ee(a,e);return C.set(s.out,s),s.out}export{Z as AIRS,fe as BACKS,Ee as Dresser,Q as FILTERS,ee as KNIGHTS,Te as NATURE,me as WORK,Se as dress,Me as dresser,Re as isPlace,qe as keepPicture,_e as loadLook,we as outline,ie as ownPicture,ve as roomPicture,Fe as saveLook,de as signed,ye as ticker};
