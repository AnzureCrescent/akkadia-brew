import { getCollection, type CollectionEntry } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';
import { withBase } from '../url';
import { getDnd, type Property, type Weapon } from './data';

/** The option groups, in the order they appear on the Combat Options page. */
export const CATEGORIES = [
	'Melee Strikes',
	'Ranged Actions',
	'Special Actions',
	'Movement Actions',
	'Stealth Actions',
	'Melee Reactions',
] as const;
export type Category = (typeof CATEGORIES)[number];

/** What an option can cost, for the finder's "You're spending" buttons. */
export const SPENDS = ['Attack', 'Action', 'Bonus action', 'Movement', 'Reaction', 'Opportunity attack'] as const;
export type Spend = (typeof SPENDS)[number];

const isMelee = (w: Weapon) => w.group.type === 'Melee';
const tagsOf = (w: Weapon) => [...w.properties, ...w.table.grants, ...w.group.grants];
const has = (w: Weapon, key: string) => tagsOf(w).some((t) => t.key === key);
const deals = (w: Weapon, type: string) => (w.damage ?? '').toLowerCase().includes(type);

/**
 * Every requirement that can appear in an option's `uses` line, and which weapons meet it.
 * `null` means it depends on the moment (a free hand, a restrained target), not on the weapon.
 * A requirement that isn't listed here stops the build, so a typo can't hide an option.
 */
const REQUIREMENTS: Record<string, ((w: Weapon) => boolean) | null> = {
	'not finesse': (w) => isMelee(w) && !has(w, 'finesse'),
	finesse: (w) => isMelee(w) && has(w, 'finesse'),
	'finesse or parry': (w) => isMelee(w) && (has(w, 'finesse') || has(w, 'parry')),
	'reach or polearm': (w) => isMelee(w) && (has(w, 'reach') || w.group.id === 'polearms'),
	bludgeoning: (w) => isMelee(w) && deals(w, 'bludgeoning'),
	'piercing, not heavy or light': (w) => isMelee(w) && deals(w, 'piercing') && !has(w, 'heavy') && !has(w, 'light'),
	'heavy or sundering': (w) => isMelee(w) && (has(w, 'heavy') || has(w, 'sundering')),
	'ranged weapon': (w) => w.group.type === 'Ranged',
	'free hand': null,
	'restrained target': null,
};

export interface CombatOption {
	id: string;
	name: string;
	anchor: string;
	href: string;
	category: Category;
	order: number;
	/** The line under the name, as written: "Attack · Not Finesse · Superiority". */
	uses: string;
	cost: string;
	requires: string[];
	superiority: boolean;
	spends: Spend[];
	summary: string;
	/** Properties that let a weapon use this option even when it doesn't meet the requirement. */
	unlockedBy: Property[];
	/** False when no requirement depends on the weapon, so any weapon can use it. */
	weaponBased: boolean;
	entry: CollectionEntry<'dndCombatOptions'>;
}

/** Whether a weapon can use an option, and which of its properties make that possible or better. */
export interface Fit {
	option: CombatOption;
	via: Property[];
}

let cached: Promise<CombatOption[]> | undefined;

export function getCombatOptions(): Promise<CombatOption[]> {
	if (import.meta.env.DEV) return load();
	return (cached ??= load());
}

function spendsOf(cost: string): Spend[] {
	let c = cost.toLowerCase();
	const out = new Set<Spend>();
	if (c.includes('opportunity attack')) out.add('Opportunity attack');
	c = c.replaceAll('opportunity attack', '');
	if (c.includes('bonus action')) out.add('Bonus action');
	c = c.replaceAll('bonus action', '');
	if (/\battack\b/.test(c)) out.add('Attack');
	if (/\baction\b/.test(c)) out.add('Action');
	if (c.includes('movement')) out.add('Movement');
	if (c.includes('reaction')) out.add('Reaction');
	return SPENDS.filter((s) => out.has(s));
}

async function load(): Promise<CombatOption[]> {
	const dnd = await getDnd();
	const problems: string[] = [];
	const entries = await getCollection('dndCombatOptions');
	const options: CombatOption[] = entries.map((entry) => {
		const d = entry.data;
		const file = entry.filePath ?? `src/content/dnd/combat-options/${entry.id}.md`;
		const parts = d.uses
			.split('·')
			.map((s) => s.trim())
			.filter(Boolean);
		const superiority = parts.at(-1)?.toLowerCase() === 'superiority';
		const [cost = '', ...requires] = superiority ? parts.slice(0, -1) : parts;
		const spends = spendsOf(cost);
		if (!spends.length) {
			problems.push(`Can't tell what "${d.name}" costs from "${cost}" in ${file}. Start the uses line with Attack, Action, Bonus action, Movement or Reaction.`);
		}
		for (const r of requires) {
			if (!(r.toLowerCase() in REQUIREMENTS)) {
				problems.push(
					`"${r}" in ${file} isn't a requirement the site knows. Known ones: ${Object.keys(REQUIREMENTS).join(', ')}.\n    Check the spelling, or ask for it to be added in src/lib/dnd/combat.ts.`,
				);
			}
		}
		const unlockedBy = (d.unlocked_by ?? []).map((name) => {
			const p = dnd.propertyByKey.get(slugify(name));
			if (!p) problems.push(`"${name}" is listed under "unlocked_by" in ${file}, but there is no property with that name.`);
			return p;
		});
		const anchor = slugify(d.name);
		return {
			id: entry.id,
			name: d.name,
			anchor,
			href: withBase(`dnd/combat-options/#${anchor}`),
			category: d.category,
			order: d.order,
			uses: d.uses,
			cost,
			requires,
			superiority,
			spends,
			summary: d.summary,
			unlockedBy: unlockedBy.filter((p): p is Property => Boolean(p)),
			weaponBased: requires.some((r) => REQUIREMENTS[r.toLowerCase()]),
			entry,
		};
	});
	problems.push(
		...findDuplicates(
			options.map((o) => ({ name: o.name, where: o.entry.filePath ?? o.id })),
			'combat option',
			'Every option gets its own place on the Combat Options page.',
		),
	);
	failOnProblems('the combat options', problems);
	return options.sort(
		(a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category) || a.order - b.order || a.name.localeCompare(b.name),
	);
}

/**
 * The options whose requirements this weapon meets. Options any weapon can use are left out:
 * they'd be the same on every page. Switch weapons get nothing; their forms have their own pages.
 */
export function optionsFor(weapon: Weapon, options: CombatOption[]): Fit[] {
	if (weapon.group.type === 'Switch') return [];
	const fits: Fit[] = [];
	for (const option of options) {
		if (!option.weaponBased) continue;
		const meets = option.requires.every((r) => {
			const test = REQUIREMENTS[r.toLowerCase()];
			return !test || test(weapon);
		});
		const via = isMelee(weapon) ? option.unlockedBy.filter((p) => tagsOf(weapon).some((t) => t.key === slugify(p.name))) : [];
		if (meets || via.length) fits.push({ option, via });
	}
	return fits;
}
