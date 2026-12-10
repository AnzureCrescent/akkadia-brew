import { getCollection, type CollectionEntry } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';
import { withBase } from '../url';
import { ordinal } from './feats';

/**
 * The warlock's eldritch invocations, from src/content/dnd/invocations.yaml. Each one's level and
 * pacts are read from its prerequisite line, for the filters on the Eldritch Invocations page and
 * the invocation tables on the pact boon pages.
 */

/** Where the invocations live. */
export const INVOCATIONS_PAGE = 'dnd/classes/warlock/invocations/';
/** The page of each pact boon the brew adds: dnd/classes/warlock/pact-of-the-doll/. */
export const pactBoonPage = (key: string) => `dnd/classes/warlock/pact-of-the-${key}/`;

export interface Pact {
	/** The word after "Pact of the", lower case: "doll". */
	key: string;
	/** "Doll". */
	name: string;
	/** "Pact of the Doll". */
	title: string;
	/** Its own page, for the four the brew adds. The book pacts aren't on the site. */
	href?: string;
}

const pact = (name: string, onSite = false): Pact => ({
	key: name.toLowerCase(),
	name,
	title: `Pact of the ${name}`,
	href: onSite ? withBase(pactBoonPage(name.toLowerCase())) : undefined,
});

/**
 * The pacts a warlock from the books can have, A to Z: the books' four, the brew's four (each on
 * its own page) and the Trigger, a homebrew pact some prerequisites name. These get a chip in
 * "Your pacts". Add one here if a new prerequisite names another pact a book warlock can take.
 */
export const PACTS: Pact[] = [
	pact('Blade'),
	pact('Chain'),
	pact('Cloak', true),
	pact('Doll', true),
	pact('Shield', true),
	pact('Steed', true),
	pact('Talisman'),
	pact('Tome'),
	pact('Trigger'),
];

/**
 * Pact Foci of the Alternate Warlock that some prerequisites name (Pact of the Hourglass...). These
 * invocations are for the warlock from the books, so they get no chip: an invocation that needs
 * one of these or a book pact shows for the book pact only.
 */
export const ALTERNATE_FOCI = ['chalice', 'hourglass', 'shroud'];

/**
 * The "Works with" filter on the Eldritch Invocations page: what an invocation's affects: field can
 * name, in the order the select lists them. Damage types are listed under their own heading.
 */
export const WORKS_WITH: { key: string; label: string; damage?: boolean }[] = [
	{ key: 'cantrips', label: 'Cantrips' },
	{ key: 'free-spells', label: 'Spells without a slot' },
	{ key: 'mystic-arcanum', label: 'Mystic Arcanum' },
	{ key: 'skills', label: 'Skills' },
	...['acid', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'poison', 'psychic', 'radiant', 'thunder'].map((t) => ({
		key: t,
		label: `${t[0].toUpperCase()}${t.slice(1)} damage`,
		damage: true,
	})),
];

/**
 * Patron types, like Pokémon types: each patron has one or two, and an invocation's prerequisite
 * asks for a type ("Water patron", "Air or Storm patron") instead of a named patron. These are the
 * "Patron type" filter's options (an invocation's patrons: field), A to Z. Settled with the user on
 * 2026-12-10; add a type here only when the user adds one.
 */
export const PATRON_TYPES: { key: string; label: string }[] = [
	'Air',
	'Chromatic',
	'Earth',
	'Eldritch',
	'Fey',
	'Fiend',
	'Fire',
	'Grave',
	'Metallic',
	'Plant',
	'Storm',
	'Tech',
	'Water',
	'Weapon',
].map((label) => ({ key: label.toLowerCase(), label }));

export interface Invocation {
	id: string;
	name: string;
	anchor: string;
	href: string;
	prerequisite?: string;
	/** The prerequisite as HTML: italics, links, pacts and invocations it names linked. */
	prerequisiteHtml?: string;
	/** The prerequisite for the table: without the words "feature" and "invocation"; empty if none. */
	shortPrerequisite: string;
	/** The one-line summary as HTML. */
	summaryHtml: string;
	/** Keys of WORKS_WITH. */
	affects: string[];
	/** Keys of PATRON_TYPES. */
	patrons: string[];
	/** The warlock level it needs; 0 if none. */
	level: number;
	/** The pacts it needs, any one of them (keys of PACTS and ALTERNATE_FOCI). Empty if none. */
	pacts: string[];
	/** Invocations its prerequisite names. */
	requires: Invocation[];
	/** The text, rendered with the site's Markdown processor. */
	html: string;
	entry: CollectionEntry<'dndInvocations'>;
}

export interface InvocationLevel {
	level: number;
	heading: string;
	slug: string;
	invocations: Invocation[];
}

/** The heading over each level's invocations: "Any Level", "5th Level". Also in "On this page". */
export function invocationLevelHeading(level: number): { text: string; slug: string } {
	const text = level === 0 ? 'Any Level' : `${ordinal(level)} Level`;
	return { text, slug: slugify(text) };
}

/** A prerequisite for the table: "7th level, Pact of the Steed feature, Hero's Steed invocation" →
 * "7th level, Pact of the Steed, Hero's Steed". */
function shortPrerequisite(plain: string): string {
	return plain
		.replace(/^(\s*\d+(?:st|nd|rd|th)) Level\b/, '$1 level')
		.replace(/ (feature|invocation)\b/gi, '')
		.replace(/'/g, '’')
		.trim();
}

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** One line of text as HTML: *italics* and curly apostrophes. */
function inlineHtml(text: string): string {
	return escape(text)
		.replace(/\*([^*]+)\*/g, '<em>$1</em>')
		.replace(/'/g, '’');
}

/** A prerequisite as HTML. Writes [label](/dnd/...) links and *italics*, and links what it names. */
function prerequisiteHtml(text: string, byName: Map<string, Invocation>, names: string[]): string {
	let html = escape(text)
		.replace(/\[([^\]]+)\]\((\/[^)\s]+)\)/g, (_, label, href) => `<a href="${withBase(href.replace(/^\//, ''))}">${label}</a>`)
		.replace(/\*([^*]+)\*/g, '<em>$1</em>')
		.replace(/'/g, '’');
	for (const p of PACTS.filter((p) => p.href)) {
		html = html.replace(new RegExp(`\\b${p.title}\\b`, 'g'), `<a href="${p.href}">${p.title}</a>`);
	}
	// Longest names first, so "Eldritch Warrior II" isn't caught as "Eldritch Warrior I".
	for (const name of names) {
		const shown = escape(name).replace(/'/g, '’');
		const re = new RegExp(`(?<![\\w>])${shown.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w<])`, 'g');
		html = html.replace(re, `<a href="#${byName.get(name)!.anchor}">${shown}</a>`);
	}
	return html;
}

let cached: Promise<{ invocations: Invocation[]; levels: InvocationLevel[] }> | undefined;

/** Every invocation, checked once per build (every time in `npm run dev`). */
export function getInvocations() {
	if (!cached || import.meta.env.DEV) cached = load();
	return cached;
}

async function load() {
	const entries = await getCollection('dndInvocations');
	const where = 'src/content/dnd/invocations.yaml';
	const problems: string[] = [];
	problems.push(
		...findDuplicates(
			entries.map((e) => ({ name: e.data.name, where: `${where} (${e.data.name})` })),
			'invocation',
			'Each invocation gets its own place on the page, found by its name.',
		),
	);
	const known = new Set([...PACTS.map((p) => p.key), ...ALTERNATE_FOCI]);
	const worksWith = new Set(WORKS_WITH.map((w) => w.key));
	const patronTypes = new Set(PATRON_TYPES.map((t) => t.key));
	const invocations: Invocation[] = entries
		.sort((a, b) => Number(a.id) - Number(b.id))
		.map((e) => {
			const pre = e.data.prerequisite?.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*/g, '');
			const lv = pre ? /(\d+)(?:st|nd|rd|th) level/i.exec(pre) : null;
			if (pre && /level/i.test(pre) && !lv) {
				problems.push(`${e.data.name}: its prerequisite mentions a level, but it can't be read ("${pre}"). Write it like "5th level".`);
			}
			const pacts = [...new Set([...(pre ?? '').matchAll(/\bPact of the (\w+)/gi)].map((m) => m[1].toLowerCase()))];
			for (const p of pacts) {
				if (!known.has(p)) problems.push(`${e.data.name}: its prerequisite names the Pact of the ${p}, which isn't in PACTS or ALTERNATE_FOCI in src/lib/dnd/invocations.ts.`);
			}
			const affects = e.data.affects ?? [];
			for (const a of affects) {
				if (!worksWith.has(a)) problems.push(`${e.data.name}: affects: names "${a}", which isn't in WORKS_WITH in src/lib/dnd/invocations.ts.`);
			}
			const patrons = e.data.patrons ?? [];
			for (const t of patrons) {
				if (!patronTypes.has(t)) problems.push(`${e.data.name}: patrons: names "${t}", which isn't in PATRON_TYPES in src/lib/dnd/invocations.ts.`);
			}
			if (patrons.length && !/patron/i.test(e.data.prerequisite ?? '')) {
				problems.push(`${e.data.name}: patrons: is set, but its prerequisite doesn't ask for a patron.`);
			}
			for (const t of patrons) {
				const label = PATRON_TYPES.find((x) => x.key === t)?.label;
				if (label && !new RegExp(`\\b${label}\\b`).test(e.data.prerequisite ?? '')) {
					problems.push(`${e.data.name}: patrons: has ${label}, but its prerequisite doesn't name that type.`);
				}
			}
			const anchor = slugify(e.data.name);
			return {
				id: e.id,
				name: e.data.name,
				anchor,
				href: withBase(`${INVOCATIONS_PAGE}#${anchor}`),
				prerequisite: e.data.prerequisite,
				shortPrerequisite: pre ? shortPrerequisite(pre) : '',
				summaryHtml: inlineHtml(e.data.summary),
				affects,
				patrons,
				level: lv ? Number(lv[1]) : 0,
				pacts,
				requires: [],
				html: e.rendered?.html ?? '',
				entry: e,
			};
		});
	const byName = new Map(invocations.map((i) => [i.name, i]));
	const names = [...byName.keys()].sort((a, b) => b.length - a.length);
	for (const inv of invocations) {
		if (!inv.prerequisite) continue;
		const plain = inv.prerequisite.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*/g, '');
		for (const name of names) {
			if (name !== inv.name && new RegExp(`(?<!\\w)${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\w)`).test(plain)) {
				inv.requires.push(byName.get(name)!);
			}
		}
		inv.prerequisiteHtml = prerequisiteHtml(inv.prerequisite, byName, names.filter((n) => n !== inv.name));
	}
	failOnProblems(where, problems);
	const levels: InvocationLevel[] = [...new Set(invocations.map((i) => i.level))]
		.sort((a, b) => a - b)
		.map((level) => {
			const h = invocationLevelHeading(level);
			return {
				level,
				heading: h.text,
				slug: h.slug,
				invocations: invocations
					.filter((i) => i.level === level)
					.sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })),
			};
		});
	return { invocations, levels };
}
