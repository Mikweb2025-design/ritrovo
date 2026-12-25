import { begin } from './app'
import { speak } from './nc'
// This door stands on the page twice: once among Nextcloud's scripts, right behind the core, and once by itself without waiting for any of them.
// Whichever a browser gets to first opens it. The texts are a module of their own before the first one.
const w = window as any
if (!w.__rtvOpen) {
	w.__rtvOpen = true
	if (w.__rtvWords) { speak(w.__rtvWords); begin() }
	else {
		const words = document.querySelector<HTMLScriptElement>('script[src*="/roundtable/js/words/"]')?.src
		if (words) void import(/* @vite-ignore */ words).catch(() => {}).then(() => { if (w.__rtvWords) speak(w.__rtvWords); begin() }); else begin()
	}
}
