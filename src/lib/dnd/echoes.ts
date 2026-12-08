import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { splitConditions } from '../condition-links.mjs';
import { slugify } from '../slug';
import { withBase } from '../url';
import { getDnd, type Weapon } from './data';

/** What using an echo takes, as shown on its page and in the finder's chips. */
export const ECHO_USES = ['Action', 'Bonus action', 'Reaction', 'With an attack', 'Free', 'Not stated'] as const;
export type EchoUse = (typeof ECHO_USES)[number];

/** Damage Scaling: the Echo Damage table. At each level, every d6 in an echo's text gets this many more dice. */
export const ECHO_DAMAGE: [level: number, extra: number][] = [
	[5, 1],
	[9, 2],
	[13, 3],
	[17, 4],
	[20, 5],
];

/** Days of downtime an echo of each tier costs (Quick Reference). */
export const PRICE_PER_TIER = 10;

/** The character tiers used for stress: 1 at levels 1–4, 2 at 5–10, 3 at 11–16, 4 at 17–20. */
export const TIER_LEVELS: [tier: number, from: number, to: number][] = [
	[1, 1, 4],
	[2, 5, 10],
	[3, 11, 16],
	[4, 17, 20],
];

export interface EchoTier {
	tier: number;
	/** The data file's and page's name: "tier-1". */
	key: string;
	/** "Tier 1 Echoes" */
	title: string;
	/** "Tier 1" */
	label: string;
	href: string;
	/** Days of downtime. */
	price: number;
	echoes: Echo[];
}

/** A weapon that can hold an echo. For a switch weapon, the form (or forms) it can hold it in. */
export interface EchoFit {
	weapon: Weapon;
	form?: string;
}

export interface Echo {
	name: string;
	anchor: string;
	tier: EchoTier;
	/** Its page: /dnd/echoes/tier-1/assassins-gambit/. */
	href: string;
	applicable: string;
	uses: EchoUse;
	duration?: string;
	unlimited: boolean;
	summary: string;
	text: string;
	/** Every weapon on the site that can hold it, in the order of the weapon pages. */
	fits: EchoFit[];
	/** Whether a shield can hold it. */
	shield: boolean;
	where: string;
}

export interface EchoData {
	tiers: EchoTier[];
	echoes: Echo[];
	overviewHref: string;
	rulesHref: string;
	finderHref: string;
	exhaustHref: string;
	stressHref: string;
}

let cached: Promise<EchoData> | undefined;

/**
 * Loads every echo from src/content/dnd/echoes/ and works out which weapons can hold each one.
 * Stops the build if a tier file has no page (or the other way round), two echoes share a name,
 * a "fits" or "except" part names a group, property, weapon or table that doesn't exist, or an
 * echo fits no weapon and no shield.
 */
export function getEchoes(): Promise<EchoData> {
	if (import.meta.env.DEV) return load();
	return (cached ??= load());
}

/** A damage type a "damage" part can name. */
const DAMAGE_TYPES = ['bludgeoning', 'piercing', 'slashing', 'fire', 'cold', 'poison', 'acid', 'lightning', 'thunder', 'force', 'necrotic', 'radiant', 'psychic'];

interface Part {
	raw: string;
	shield: boolean;
	test: (w: Weapon) => boolean;
}

async function load(): Promise<EchoData> {
	const problems: string[] = [];
	const dnd = await getDnd();

	// Every property a weapon has, its own and the ones its table and group give it. Only the names
	// written on the weapon count: a versatile weapon isn't two-handed just because both share a rules entry.
	const keysOf = new Map<Weapon, Set<string>>();
	for (const w of dnd.weapons) {
		keysOf.set(w, new Set([...w.properties, ...w.table.grants, ...w.group.grants].map((tag) => tag.key)));
	}
	const has = (w: Weapon, prop: string) => keysOf.get(w)!.has(slugify(prop));

	/** Reads one entry of "fits" or "except" (the file header lists what they can say). */
	const parse = (raw: string, where: string): Part | undefined => {
		const fail = (why: string) => {
			problems.push(`"${raw}" in ${where}: ${why}`);
			return undefined;
		};
		let rest = raw.trim();
		let meleeOnly = false;
		if (/\s+melee only$/i.test(rest)) {
			meleeOnly = true;
			rest = rest.replace(/\s+melee only$/i, '');
		}
		const mods: { with: boolean; prop: string }[] = [];
		let m: RegExpExecArray | null;
		while ((m = /\s+(with|without)\s+([a-z-]+)$/i.exec(rest))) {
			mods.unshift({ with: m[1].toLowerCase() === 'with', prop: m[2] });
			rest = rest.slice(0, m.index);
		}
		for (const mod of mods) {
			if (!dnd.propertyByKey.has(slugify(mod.prop))) return fail(`there is no weapon property called "${mod.prop}".`);
		}
		const [kind, ...words] = rest.split(/\s+/);
		const arg = words.join(' ');
		let base: (w: Weapon) => boolean;
		switch (kind.toLowerCase()) {
			case 'melee':
				base = (w) => w.group.type === 'Melee';
				break;
			case 'shield':
				if (mods.length || meleeOnly) return fail('"shield" can\'t take "with", "without" or "melee only".');
				return { raw, shield: true, test: () => false };
			case 'group': {
				const group = dnd.groups.find((g) => g.id === arg);
				if (!group) return fail(`there is no weapon group "${arg}". Use one of: ${dnd.groups.map((g) => g.id).join(', ')}.`);
				base = (w) => w.group === group;
				break;
			}
			case 'property':
				if (!dnd.propertyByKey.has(slugify(arg))) return fail(`there is no weapon property called "${arg}".`);
				base = (w) => has(w, arg);
				break;
			case 'weapon': {
				const weapon = dnd.weaponByName.get(slugify(arg));
				if (!weapon) return fail(`there is no weapon called "${arg}". Write its name as on its weapon page.`);
				base = (w) => w === weapon;
				break;
			}
			case 'named': {
				const word = new RegExp(`\\b${arg.toLowerCase().replace(/[^a-z0-9 -]/g, '')}s?\\b`);
				base = (w) => word.test(w.title.toLowerCase());
				if (!dnd.weapons.some(base)) return fail(`no weapon has "${arg}" in its name.`);
				break;
			}
			case 'table': {
				const anchor = slugify(arg);
				if (!dnd.groups.some((g) => g.tables.some((t) => t.anchor === anchor))) {
					return fail(`no weapon table is headed "${arg}".`);
				}
				base = (w) => w.table.anchor === anchor;
				break;
			}
			case 'damage':
				if (!DAMAGE_TYPES.includes(arg.toLowerCase())) return fail(`"${arg}" isn't a damage type.`);
				base = (w) => new RegExp(`\\b${arg.toLowerCase()}\\b`).test((w.damage ?? '').toLowerCase());
				break;
			default:
				return fail(
					'it should start with melee, shield, group, property, weapon, named, table or damage (see the header of the file).',
				);
		}
		return {
			raw,
			shield: false,
			test: (w) =>
				base(w) && (!meleeOnly || w.group.type === 'Melee') && mods.every((mod) => has(w, mod.prop) === mod.with),
		};
	};

	const pages = await getCollection('docs', (p) => p.id.startsWith('dnd/echoes/') && Boolean(p.data.echoes));
	const files = await getCollection('dndEchoes');
	const tiers: EchoTier[] = [];
	const echoes: Echo[] = [];

	for (const file of files.sort((a, b) => a.data.tier - b.data.tier)) {
		const where = file.filePath ?? `src/content/dnd/echoes/${file.id}.yaml`;
		const key = `tier-${file.data.tier}`;
		if (file.id !== key) {
			problems.push(`${where} says "tier: ${file.data.tier}", so the file should be called ${key}.yaml.`);
			continue;
		}
		const page = pages.find((p) => p.id === `dnd/echoes/${key}`);
		if (!page) {
			problems.push(`${where} has no page. Add src/content/docs/dnd/echoes/${key}.mdx with "echoes: { tier: ${file.data.tier} }".`);
			continue;
		}
		const tier: EchoTier = {
			tier: file.data.tier,
			key,
			title: page.data.title,
			label: page.data.sidebar.label ?? `Tier ${file.data.tier}`,
			href: withBase(`dnd/echoes/${key}/`),
			price: PRICE_PER_TIER * file.data.tier,
			echoes: [],
		};
		for (const e of file.data.echoes) {
			const at = `${where} (${e.name})`;
			const parts = e.fits.map((f) => parse(f, at)).filter((p): p is Part => Boolean(p));
			const except = (e.except ?? []).map((f) => parse(f, at)).filter((p): p is Part => Boolean(p));
			const fitsWeapon = (w: Weapon) => parts.some((p) => p.test(w)) && !except.some((p) => p.test(w));
			const fits: EchoFit[] = [];
			for (const w of dnd.weapons) {
				if (w.group.type === 'Switch') {
					const forms = [w.form1, w.form2]
						.map((f) => (f ? dnd.weaponByName.get(slugify(f)) : undefined))
						.filter((f): f is Weapon => Boolean(f) && fitsWeapon(f!));
					if (forms.length) fits.push({ weapon: w, form: forms.length === 2 ? 'either form' : `${plainName(forms[0].title)} form` });
				} else if (fitsWeapon(w)) fits.push({ weapon: w });
			}
			const shield = parts.some((p) => p.shield) && !except.some((p) => p.shield);
			if (parts.length === e.fits.length && fits.length === 0 && !shield) {
				problems.push(`${at}: no weapon on the site fits "fits", so no one could hold this echo. Check "fits" and "except".`);
			}
			const anchor = slugify(e.name);
			const echo: Echo = {
				name: e.name,
				anchor,
				tier,
				href: withBase(`dnd/echoes/${key}/${anchor}/`),
				applicable: e.applicable,
				uses: e.uses,
				duration: e.duration,
				unlimited: e.unlimited ?? false,
				summary: e.summary,
				text: e.text,
				fits,
				shield,
				where: at,
			};
			tier.echoes.push(echo);
			echoes.push(echo);
		}
		tier.echoes.sort((a, b) => a.name.localeCompare(b.name));
		tiers.push(tier);
	}
	for (const p of pages) {
		const key = p.id.slice('dnd/echoes/'.length);
		if (!files.some((f) => f.id === key)) {
			problems.push(`${p.filePath ?? p.id} is a tier page, but there is no src/content/dnd/echoes/${key}.yaml.`);
		}
		if (p.data.echoes && key !== `tier-${p.data.echoes.tier}`) {
			problems.push(`${p.filePath ?? p.id} says "echoes: { tier: ${p.data.echoes.tier} }", so it should be called tier-${p.data.echoes.tier}.mdx.`);
		}
	}
	problems.push(
		...findDuplicates(
			echoes.map((e) => ({ name: e.name, where: e.where })),
			'echo',
			'Every echo gets its own page, so two echoes cannot share a name.',
		),
	);

	failOnProblems('the Echoes of Battle', problems);
	return {
		tiers,
		echoes,
		overviewHref: withBase('dnd/echoes/'),
		rulesHref: withBase('dnd/echoes/rules/'),
		finderHref: withBase('dnd/echoes/#find-an-echo'),
		exhaustHref: withBase('dnd/exhaust-and-stress/#exhaust'),
		stressHref: withBase('dnd/exhaust-and-stress/#stress'),
	};
}

/** Days of downtime, written out: "10 days of downtime". */
export const priceText = (tier: EchoTier) => `${tier.price} days of downtime`;

/** For a tier's card: who pays stress to use its echoes. */
export function stressLine(tier: number): string {
	const below = TIER_LEVELS.filter(([t]) => t < tier).map(([t, , to]) => ({ stress: tier - t, below: to + 1 }));
	if (below.length === 0) return 'No stress for any character.';
	return (
		below.map((b, i) => `${b.stress} stress${i === 0 ? ' per use' : ''} below ${ordinal(b.below)} level`).join(', ') + '.'
	);
}

export function ordinal(n: number): string {
	const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
	return `${n}${s}`;
}

/** "Sword, bastard" -> "bastard sword", "Battleaxe" -> "battleaxe": a weapon's name as it reads in a sentence. */
export function plainName(title: string): string {
	const [head, ...rest] = title.split(', ');
	return (rest.length ? `${rest.join(' ')} ${head}` : head).toLowerCase();
}

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * One line of an echo's text or summary as HTML: curly quotes and apostrophes, *italics*, **bold**,
 * [links](/dnd/...), and every d6 wrapped so "Your level" can add the Echo Damage dice.
 * With `linked` (the echo's own page), the first time each condition is named it links to the
 * Conditions page, like everywhere else on the site (src/lib/condition-links.mjs).
 */
export function echoInline(text: string, linked?: Set<string>): string {
	const html = escape(text)
		.replace(/\[([^\]]+)\]\((\/[^)\s]+)\)/g, (_, label, href) => `<a href="${withBase(href.replace(/^\//, ''))}">${label}</a>`)
		.replace(/(^|[\s(\[—])"/g, '$1“')
		.replace(/"(?![^<]*>)/g, '”')
		.replace(/'/g, '’')
		.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
		.replace(/\*([^*]+)\*/g, '<em>$1</em>')
		.replace(/\b(\d+)d6\b/g, '<span class="ab-d6" data-n="$1">$1d6</span>');
	if (!linked) return html;
	// Link condition names in the text between tags, never inside a link.
	let inLink = false;
	return html
		.split(/(<[^>]+>)/)
		.map((piece) => {
			if (piece.startsWith('<')) {
				if (/^<a[\s>]/.test(piece)) inLink = true;
				else if (piece === '</a>') inLink = false;
				return piece;
			}
			if (inLink || !piece) return piece;
			return splitConditions(piece, linked, undefined)
				.map((part: string | { word: string; anchor: string }) =>
					typeof part === 'string'
						? part
						: `<a class="ab-cond" href="${withBase(`dnd/conditions/#${part.anchor}`)}">${part.word}</a>`,
				)
				.join('');
		})
		.join('');
}

/** An echo's text as HTML: paragraphs and "- " lists. */
export function echoHtml(text: string): string {
	const out: string[] = [];
	const linked = new Set<string>();
	for (const block of text.trim().split(/\n\s*\n/)) {
		const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
		let para: string[] = [];
		let list: string[] = [];
		const flush = () => {
			if (para.length) out.push(`<p>${echoInline(para.join(' '), linked)}</p>`);
			if (list.length) out.push(`<ul>${list.map((li) => `<li>${echoInline(li, linked)}</li>`).join('')}</ul>`);
			para = [];
			list = [];
		};
		for (const line of lines) {
			if (line.startsWith('- ')) {
				if (para.length) flush();
				list.push(line.slice(2));
			} else {
				if (list.length) flush();
				para.push(line);
			}
		}
		flush();
	}
	return out.join('\n');
}

/**
 * The weapon to show in "write it as Battleaxe (Barbaric Roar)": the first one that fits whose name
 * has no comma (so it doesn't read oddly next to the parentheses), or a shield.
 */
export function sheetExample(echo: Echo): string {
	const plain = echo.fits.find((f) => !f.form && !f.weapon.title.includes(','));
	if (plain) return plain.weapon.title;
	if (echo.shield || echo.fits.length === 0) return 'Shield';
	return echo.fits[0].weapon.title;
}
