/** The little that is needed to paint with a fragment shader: one surface, one loop, asleep whenever nobody looks. */
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export interface Brush { gl: WebGL2RenderingContext, u: (name: string) => WebGLUniformLocation | null, w: number, h: number, scale: number, time: number, dt: number }

const VERT = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`

/** Returns null where there is no real graphics card; the style sheet then draws a simpler version. */
export function surface(canvas: HTMLCanvasElement, frag: string, paint: (b: Brush) => void, o: { scale?: number | (() => number), fps?: number | (() => number), rest?: () => boolean, keep?: boolean, calm?: boolean, lost?: () => void } = {}) {
	const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: !!o.keep, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true })
	if (!gl) return null
	const shader = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); if (!o.calm && !gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) console.warn('Round Table shader', gl.getShaderInfoLog(s)); return s }
	const prog = gl.createProgram()!
	gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, frag)); gl.linkProgram(prog)
	// `calm`: a large shader is translated beside the page, which stays usable meanwhile.
	const soon = o.calm ? gl.getExtension('KHR_parallel_shader_compile') : null
	let set = false
	const start = () => {
		if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false
		gl.useProgram(prog)
		gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
		const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
		return set = true
	}
	if (!soon && !start()) return null
	const gone = (e: Event) => { e.preventDefault(); if (!over) { over = true; o.lost?.() } }
	canvas.addEventListener('webglcontextlost', gone)
	const known = new Map<string, WebGLUniformLocation | null>()
	const u = (k: string) => { if (!known.has(k)) known.set(k, gl.getUniformLocation(prog, k)); return known.get(k)! }
	let timer = 0, quality = 1, slow = 0, good = 0, raf = 0, last = 0, seen = true, over = false, begun = performance.now()
	const frame = (t: number) => {
		raf = 0
		if (over) return
		if (!set) { if (!gl.getProgramParameter(prog, soon!.COMPLETION_STATUS_KHR)) return next(); if (!start()) { over = true; o.lost?.(); return } }
		const gap = 1000 / ((typeof o.fps === 'function' ? o.fps() : o.fps) ?? 60) - 3
		if (o.rest ? !o.rest() : !still()) soonest(t - last < gap ? last + gap : t + gap)
		if (t - last < gap) return soonest(last + gap)
		const dt = Math.min(0.05, (t - last) / 1000)
		// A weak machine gets fewer pixels, not fewer pictures.
		if (last && t - last > gap * 2.2 && t - last < 400) { good = 0; if (++slow > 24 && quality > 0.6) { quality = Math.max(0.6, quality * 0.8); slow = 0 } }
		else { slow = Math.max(0, slow - 0.5); if (quality < 1 && ++good > 240) { quality = Math.min(1, quality * 1.25); good = 0 } } // a short rush must not blur it for good
		last = t
		const scale = ((typeof o.scale === 'function' ? o.scale() : o.scale) ?? Math.min(1.5, devicePixelRatio || 1)) * quality, w = canvas.clientWidth, h = canvas.clientHeight
		if (!w || !h) return
		const W = Math.max(1, Math.round(w * scale)), H = Math.max(1, Math.round(h * scale))
		if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; gl.viewport(0, 0, W, H) }
		gl.uniform3f(u('res'), w, h, scale); gl.uniform1f(u('time'), ((t - begun) / 1000) % 3600)
		paint({ gl, u, w, h, scale, time: t / 1000, dt })
		gl.drawArrays(gl.TRIANGLES, 0, 3)
	}
	/** Between two pictures the page sleeps: asking for every frame would keep the whole window busy at sixty a second. */
	const soonest = (at: number) => { const ms = at - performance.now() - 9; if (ms < 9) next(); else if (!timer) timer = window.setTimeout(() => { timer = 0; next() }, ms) }
	const next = () => { if (timer) { clearTimeout(timer); timer = 0 } if (!raf && seen && !document.hidden && !over) raf = requestAnimationFrame(frame) }
	const look = new IntersectionObserver(([e]) => { seen = e.isIntersecting; next() })
	look.observe(canvas)
	const size = new ResizeObserver(() => next()); size.observe(canvas)
	document.addEventListener('visibilitychange', next)
	next()
	return { wake: next, stop: () => { over = true; clearTimeout(timer); cancelAnimationFrame(raf); look.disconnect(); size.disconnect(); document.removeEventListener('visibilitychange', next); gl.getExtension('WEBGL_lose_context')?.loseContext() } }
}
