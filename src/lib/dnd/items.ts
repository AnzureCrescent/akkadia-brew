import { getCollection, type CollectionEntry } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';
import { costInGp } from './parse';

/** The headings on /dnd/mundane-items/, in page order. Items name theirs in `section`. */
export const SECTIONS = ['Alchemical Concoctions', 'Resins', 'Poisons', 'Inks', 'Alchemical Devices', 'Adventuring Gear', 'Tools', 'Trickware'] as const;
export type Section = (typeof SECTIONS)[number];

/** The price list's two groups, as on the brew's first page. Whetblades are gear. */
export const GROUPS: { name: string; sections: Section[]; whetblades: boolean }[] = [
	{ name: 'Consumables', sections: ['Alchemical Concoctions', 'Resins', 'Poisons', 'Inks'], whetblades: false },
	{ name: 'Gear', sections: ['Alchemical Devices', 'Adventuring Gear', 'Tools', 'Trickware'], whetblades: true },
];

export interface Item {
	/** As written in the file: "Dragon's Dab". */
	name: string;
	/** For showing on the page, with a curly apostrophe: "Dragon’s Dab". */
	title: string;
	anchor: string;
	section: Section;
	kind: string;
	cost?: string;
	/** "50 gp", or "50 gp or 3 PdA" for gear the Magic Shop also sells. */
	costText?: string;
	shop?: { pda: number; tier: number; book: string };
	summary: string;
	quick: string[];
	entry: CollectionEntry<'dndItems'>;
}

/** What an affinity adds to damage, in the order the affinity table lists them. */
export const ABILITIES = [
	{ id: 'str', label: 'Str', name: 'Strength' },
	{ id: 'dex', label: 'Dex', name: 'Dexterity' },
	{ id: 'con', label: 'Con', name: 'Constitution' },
	{ id: 'int', label: 'Int', name: 'Intelligence' },
	{ id: 'wis-cha', label: 'Wis or Cha', name: 'Wisdom or Charisma' },
	{ id: 'none', label: 'No modifier', name: '' },
] as const;
export type AbilityId = (typeof ABILITIES)[number]['id'];

export interface Affinity {
	name: string;
	/** Anchor on the page: "flame-art-affinity". */
	anchor: string;
	text: string;
	ability: AbilityId;
	/** The added damage's type, e.g. "cold". Undefined: the weapon's own type (or nothing is added). */
	damageType?: string;
	/** What a critical hit does, as written after "If you score a critical hit with this weapon,". */
	crit?: string;
	whetblade: Whetblade;
}

export interface Whetblade {
	name: string;
	anchor: string;
	kind: string;
	cost?: string;
	affinities: Affinity[];
}

export interface Items {
	items: Item[];
	whetblades: Whetblade[];
	/** Every affinity, ordered by what it adds (Str, Dex, Con, Int, Wis or Cha, none), then as in the brew. */
	affinities: Affinity[];
	/** The whetblades' line in the price list: one cost for all, or a dash. */
	whetbladeCost: string;
}

const ADDS = /you add your (Strength|Dexterity|Constitution|Intelligence|Wisdom or Charisma) modifier(?: \([^)]*\))? to the damage instead of its usual ability modifier\./;
const NO_MOD = /you don't add your ability modifier\./;
const TYPE = /The added damage is (\w+) damage\./;
const CRIT = /If you score a critical hit with this weapon, (.+?)\.(?:\s|$)/;

/** Straight apostrophes to curly ones, as Markdown text gets them: "Dragon's" -> "Dragon’s". */
export const curly = (s: string) => s.replace(/'/g, '’');

let cached: Promise<Items> | undefined;

/**
 * Loads the mundane items and whetblades, and checks them: duplicate names, and affinity texts
 * the affinity table can't read. Any problem stops the build with a message saying what to fix.
 */
export function getItems(): Promise<Items> {
	if (import.meta.env.DEV) return load();
	return (cached ??= load());
}

async function load(): Promise<Items> {
	const problems: string[] = [];

	const sectionIndex = (s: Section) => SECTIONS.indexOf(s);
	const items: Item[] = (await getCollection('dndItems'))
		.sort(
			(a, b) =>
				sectionIndex(a.data.section) - sectionIndex(b.data.section) ||
				a.data.order - b.data.order ||
				a.data.name.localeCompare(b.data.name),
		)
		.map((entry) => ({
			name: entry.data.name,
			title: curly(entry.data.name),
			anchor: slugify(entry.data.name),
			section: entry.data.section,
			kind: entry.data.kind,
			cost: entry.data.cost,
			costText: entry.data.shop ? `${entry.data.cost} or ${entry.data.shop.pda} PdA` : entry.data.cost,
			shop: entry.data.shop,
			summary: entry.data.summary,
			quick: entry.data.quick ?? [],
			entry,
		}));

	const bladeEntries = await getCollection('dndWhetblades');
	const whetblades: Whetblade[] = bladeEntries
		.sort((a, b) => Number(a.id) - Number(b.id))
		.map((entry) => {
			const blade: Whetblade = {
				name: entry.data.name,
				anchor: slugify(entry.data.name),
				kind: entry.data.kind,
				cost: entry.data.cost,
				affinities: [],
			};
			for (const a of entry.data.affinities) {
				const where = `src/content/dnd/whetblades.yaml (${entry.data.name}, ${a.name})`;
				const adds = ADDS.exec(a.text);
				const none = NO_MOD.test(a.text);
				const type = TYPE.exec(a.text)?.[1];
				const crit = CRIT.exec(a.text)?.[1];
				if (!adds && !none) {
					problems.push(
						`${where}: the text doesn't say which modifier it adds. The affinity table looks for "you add your <ability> modifier to the damage instead of its usual ability modifier." or "you don't add your ability modifier."`,
					);
					continue;
				}
				if (none && type) {
					problems.push(`${where}: it adds no modifier, so "The added damage is ${type} damage." has nothing to apply to.`);
				}
				const ability = ABILITIES.find((x) => x.name === adds?.[1])?.id ?? 'none';
				blade.affinities.push({
					name: a.name,
					anchor: `${slugify(a.name)}-affinity`,
					text: a.text,
					ability,
					damageType: type,
					crit,
					whetblade: blade,
				});
			}
			return blade;
		});

	problems.push(
		...findDuplicates(
			[
				...items.map((i) => ({ name: i.name, where: i.entry.filePath ?? i.entry.id })),
				...whetblades.map((w) => ({ name: w.name, where: `src/content/dnd/whetblades.yaml (${w.name})` })),
			],
			'item',
			'Each item needs its own name, or the price list would link two items to the same place.',
		),
		...findDuplicates(
			whetblades.flatMap((w) =>
				w.affinities.map((a) => ({ name: a.name, where: `src/content/dnd/whetblades.yaml (${w.name})` })),
			),
			'affinity',
			'Each affinity needs its own name, or the affinity table would link two of them to the same place.',
		),
	);

	failOnProblems('the mundane items', problems);

	const order = (id: AbilityId) => ABILITIES.findIndex((x) => x.id === id);
	const affinities = whetblades
		.flatMap((w) => w.affinities)
		.map((a, i) => ({ a, i }))
		.sort((x, y) => order(x.a.ability) - order(y.a.ability) || x.i - y.i)
		.map((x) => x.a);

	const costs = [...new Set(whetblades.map((w) => w.cost ?? '—'))];
	const whetbladeCost =
		costs.length === 1
			? costs[0]
			: (() => {
					const gp = whetblades.map((w) => costInGp(w.cost ?? '')).filter((n): n is number => n !== null);
					const fmt = (n: number) => `${n.toLocaleString('en-US')} gp`;
					return gp.length ? `${fmt(Math.min(...gp))}–${fmt(Math.max(...gp))}` : '—';
				})();

	return { items, whetblades, affinities, whetbladeCost };
}
