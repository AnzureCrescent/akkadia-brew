import type { Screen } from './street-screens';

/** Runs in the browser: picks the fake ads for this page visit. They stay until the reader changes page. */

const saved: Record<string, unknown> = {};
const get = <T>(key: string): T | undefined => {
	try {
		return JSON.parse(localStorage.getItem('akkadia-screens-' + key) ?? 'null') ?? undefined;
	} catch {
		return saved[key] as T | undefined;
	}
};
const set = (key: string, value: unknown) => {
	saved[key] = value;
	try {
		localStorage.setItem('akkadia-screens-' + key, JSON.stringify(value));
	} catch {}
};
const random = (n: number) => Math.floor(Math.random() * n);
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/**
 * The live bits: a <span data-…> in an ad's text, and what it says n seconds in.
 * For a new one, add it here and write <span data-its-name> in the YAML.
 */
const LIVE: Record<string, (n: number, el: HTMLElement) => string | undefined> = {
	'data-sec': (n) => String(n),
	'data-down': (n) => '0' + (9 - (n % 10)),
	'data-poll': (n, el) => (n === 0 ? String(38 + random(9)) : n % 3 === 0 ? String(Math.min(99, Number(el.textContent) + 1)) : undefined),
	'data-meter': (n) => (4.1 + n * 0.35).toFixed(2),
	'data-dots': (n) => '.'.repeat(1 + (n % 3)),
	// Turns into the text in its attribute after six seconds.
	'data-late': (n, el) => (n === 6 ? el.dataset.late : undefined),
	'data-clock': (n) => clock(n),
	// The title of the page the reader has open. It asks the browser for nothing.
	'data-here': (n) => (n === 0 ? document.querySelector('h1')?.textContent?.trim() || undefined : undefined),
};

/** One of the versions, never the one this reader got last time. */
function pick(key: string, list: string[]): string {
	if (list.length < 2) return list[0] ?? '';
	const last = get<number>(key);
	let i = random(list.length);
	while (i === last) i = random(list.length);
	set(key, i);
	return list[i];
}

/** The next ad: like a deck, every one shows before any comes back. This page's own come up more often. */
function next(all: Screen[], showing: string[]): Screen {
	const known = new Set(all.map((s) => s.id));
	let deck = (get<string[]>('deck') ?? []).filter((id) => known.has(id));
	if (!deck.some((id) => !showing.includes(id))) {
		const rest = all.map((s) => s.id).filter((id) => !deck.includes(id));
		for (let i = rest.length - 1; i > 0; i--) {
			const j = random(i + 1);
			[rest[i], rest[j]] = [rest[j], rest[i]];
		}
		deck = [...deck, ...rest];
	}
	const here = location.pathname.split('/');
	const fits = (id: string) => all.find((s) => s.id === id)!.pages.some((p) => here.includes(p));
	let i = Math.random() < 0.6 ? deck.findIndex((id) => !showing.includes(id) && fits(id)) : -1;
	if (i < 0) i = deck.findIndex((id) => !showing.includes(id));
	if (i < 0) i = 0;
	const [id] = deck.splice(i, 1);
	set('deck', deck);
	return all.find((s) => s.id === id)!;
}

function draw(s: Screen, shape: string): HTMLElement {
	// An ad with to: is a link to that page, or only on some visits if it has a chance. On that page itself it answers like the others.
	const link = s.to && s.to !== location.pathname && Math.random() < (s.chance ?? 1) ? s.to : undefined;
	const el = document.createElement(link ? 'a' : 'button');
	if (link) el.setAttribute('href', link);
	else el.setAttribute('type', 'button');
	el.className = `scr scr-${s.id} ${shape} l-${s.layout ?? 'full'}`;
	const headline = pick(s.id + '-h', s.headline);
	const line = s.pair ? s.line[s.headline.indexOf(headline)] : pick(s.id + '-s', s.line);
	const part = (name: string, html?: string) => (html ? `<span class="${name}">${html}</span>` : '');
	el.innerHTML =
		(s.img ? `<span class="pic"><img alt="" src="${s.img}"></span>` : '') +
		`<span class="tx">${part('k', pick(s.id + '-k', s.brand))}${part('h', headline)}${part('s', line)}${part('x', s.extra)}${part('f', s.small)}${part('b', s.logo)}</span>` +
		'<span class="r" aria-live="polite"></span>';

	let hide = 0;
	if (!link) el.addEventListener('click', () => {
		el.querySelector('.r')!.innerHTML = s.click;
		el.classList.add('hit');
		clearTimeout(hide);
		hide = window.setTimeout(() => el.classList.remove('hit'), 2600);
	});

	const live = Object.keys(LIVE).flatMap((name) => [...el.querySelectorAll<HTMLElement>(`[${name}]`)].map((node) => ({ node, says: LIVE[name] })));
	let n = 0;
	const tick = () => {
		for (const { node, says } of live) {
			const now = says(n, node);
			if (now !== undefined) node.textContent = now;
		}
		n++;
	};
	tick();
	if (live.length) {
		const timer = setInterval(() => (el.isConnected ? tick() : clearInterval(timer)), 1000);
	}
	return el;
}

export async function start() {
	const banner = document.querySelector<HTMLElement>('.scr-slot[data-src]');
	if (!banner) return;
	// The banner goes between two sections, about a third of the way down. A short page keeps it at the end.
	const sections = document.querySelectorAll('.sl-markdown-content > .sl-heading-wrapper.level-h2');
	if (sections.length > 2) sections[Math.max(1, Math.round(sections.length * 0.3))].before(banner);

	const slots = [...document.querySelectorAll<HTMLElement>('.scr-slot')];
	let all: Screen[];
	try {
		all = await (await fetch(banner.dataset.src!)).json();
	} catch {
		for (const slot of slots) slot.remove();
		return;
	}
	const fill = () => {
		const showing: string[] = [];
		for (const slot of slots) {
			if (!slot.getClientRects().length) continue; // The one beside the page is hidden on small screens.
			const screen = next(all, showing);
			showing.push(screen.id);
			slot.replaceChildren(draw(screen, slot.dataset.shape!));
		}
	};
	fill();
	// Coming back with the browser's Back button is a new visit too.
	addEventListener('pageshow', (e) => e.persisted && fill());
}
