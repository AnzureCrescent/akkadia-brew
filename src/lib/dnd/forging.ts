import { getCollection, type CollectionEntry } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';
import { withBase } from '../url';
import type { ArmorPiece } from './armor';
import { firesAmmunition, getDnd, type Weapon } from './data';
import { inlineMarkdown } from './feats';
import { diceOf, dieStepsOf, gp, RANK_HOURS, signed, type ForgeState, type ModCondition, type ModGives, type Rank } from './forge-fit';
import { costInGp } from './parse';

/**
 * Weapon and armor crafting: the creation tables (src/content/dnd/forging.yaml) and the weapon and
 * armor modifications (weapon-modifications.yaml, armor-modifications.yaml). Used by the Weapons and
 * Armor page, the two modification pages, the Forge Planner and the crafting line on every weapon
 * and armor page.
 */

export const FORGE_PAGE = 'dnd/crafting/weapons-and-armor/';
/** The Forge Planner's own page, in the Smithing group (like the armor Set builder). */
export const PLANNER_PAGE = 'dnd/crafting/forge-planner/';
export const SCALING_PAGE = 'dnd/crafting/smithing/#damage-scaling';
export const MOD_PAGES = { weapon: 'dnd/crafting/weapon-modifications/', armor: 'dnd/crafting/armor-modifications/' };

export interface ForgeRow {
	kind: 'weapon' | 'armor';
	name: string;
	groups: string[];
	tier?: string;
	structure?: string;
	hours: number;
	dc: number;
}

export interface Mod {
	kind: 'weapon' | 'armor';
	name: string;
	anchor: string;
	href: string;
	rank: Rank;
	requiresHtml?: string;
	/** In gp; 0 when it has none. */
	cost: number;
	/** "25 gp", "120 gp (Fire Steel)", or undefined when it has no cost. */
	costLabel?: string;
	/** What its cost is paid in, when it isn't the item's own material: "Fire Steel". */
	paidIn?: string;
	dc: number;
	hours: number;
	fits?: ModCondition[];
	gives?: ModGives;
	/** How many sizes it moves the damage die (Damage Scaling): +1, −1, +2, or 0. Read from its text. */
	dieSteps: number;
	summaryHtml: string;
	html: string;
}

export interface Forging {
	weaponRows: ForgeRow[];
	armorRows: ForgeRow[];
	weaponMods: Mod[];
	armorMods: Mod[];
}

let cached: Promise<Forging> | undefined;

export function getForging() {
	if (!cached || import.meta.env.DEV) cached = load();
	return cached;
}

/** What a modification adds to the job, for the tables: ["DC +3", "25 gp", "+2 hours"]. */
export function modCostParts(m: Mod): string[] {
	return [`DC ${signed(m.dc)}`, m.costLabel, m.hours ? `+${m.hours} hours` : undefined].filter((x): x is string => Boolean(x));
}

/** Half an item's price in gp: what its materials cost. */
export function halfPrice(cost: string): number | null {
	const n = costInGp(cost);
	return n === null ? null : n / 2;
}

/** The Weapon Creation row for a weapon, or undefined when its group isn't in the table yet. */
export function weaponRow(weapon: Weapon, rows: ForgeRow[]): ForgeRow | undefined {
	return rows.find((r) => r.groups.includes(weapon.group.id) && (!r.tier || r.tier === weapon.tier));
}

/** The Armor Creation row for an armor component: the one for its structure. */
export function armorRow(piece: ArmorPiece, rows: ForgeRow[]): ForgeRow | undefined {
	return rows.find((r) => r.structure === piece.structure.name);
}

const DAMAGE = /\b(bludgeoning|piercing|slashing)\b/g;

/** A weapon's damage dice for Damage Scaling: "1d8", and its versatile die ("1d10") if it has one. */
export function weaponDice(weapon: Weapon): { dice?: string; versatile?: string } {
	const tags = [...weapon.properties, ...weapon.table.grants, ...weapon.group.grants];
	return { dice: diceOf(weapon.damage), versatile: diceOf(tags.find((t) => t.key === 'versatile')?.value) };
}

export function weaponState(weapon: Weapon): ForgeState {
	const props = [...weapon.properties, ...weapon.table.grants, ...weapon.group.grants].map((t) => t.key);
	if (firesAmmunition(weapon)) props.push('ammunition');
	return {
		kind: 'weapon',
		tier: weapon.tier,
		type: weapon.group.type,
		props: [...new Set(props)],
		damage: [...new Set((weapon.damage ?? '').toLowerCase().match(DAMAGE) ?? [])],
		firearm: weapon.group.id === 'firearms',
		masterwork: false,
		exotic: weapon.tier === 'Exotic',
	};
}

export function armorState(piece: ArmorPiece): ForgeState {
	return {
		kind: 'armor',
		props: piece.properties.map((t) => t.key),
		damage: [],
		firearm: false,
		masterwork: false,
		structure: piece.structure.name,
		exotic: piece.effects.exotic,
	};
}

// Property names a requirement can ask for that aren't weapon properties on the site.
// fragile-mod marks the Fragile modification (not the property), which Masterwork can't be combined with.
const EXTRA_KEYS = ['ammunition', 'keen', 'fragile-mod'];

async function load(): Promise<Forging> {
	const [rowEntries, weaponEntries, armorEntries, dnd] = await Promise.all([
		getCollection('dndForging'),
		getCollection('dndWeaponMods'),
		getCollection('dndArmorMods'),
		getDnd(),
	]);
	const problems: string[] = [];

	const rows: ForgeRow[] = rowEntries
		.sort((a, b) => Number(a.id) - Number(b.id))
		.map((e) => ({
			kind: e.data.kind,
			name: e.data.name,
			groups: e.data.groups ?? [],
			tier: e.data.tier,
			structure: e.data.structure,
			hours: e.data.hours,
			dc: e.data.dc,
		}));
	const groupIds = new Set(dnd.groups.map((g) => g.id));
	for (const r of rows) {
		for (const g of r.groups) {
			if (!groupIds.has(g)) {
				problems.push(
					`src/content/dnd/forging.yaml: the row "${r.name}" names the weapon group "${g}", but there's no src/content/dnd/weapons/${g}.yaml.`,
				);
			}
		}
		if (r.kind === 'weapon' && r.groups.length === 0) problems.push(`src/content/dnd/forging.yaml: the weapon row "${r.name}" has no groups:.`);
	}

	const propKeys = new Set([...dnd.propertyByKey.keys(), ...EXTRA_KEYS]);
	const toMods = (entries: CollectionEntry<'dndWeaponMods'>[], kind: 'weapon' | 'armor'): Mod[] => {
		const file = `src/content/dnd/${kind}-modifications.yaml`;
		problems.push(
			...findDuplicates(
				entries.map((e) => ({ name: e.data.name, where: `${file} (${e.data.name})` })),
				`${kind} modification`,
				'Each modification gets its own row, found by its name.',
			),
		);
		return entries
			.sort((a, b) => Number(a.id) - Number(b.id))
			.map((e) => {
				const d = e.data;
				if (kind === 'weapon') {
					for (const c of d.fits ?? []) {
						for (const p of [...(c.all ?? []), ...(c.any ?? []), ...(c.none ?? [])]) {
							if (!propKeys.has(p)) {
								problems.push(
									`${d.name} (${file}) asks for the property "${p}" in fits:, but no weapon property has that name. Check the spelling.`,
								);
							}
						}
					}
				}
				const anchor = slugify(d.name);
				const html = e.rendered?.html ?? '';
				const dieSteps = dieStepsOf(html);
				if (dieSteps === null) {
					problems.push(
						`${d.name} (${file}) mentions the damage die, but not as "its damage die increases by one size" or "is reduced by two sizes", so the Forge Planner can't tell how it changes the damage. Write it that way.`,
					);
				}
				return {
					kind,
					name: d.name,
					anchor,
					href: withBase(`${MOD_PAGES[kind]}#${anchor}`),
					rank: d.rank,
					requiresHtml: d.requires ? inlineMarkdown(d.requires) : undefined,
					cost: d.cost ?? 0,
					costLabel: d.cost_text ?? (d.cost !== undefined ? `${gp(d.cost)} gp` : undefined),
					paidIn: d.paid_in,
					dc: d.dc,
					hours: RANK_HOURS[d.rank],
					fits: d.fits,
					gives: d.gives,
					dieSteps: dieSteps ?? 0,
					summaryHtml: inlineMarkdown(d.summary),
					html,
				};
			});
	};
	const weaponMods = toMods(weaponEntries, 'weapon');
	const armorMods = toMods(armorEntries as unknown as CollectionEntry<'dndWeaponMods'>[], 'armor');

	failOnProblems('weapon and armor crafting', problems);
	return {
		weaponRows: rows.filter((r) => r.kind === 'weapon'),
		armorRows: rows.filter((r) => r.kind === 'armor'),
		weaponMods,
		armorMods,
	};
}
