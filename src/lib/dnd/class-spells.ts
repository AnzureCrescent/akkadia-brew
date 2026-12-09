import { getCollection } from 'astro:content';
import { failOnProblems } from '../checks';
import { slugify } from '../slug';
import { withBase } from '../url';
import { ordinal } from './feats';
import { getSpells, type Spell } from './spells';

/**
 * A class's spell list page (the Voyager's): every spell the class can get, from
 * src/content/dnd/class-spells/<class>.yaml (its own list and its groups, such as the voyager's
 * spirits) and from the Spells compendium (spells that list the class, and its Expanded Access).
 */

/** Where a spell comes from: the class's own list, one of its groups (a spirit), or Expanded Access. */
export interface SpellFrom {
	kind: 'list' | 'group' | 'access';
	label: string;
	href?: string;
	/** For a group: its key, e.g. "astral". */
	key?: string;
}

export interface ClassSpellRow {
	name: string;
	level: number;
	/** Its card on this site, if it has one. */
	spell?: Spell;
	school?: string;
	/** Spells with no card: the book's tag and full name. */
	book?: { tag: string; name: string };
	from: SpellFrom[];
	/** Words to search: name, school, book, summary, and the group (spirit) that gives it. */
	text: string;
}

export interface ClassSpellGroup {
	key: string;
	name: string;
	href: string;
}

export interface ClassSpellData {
	className: string;
	maxLevel: number;
	levels: { level: number; rows: ClassSpellRow[] }[];
	group?: { label: string; chip: string; storage: string; items: ClassSpellGroup[] };
	accessHref: string;
	total: number;
}

/** A level's heading on a class's spell list page, and its anchor: "Cantrips", "1st Level". */
export function levelHeading(level: number): { text: string; slug: string } {
	const text = level === 0 ? 'Cantrips' : `${ordinal(level)} Level`;
	return { text, slug: slugify(text) };
}

const cache = new Map<string, Promise<ClassSpellData>>();

export function getClassSpells(className: string): Promise<ClassSpellData> {
	if (import.meta.env.DEV) return load(className);
	if (!cache.has(className)) cache.set(className, load(className));
	return cache.get(className)!;
}

async function load(className: string): Promise<ClassSpellData> {
	const entries = await getCollection('dndClassSpells');
	const entry = entries.find((e) => e.data.class === className);
	const where = entry?.filePath ?? `src/content/dnd/class-spells/${slugify(className)}.yaml`;
	if (!entry) failOnProblems(where, [`There's no class-spells file for ${className}.`]);
	const data = entry!.data;
	const { spells, rulesHref } = await getSpells();
	const byName = new Map(spells.map((s) => [`${slugify(s.name)}|${s.level}`, s]));
	const problems: string[] = [];
	const rows = new Map<string, ClassSpellRow>();
	const accessHref = `${rulesHref}#expanded-access`;

	function add(
		item: { name: string; level: number; card?: string; school?: string; source?: string },
		from: SpellFrom,
		what: string,
	) {
		const spell = byName.get(`${slugify(item.card ?? item.name)}|${item.level}`);
		if (item.card && !spell) problems.push(`${what}: ${item.name} uses the card "${item.card}", but there's no such spell at that level.`);
		if (!spell && (!item.school || !item.source)) {
			problems.push(`${what}: ${item.name} has no card on the site, so it needs school: and source:.`);
		}
		if (!spell && item.source && !data.books[item.source]) {
			problems.push(`${what}: ${item.name}'s source "${item.source}" isn't one of the books: at the top.`);
		}
		const key = spell ? spell.id : `${slugify(item.name)}|${item.level}`;
		const row =
			rows.get(key) ??
			({
				name: spell?.name ?? item.name,
				level: item.level,
				spell,
				school: spell ? spell.school : item.school,
				book: spell ? undefined : { tag: item.source ?? '', name: data.books[item.source ?? ''] ?? '' },
				from: [],
				text: '',
			} satisfies ClassSpellRow);
		if (row.from.some((f) => f.kind === from.kind && f.label === from.label)) {
			if (from.kind !== 'list' || what !== 'compendium') problems.push(`${what}: ${item.name} is listed twice.`);
		} else row.from.push(from);
		rows.set(key, row);
	}

	const listFrom: SpellFrom = { kind: 'list', label: `${className} list` };
	for (const s of data.spells) add(s, listFrom, 'spells');
	for (const s of spells) {
		if (s.classes.includes(className) && s.level <= data.max_level) add({ name: s.name, level: s.level }, listFrom, 'compendium');
	}
	const items: ClassSpellGroup[] = [];
	for (const g of data.groups?.items ?? []) {
		const key = slugify(g.name);
		items.push({ key, name: g.name, href: withBase(g.href) });
		for (const s of g.spells) add(s, { kind: 'group', label: g.name, href: withBase(g.href), key }, g.name);
	}
	for (const s of spells) {
		if (s.accessClasses.includes(className) && s.level <= data.max_level) {
			add({ name: s.name, level: s.level }, { kind: 'access', label: 'Expanded Access', href: accessHref }, 'access');
		}
	}
	for (const r of rows.values()) {
		if (r.level > data.max_level) problems.push(`${r.name} is level ${r.level}, above max_level ${data.max_level}.`);
		const order = { list: 0, group: 1, access: 2 };
		r.from.sort((a, b) => order[a.kind] - order[b.kind] || a.label.localeCompare(b.label));
		r.text = [
			r.name,
			r.school,
			r.spell?.tradition,
			r.spell ? r.spell.source.tag : r.book?.tag,
			r.spell ? r.spell.source.name : r.book?.name,
			r.spell?.summary,
			...r.from.filter((f) => f.kind === 'group').map((f) => f.label),
		]
			.filter(Boolean)
			.join(' ')
			.toLowerCase();
	}
	failOnProblems(where, problems);

	const all = [...rows.values()];
	const levels = [...new Set(all.map((r) => r.level))]
		.sort((a, b) => a - b)
		.map((level) => ({
			level,
			rows: all.filter((r) => r.level === level).sort((a, b) => a.name.localeCompare(b.name)),
		}));
	return {
		className,
		maxLevel: data.max_level,
		levels,
		group: data.groups ? { label: data.groups.label, chip: data.groups.chip, storage: data.groups.storage, items } : undefined,
		accessHref,
		total: all.length,
	};
}
