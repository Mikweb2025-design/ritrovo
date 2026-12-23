import { defineConfig } from 'vite'
import { resolve } from 'node:path'

const entry = process.env.RITROVO_ENTRY ?? 'main'

export default defineConfig({
	esbuild: { jsx: 'automatic', jsxImportSource: 'preact' },
	build: {
		outDir: 'js', emptyOutDir: false, target: 'es2022', minify: 'esbuild',
		lib: { entry: resolve(process.cwd(), 'src', entry === 'main' ? 'main.tsx' : `${entry}.ts`), formats: ['iife'], name: `Ritrovo_${entry}`, fileName: () => `ritrovo-${entry}.js` },
	},
	define: { 'process.env.NODE_ENV': JSON.stringify('production') },
})
