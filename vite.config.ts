import { defineConfig } from 'vite'
import { resolve } from 'node:path'

const entry = process.env.ROUNDTABLE_ENTRY ?? 'main'
const src = (f: string) => resolve(process.cwd(), 'src', f)

// boot and calendar run on every page and are one small file each. main is a module: a tiny door with a
// lasting name, and behind it parts whose names carry their content, so a browser never mixes two versions.
export default defineConfig({
	base: './',
	esbuild: { jsx: 'automatic', jsxImportSource: 'preact' },
	build: {
		outDir: 'js', emptyOutDir: false, target: 'es2022', minify: 'esbuild', modulePreload: false,
		...(entry === 'main'
			? { rollupOptions: { input: { main: src('main.ts') }, output: { format: 'es' as const, entryFileNames: 'roundtable-main.mjs', chunkFileNames: 'parts/[name]-[hash].mjs', manualChunks: (id: string) => (id.endsWith('/src/app.tsx') ? 'app' : undefined) } } }
			: { lib: { entry: src(`${entry}.ts`), formats: ['iife' as const], name: `RoundTable_${entry}`, fileName: () => `roundtable-${entry}.js` } }),
	},
	define: { 'process.env.NODE_ENV': JSON.stringify('production') },
})
