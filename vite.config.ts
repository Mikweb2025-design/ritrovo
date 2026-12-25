import { defineConfig } from 'vite'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'

const entry = process.env.ROUNDTABLE_ENTRY ?? 'main'
const src = (f: string) => resolve(process.cwd(), 'src', f)

/** The texts a small script uses, in every language there is. */
const words = (f: string) => {
	const code = readFileSync(src(f), 'utf8'), used = [...code.matchAll(/(?<![\w$])t\('((?:[^'\\]|\\.)*)'/g)].map((m) => m[1].replace(/\\(.)/g, '$1'))
	return Object.fromEntries(['de', 'it'].map((l) => { const all = existsSync(`l10n-src/${l}.json`) ? JSON.parse(readFileSync(`l10n-src/${l}.json`, 'utf8')) : {}; return [l, Object.fromEntries(used.filter((k) => k in all).map((k) => [k, all[k]]))] }))
}

// boot and calendar run on every page and are one small file each. main is a module: a tiny door with a
// lasting name, and behind it parts whose names carry their content, so a browser never mixes two versions.
export default defineConfig({
	base: './',
	esbuild: { jsx: 'automatic', jsxImportSource: 'preact' },
	build: {
		outDir: 'js', emptyOutDir: false, target: 'es2022', minify: 'esbuild', modulePreload: false,
		...(entry === 'main'
			? { rollupOptions: { input: { main: src('main.ts') }, output: { format: 'es' as const, entryFileNames: 'roundtable-l10n-main.mjs', chunkFileNames: 'parts/[name]-[hash].mjs', manualChunks: (id: string) => (id.endsWith('/src/app.tsx') ? 'app' : undefined) } } }
			: { lib: { entry: src(`${entry}.ts`), formats: ['iife' as const], name: `RoundTable_${entry}`, fileName: () => (entry === 'worker' ? 'roundtable-worker.js' : `roundtable-l10n-${entry}.js`) } }),
	},
	define: { ...(entry === 'main' || entry === 'worker' ? {} : { __WORDS__: JSON.stringify(words(`${entry}.ts`)) }), __CALLCSS__: JSON.stringify(createHash('md5').update(readFileSync(resolve(process.cwd(), 'css/call.css'))).digest('hex').slice(0, 10)), 'process.env.NODE_ENV': JSON.stringify('production') },
})
