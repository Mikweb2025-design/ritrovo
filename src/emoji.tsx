import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { t } from './nc'
import { roomFor } from './popup'

const ALL: [() => string, string][] = [
	[() => t('Faces'), '😀 😄 😂 🤣 😊 😇 🙂 😉 😍 🥰 😘 😋 😜 🤪 😎 🤓 🥳 🤩 🤔 🤨 😐 😏 🙄 😬 😴 😷 🤒 🥵 🥶 😵 🤯 😕 😟 😢 😭 😤 😡 🤬 😱 😳 🥺 😅 😌 🤗 🤫 🤐 🫠 🫡'],
	[() => t('Hands and hearts'), '👍 👎 👌 ✌️ 🤞 🤟 🤘 👋 👏 🙌 🙏 💪 👀 🤝 ✍️ 🫶 ❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💔 💯 💥 ✨ 🔥 ⭐ 💡 💬'],
	[() => t('At the round table'), '⚔️ 🛡️ 👑 🏰 🏆 🍷 📜 🕯️ 🐉 🧙 🎺 🏹 🔮 ⏳ 🗝️ 🐎'],
	[() => t('Work and days'), '✅ ❌ ❗ ❓ ⏰ 📅 📌 📎 📝 📊 📈 📉 💻 📱 ✉️ 🔗 🔒 🔧 🚀 🎯 🎉 🎂 🎁 ☕ 🍕 🍺 🌞 🌧️ ❄️ 🌙 🌍 🏠 ✈️ 🚗 🚲 🐶 🐱 🌸 🌳 🎵 ⚽ 📚'],
]

export function Emoji({ pick, close }: { pick: (e: string) => void, close: () => void }) {
	const box = useRef<HTMLDivElement>(null)
	const [up, setUp] = useState(true)
	useLayoutEffect(() => { const b = box.current!; if (b.closest('.log')) setUp(roomFor(b)) }, [])
	useEffect(() => {
		const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }, down = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) close() }
		document.addEventListener('keydown', key, true); document.addEventListener('pointerdown', down, true)
		box.current?.querySelector('button')?.focus({ preventScroll: true })
		return () => { document.removeEventListener('keydown', key, true); document.removeEventListener('pointerdown', down, true) }
	}, [])
	return <div class={'rtv-emoji' + (up ? ' up' : '')} ref={box} role="dialog" aria-label={t('Emoji')}>{ALL.map(([name, list]) => <section key={list}><h4>{name()}</h4><div>{list.split(' ').map((e) => <button type="button" key={e} aria-label={e} onClick={() => pick(e)}>{e}</button>)}</div></section>)}</div>
}
