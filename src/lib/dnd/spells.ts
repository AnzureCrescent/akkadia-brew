import { getCollection, type CollectionEntry } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { splitConditions } from '../condition-links.mjs';
import { slugify } from '../slug';
import { withBase } from '../url';
import { ordinal } from './feats';

/**
 * The Hemomancy Costs table: the fewest and most hit points you can spend on a hemomancy spell
 * of each level. Shown on Spellcasting Rules and next to every hemomancy spell.
 * Cantrips have no row: a hemomancy cantrip costs only what its own text says (blood_cost).
 */
export const HEMOMANCY_COSTS: Record<number, [number, number]> = {
	1: [1, 10],
	2: [4, 15],
	3: [7, 20],
	4: [10, 25],
	5: [13, 30],
	6: [16, 35],
	7: [19, 40],
	8: [22, 45],
	9: [25, 50],
};

/** Spellcasting classes from the core rules that spells can list. The server's own classes come from classes.yaml. */
export const CORE_CASTERS = ['Bard', 'Sorcerer', 'Warlock'];
/**
 * Other classes played on the server whose spell lists come from the books. Add one here if the
 * build says a class is unknown. (Valda's warmage isn't played, so its lists were left out.)
 */
export const OTHER_CLASSES: string[] = ['Investigator', 'Martyr'];

/**
 * Expanded Access: classes that can learn whole groups of these spells, from
 * src/content/dnd/expanded-access.yaml. A spell counts if it matches any of the entry's filters
 * (lists, schools, name_contains, ritual) and passes its limits (max_level, except_sources).
 */
export interface AccessRule {
	className: string;
	/** As written on Spellcasting Rules. *Italics* work. */
	rule: string;
	test: (s: Spell) => boolean;
}

export interface SpellSource {
	tag: string;
	name: string;
	anchor: string;
	homebrew: boolean;
	spells: Spell[];
}

/** A level page: one page in src/content/docs/dnd/spells/ with `spells:` in its frontmatter. */
export interface SpellLevel {
	level: number;
	/** The page's file name and the spells' folder name: "1st-level". */
	key: string;
	/** Page title: "1st-Level Spells". */
	title: string;
	/** Sidebar label: "1st Level". */
	label: string;
	/** For chips and the table: "Cantrip", "1st". */
	short: string;
	/** The heading over the written-out homebrew spells: "Homebrew 1st-Level Spells". */
	homebrewHeading: string;
	href: string;
	spells: Spell[];
}

export interface Spell {
	id: string;
	name: string;
	anchor: string;
	level: number;
	page: SpellLevel;
	/** Its card: /dnd/spells/<level>/<spell>/. */
	href: string;
	homebrew: boolean;
	school?: string;
	tradition?: string;
	/** Hemomancy spells: "blood price" or "tagged"; undefined until checked against its book. */
	hemomancy?: 'blood price' | 'tagged';
	/** A blood price cantrip's own cost, e.g. "1 hit point". */
	bloodCost?: string;
	source: SpellSource;
	alt: boolean;
	bookPage?: string;
	castingTime?: string;
	range?: string;
	components?: string;
	duration?: string;
	concentration: boolean;
	ritual: boolean;
	/** The classes whose lists it's on. */
	classes: string[];
	/** Those, plus every class that gets it through Expanded Access. */
	allClasses: string[];
	/** The classes that get it only through Expanded Access. */
	accessClasses: string[];
	attackSave?: string;
	damageEffect?: string;
	summary?: string;
	/** For a spell from a book: whether its book's details (school or classes) are in yet. */
	hasBookDetails: boolean;
	/** The file it's written in, for error messages. */
	where: string;
	/** Homebrew spells only: the Markdown file with its text. */
	entry?: CollectionEntry<'dndSpells'>;
	/** Spells from the books written out with text: in their YAML entry: that text as HTML. */
	textHtml?: string;
}

export interface SpellData {
	levels: SpellLevel[];
	spells: Spell[];
	sources: SpellSource[];
	/** Every class in the class picker, A to Z. */
	classes: string[];
	/** The Expanded Access rules, A to Z by class. */
	access: AccessRule[];
	rulesHref: string;
}

let cached: Promise<SpellData> | undefined;

/** Every spell, level and source, checked once per build (every time in `npm run dev`). */
export function getSpells(): Promise<SpellData> {
	if (import.meta.env.DEV) return load();
	return (cached ??= load());
}

/** "Evocation cantrip (graviturgy)", "1st-level conjuration": the line under a spell's name. */
export function spellKind(s: Spell): string {
	const kind = !s.school
		? s.level === 0
			? 'Cantrip'
			: `${ordinal(s.level)}-level spell`
		: s.level === 0
			? `${s.school} cantrip`
			: `${ordinal(s.level)}-level ${s.school.toLowerCase()}`;
	return s.tradition ? `${kind} (${s.tradition})` : kind;
}

/**
 * What a hemomancy spell costs, short, for tables: "1–10 HP" (blood price), "optional, up to 15 HP"
 * (tagged), "1 hit point" or "no HP cost" (cantrips). Undefined for other spells.
 */
export function hemomancyCost(s: Spell): string | undefined {
	if (s.tradition !== 'hemomancy') return undefined;
	const row = HEMOMANCY_COSTS[s.level];
	if (!s.hemomancy) return 'cost not checked yet';
	if (s.level === 0) return s.hemomancy === 'blood price' ? (s.bloodCost ?? 'see its text') : 'no HP cost';
	if (!row) return undefined;
	return s.hemomancy === 'blood price' ? `${row[0]}–${row[1]} HP` : `optional, up to ${row[1]} HP`;
}

const fileOf = (e: CollectionEntry<'dndSpells'>) => e.filePath ?? `src/content/dnd/spells/homebrew/${e.id}.md`;

async function load(): Promise<SpellData> {
	const problems: string[] = [];
	const rulesHref = withBase('dnd/spells/rules/');

	const sourceEntries = await getCollection('dndSpellSources');
	const sources: SpellSource[] = sourceEntries.map((e) => ({
		tag: e.data.tag,
		name: e.data.name,
		anchor: slugify(e.data.tag),
		homebrew: e.data.tag === 'HB',
		spells: [],
	}));
	problems.push(
		...findDuplicates(
			sources.map((s) => ({ name: s.tag, where: 'src/content/dnd/spell-sources.yaml' })),
			'source tag',
			'Each book needs its own tag.',
		),
	);
	const sourceByTag = new Map(sources.map((s) => [s.tag, s]));

	const pages = (await getCollection('docs', (p) => p.id.startsWith('dnd/spells/') && Boolean(p.data.spells))).sort(
		(a, b) => a.data.spells!.level - b.data.spells!.level,
	);
	const levels: SpellLevel[] = pages.map((p) => {
		const level = p.data.spells!.level;
		const key = p.id.slice('dnd/spells/'.length);
		return {
			level,
			key,
			title: p.data.title,
			label: p.data.sidebar.label ?? p.data.title,
			short: level === 0 ? 'Cantrip' : ordinal(level),
			homebrewHeading: level === 0 ? 'Homebrew Cantrips' : `Homebrew ${ordinal(level)}-Level Spells`,
			href: withBase(`dnd/spells/${key}/`),
			spells: [],
		};
	});
	for (const clash of findDuplicates(
		levels.map((l) => ({ name: String(l.level), where: `src/content/docs/dnd/spells/${l.key}.mdx` })),
		'spell level',
		'Each level has one page.',
	)) {
		problems.push(clash.replace('Duplicate spell level name', 'Two pages for spell level'));
	}
	const levelByKey = new Map(levels.map((l) => [l.key, l]));

	const accessEntries = (await getCollection('dndExpandedAccess')).map((e) => e.data);
	const classEntries = await getCollection('dndClasses');
	const knownClasses = new Set(
		[...classEntries.map((c) => c.data.name), ...CORE_CASTERS, ...OTHER_CLASSES, ...accessEntries.map((a) => a.class)].map(
			(c) => c.toLowerCase(),
		),
	);
	const accessFile = 'src/content/dnd/expanded-access.yaml';
	problems.push(
		...findDuplicates(
			accessEntries.map((a) => ({ name: a.class, where: accessFile })),
			'Expanded Access class',
			'Each class gets one entry.',
		),
	);
	const access: AccessRule[] = accessEntries
		.map((a) => {
			for (const c of a.lists ?? []) {
				if (!knownClasses.has(c.toLowerCase())) {
					problems.push(`${accessFile}: ${a.class} lists "${c}", which isn't a known class.`);
				}
			}
			for (const tag of a.except_sources ?? []) {
				if (!sourceByTag.has(tag)) problems.push(`${accessFile}: ${a.class} excludes "${tag}", which isn't in spell-sources.yaml.`);
			}
			if (!a.lists && !a.schools && !a.name_contains && !a.ritual) {
				problems.push(`${accessFile}: ${a.class} has no lists, schools, name_contains or ritual, so it matches nothing.`);
			}
			const lists = (a.lists ?? []).map((c) => c.toLowerCase());
			const words = (a.name_contains ?? []).map((w) => w.toLowerCase());
			const test = (s: Spell) =>
				(s.classes.some((c) => lists.includes(c.toLowerCase())) ||
					(a.schools ?? []).includes(s.school as never) ||
					words.some((w) => s.name.toLowerCase().includes(w)) ||
					(Boolean(a.ritual) && s.ritual)) &&
				(a.max_level === undefined || s.level <= a.max_level) &&
				!(a.except_sources ?? []).includes(s.source.tag);
			return { className: a.class, rule: a.rule, test };
		})
		.sort((x, y) => x.className.localeCompare(y.className));

	const homebrewSource = sourceByTag.get('HB');
	if (!homebrewSource) {
		problems.push('src/content/dnd/spell-sources.yaml needs an HB entry: it\'s the source of every homebrew spell.');
	}
	const levelsList = levels.map((l) => l.key).join(', ');

	/** Everything a spell has, from either kind of file. */
	type Fields = {
		name: string;
		school?: string;
		tradition?: string;
		hemomancy?: 'blood price' | 'tagged';
		blood_cost?: string;
		alt?: boolean;
		page?: string;
		casting_time?: string;
		range?: string;
		components?: string;
		duration?: string;
		ritual?: boolean;
		classes?: string[];
		attack_save?: string;
		damage_effect?: string;
		summary?: string;
		text?: string;
	};
	const spells: Spell[] = [];
	function add(d: Fields, page: SpellLevel, source: SpellSource, where: string, entry?: CollectionEntry<'dndSpells'>) {
		for (const c of d.classes ?? []) {
			if (!knownClasses.has(c.toLowerCase())) {
				problems.push(
					`${where} lists the class "${c}" for ${d.name}, which isn't a known class.\n    Check the spelling, or add it to OTHER_CLASSES in src/lib/dnd/spells.ts.`,
				);
			}
		}
		if (d.hemomancy && d.tradition !== 'hemomancy') {
			problems.push(`${where}: ${d.name} has hemomancy: ${d.hemomancy}, but its tradition isn't hemomancy.`);
		}
		if (d.blood_cost && !(page.level === 0 && d.hemomancy === 'blood price')) {
			problems.push(`${where}: ${d.name} has a blood_cost, which is only for blood price cantrips.`);
		}
		if (page.level === 0 && d.hemomancy === 'blood price' && !d.blood_cost) {
			problems.push(`${where}: ${d.name} is a blood price cantrip, so it needs blood_cost (what its text says it costs).`);
		}
		const homebrew = source.homebrew;
		const anchor = slugify(d.name);
		spells.push({
			id: `${page.key}/${anchor}`,
			name: d.name,
			anchor,
			level: page.level,
			page,
			href: `${page.href}${anchor}/`,
			homebrew,
			school: d.school,
			tradition: d.tradition,
			hemomancy: d.hemomancy,
			bloodCost: d.blood_cost,
			source,
			alt: Boolean(d.alt),
			bookPage: d.page,
			castingTime: d.casting_time,
			range: d.range,
			components: d.components,
			duration: d.duration,
			concentration: /^concentration\b/i.test(d.duration ?? ''),
			ritual: Boolean(d.ritual),
			classes: d.classes ?? [],
			allClasses: [],
			accessClasses: [],
			attackSave: d.attack_save,
			damageEffect: d.damage_effect,
			summary: d.summary,
			hasBookDetails: homebrew || Boolean(d.school) || Boolean(d.classes?.length),
			where,
			entry,
			textHtml: d.text ? spellTextHtml(d.text) : undefined,
		});
	}

	// Homebrew: one Markdown file per spell, in a folder named after its level page.
	for (const entry of await getCollection('dndSpells')) {
		const where = fileOf(entry);
		const folder = entry.id.includes('/') ? entry.id.split('/')[0] : '';
		const page = levelByKey.get(folder);
		if (!page) {
			problems.push(
				`${where} is in the folder "${folder || '(none)'}", but there's no level page src/content/docs/dnd/spells/${folder || '(none)'}.mdx with spells: in its frontmatter.\n    Move the file into one of these folders: ${levelsList}.`,
			);
			continue;
		}
		if (!entry.body?.trim()) {
			problems.push(`${where} is a homebrew spell, so its text goes below the frontmatter, but there's none.`);
		}
		if (homebrewSource) add(entry.data, page, homebrewSource, where, entry);
	}

	// Books: one YAML file per level, named after its level page.
	for (const file of await getCollection('dndBookSpells')) {
		const where = file.filePath ?? `src/content/dnd/spells/books/${file.id}.yaml`;
		const page = levelByKey.get(file.id);
		if (!page) {
			problems.push(
				`${where} doesn't match a level page: there's no src/content/docs/dnd/spells/${file.id}.mdx with spells: in its frontmatter.\n    Name it after one of: ${levelsList}.`,
			);
			continue;
		}
		for (const d of file.data.spells) {
			const source = sourceByTag.get(d.source);
			if (!source) {
				problems.push(
					`${d.name} in ${where} has source: ${d.source}, which isn't in src/content/dnd/spell-sources.yaml.\n    Use one of: ${sources.map((x) => x.tag).join(', ')}, or add the book there first.`,
				);
				continue;
			}
			if (source.homebrew) {
				problems.push(
					`${d.name} in ${where} has source: HB. Homebrew spells go in src/content/dnd/spells/homebrew/${page.key}/, one file each, with their text.`,
				);
				continue;
			}
			add(d, page, source, where);
		}
	}

	// The same spell twice (same name and book), or two spells that would share an anchor on one page.
	problems.push(
		...findDuplicates(
			spells.map((s) => ({ name: `${s.name} ${s.source.tag}`, where: s.where })),
			'spell',
			'The same spell from the same book is listed twice.',
		).map((p) => p.replace(/ (\S+)" appears/, '" from $1 appears')),
	);
	for (const l of levels) {
		const onPage = spells.filter((s) => s.page === l);
		problems.push(
			...findDuplicates(
				onPage.map((s) => ({ name: s.name, where: s.where })),
				`${l.short.toLowerCase()}-level spell`,
				'Two spells on the same level page would get the same link.',
			),
		);
	}

	const byName = (a: Spell, b: Spell) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
	spells.sort((a, b) => a.level - b.level || byName(a, b));
	for (const s of spells) {
		const extra = access.filter((a) => a.test(s)).map((a) => a.className);
		s.allClasses = [...new Set([...s.classes, ...extra])].sort();
		s.accessClasses = s.allClasses.filter((c) => !s.classes.includes(c));
		s.page.spells.push(s);
		s.source.spells.push(s);
	}

	const classes = [...new Set([...spells.flatMap((s) => s.classes), ...access.map((a) => a.className)])].sort();

	failOnProblems('the spells', problems);
	return { levels, spells, sources, classes, access, rulesHref };
}

/**
 * A book spell's text: (written in its YAML entry) as HTML, laid out like a homebrew spell's text:
 * paragraphs, "- " lists, ***bold italic*** (At Higher Levels.), **bold**, *italics*,
 * [links](/dnd/...), and curly quotes. The first time each condition is named, it links to the
 * Conditions page, the same as in every other D&D text (src/lib/condition-links.mjs).
 */
export function spellTextHtml(text: string): string {
	const linked = new Set<string>();
	const inline = (line: string) => {
		const html = line
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/\[([^\]]+)\]\((\/[^)\s]+)\)/g, (_, label, href) => `<a href="${withBase(href.replace(/^\//, ''))}">${label}</a>`)
			.replace(/(^|[\s(\[—])"/g, '$1“')
			.replace(/"(?![^<]*>)/g, '”')
			.replace(/'/g, '’')
			.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
			.replace(/\*([^*]+)\*/g, '<em>$1</em>');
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
	};
	const out: string[] = [];
	for (const block of text.trim().split(/\n\s*\n/)) {
		const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
		let para: string[] = [];
		let list: string[] = [];
		const flush = () => {
			if (para.length) out.push(`<p>${inline(para.join(' '))}</p>`);
			if (list.length) out.push(`<ul>${list.map((li) => `<li>${inline(li)}</li>`).join('')}</ul>`);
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
