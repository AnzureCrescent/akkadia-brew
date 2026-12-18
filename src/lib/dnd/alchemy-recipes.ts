import { parse } from 'yaml';
// Read as text rather than as a content collection, so the file's checks and messages stay in one place.
import recipesYaml from '../../content/dnd/alchemy-recipes.yaml?raw';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';
import { withBase } from '../url';
import { ALCHEMY_TIERS } from './alchemy-calc';
import { getDnd } from './data';
import { itemHref } from './gear-sections';
import { getItems } from './items';
import { getMagicItems, priceText } from './magic-items';
import { getMaterials, materialHref } from './materials';

/**
 * Everything alchemy makes, with its formula, for /dnd/crafting/alchemy-recipes/ and the Brew Planner:
 * the Magic Shop's potions, resins, concoctions and dusts (consumables.yaml), the adventuring gear that has a
 * formula (alchemical concoctions, inks, antitoxin, basic poison), and the bombs (the Bomb in
 * weapons/thrown.yaml and the variants in bombs/). The formulas are in src/content/dnd/alchemy-recipes.yaml.
 */

export const ALCHEMY_RECIPES_PAGE = 'dnd/crafting/alchemy-recipes/';

/** The kinds of brew, in the order of What Alchemy Makes on the Alchemy page. */
export const BREW_KINDS = ['Potion', 'Resin', 'Concoction', 'Dust', 'Ink', 'Poison', 'Drug', 'Explosive'] as const;
export type BrewKind = (typeof BREW_KINDS)[number];
/** The Magic Shop types that are brewed (poisons and drugs with a poisoner's kit); its other consumables (ammunition…) aren't. */
const MAGIC_KINDS: readonly string[] = ['Potion', 'Resin', 'Concoction', 'Dust', 'Poison', 'Drug'];
/** Adventuring Gear sections whose every item is a brew and needs a formula. */
const BREW_SECTIONS: readonly string[] = ['Alchemical Concoctions', 'Resins', 'Poisons', 'Inks'];

/** How a poison reaches its victim (Types of Poison on the Poisoncraft page), read from its type line: "Poison (injury)". */
export const POISON_TYPES = ['Contact', 'Ingested', 'Inhaled', 'Injury'] as const;
export type PoisonType = (typeof POISON_TYPES)[number];
const poisonType = (type: string) => POISON_TYPES.find((t) => type.toLowerCase() === `poison (${t.toLowerCase()})`);

export interface FormulaCatalyst {
	name: string;
	color: string;
	/** Its box on the Catalysts page, with the base path. */
	href: string;
}

export interface Brew {
	/** As on its own page, with curly apostrophes: "Dragon’s Dab". */
	name: string;
	/** Its row's id on the Recipes page, and ?brew= in the Brew Planner. */
	anchor: string;
	kind: BrewKind;
	/** Poisons only: how it reaches its victim. */
	poison?: PoisonType;
	/** Its page or its box, with the base path. */
	href: string;
	summary: string;
	/** "8 PdA" or "200 gp". */
	price: string;
	/** Bought with PdA at the Magic Shop (and so takes a loadout slot by its Tier). */
	magic: boolean;
	/** The Tier it's brewed at: its own Tier for a Magic Shop item, the formula's for the rest. */
	tier: number;
	/** The Tier it's sold at in the Magic Shop, which sets its loadout slots (0 for an item brewed at Tier 1). */
	itemTier?: number;
	hours: number;
	dc: number;
	/** How many one brew makes. */
	makes: number;
	/** One entry per catalyst, in the catalysts' order (Choler first, Dread last). */
	formula: FormulaCatalyst[];
}

const SAVES: Record<string, string> = {
	Dex: 'Dexterity save',
	Con: 'Constitution save',
	Wis: 'Wisdom save',
	Str: 'Strength save',
	Random: 'a random save',
};

/** A bomb's line, from its table numbers: "d4 acid damage, Dexterity save". A dash in the save column
 *  (the bramble and smoke bombs) leaves the save out, since those bombs work another way. */
function bombSummary(damage: string, save: string): string {
	const hurt = damage === '—' ? 'No damage' : `${damage} damage`;
	return save === '—' ? `${hurt}.` : `${hurt}, ${SAVES[save] ?? `${save} save`}.`;
}

interface FormulaEntry {
	brew: string;
	catalysts: string[];
	tier?: number;
	kind?: string;
	makes?: number;
}

const FIELDS = ['brew', 'catalysts', 'tier', 'kind', 'makes'];

/** The formulas file's entries, with a problem for each one that isn't shaped as its header says. */
function readFormulas(where: string): { entries: FormulaEntry[]; problems: string[] } {
	const problems: string[] = [];
	let data: unknown;
	try {
		data = parse(recipesYaml) ?? [];
	} catch (e) {
		return { entries: [], problems: [`${where} isn't valid YAML: ${(e as Error).message}`] };
	}
	if (!Array.isArray(data)) return { entries: [], problems: [`${where} must be a list of formulas (each starting with "- brew:").`] };
	const entries: FormulaEntry[] = [];
	data.forEach((raw, n) => {
		const at = `${where} (formula ${n + 1})`;
		const e = (raw ?? {}) as Record<string, unknown>;
		const extra = Object.keys(e).filter((k) => !FIELDS.includes(k));
		if (extra.length) problems.push(`${at}: unknown ${extra.length === 1 ? 'field' : 'fields'} ${extra.join(', ')}. A formula has ${FIELDS.join(', ')}.`);
		const brew = typeof e.brew === 'string' ? e.brew.trim() : '';
		if (!brew) problems.push(`${at}: it needs brew: the brew's name.`);
		const cats = e.catalysts;
		const okCats = Array.isArray(cats) && cats.length > 0 && cats.every((c) => typeof c === 'string' && c.trim());
		if (!okCats) problems.push(`${at}: catalysts must list catalyst names, like [Avidity, Avidity, Choler].`);
		if (e.tier !== undefined && !(Number.isInteger(e.tier) && (e.tier as number) >= 1 && (e.tier as number) <= 4)) {
			problems.push(`${at}: tier must be a whole number from 1 to 4.`);
		}
		if (e.kind !== undefined && !(BREW_KINDS as readonly string[]).includes(String(e.kind))) {
			problems.push(`${at}: kind must be one of ${BREW_KINDS.join(', ')}.`);
		}
		if (e.makes !== undefined && !(Number.isInteger(e.makes) && (e.makes as number) >= 2)) {
			problems.push(`${at}: makes must be a whole number of 2 or more (leave it out for one).`);
		}
		if (brew && okCats) {
			entries.push({
				brew,
				catalysts: (cats as string[]).map((c) => c.trim()),
				tier: e.tier as number | undefined,
				kind: e.kind as string | undefined,
				makes: e.makes as number | undefined,
			});
		}
	});
	return { entries, problems };
}

interface Candidate {
	name: string;
	anchor: string;
	href: string;
	summary: string;
	price: string;
	/** Its type line, such as "Poison (injury)". Bombs have none. */
	type?: string;
	/** Magic Shop items: their own type and Tier. */
	shop?: { kind: BrewKind; tier: number };
	/** Adventuring gear the Magic Shop also sells: the Tier they're sold at. */
	soldTier?: number;
	/** Bombs are Explosives; their Tier comes from the formula. */
	bomb?: boolean;
	/** Adventuring gear in a section where every item is a brew. */
	mustHave?: boolean;
}

let cached: Promise<Brew[]> | undefined;

/** Every brew with its formula, sorted by name. */
export function getBrews() {
	if (!cached || import.meta.env.DEV) cached = load();
	return cached;
}

async function load(): Promise<Brew[]> {
	const [magic, mundane, dnd, materials] = await Promise.all([getMagicItems(), getItems(), getDnd(), getMaterials()]);
	const candidates: Candidate[] = [];

	for (const i of magic.items) {
		// Gear the shop also sells comes from the adventuring gear, below.
		if (i.gear || i.kind !== 'consumables' || !MAGIC_KINDS.includes(i.category) || i.tier === undefined) continue;
		candidates.push({
			name: i.name,
			anchor: slugify(i.name),
			href: i.href,
			summary: i.summary,
			price: priceText(i),
			type: i.type,
			shop: { kind: i.category as BrewKind, tier: i.tier },
		});
	}
	for (const i of mundane.items) {
		candidates.push({
			name: i.title,
			anchor: i.anchor,
			href: withBase(itemHref(i)),
			summary: i.summary,
			price: i.costText ?? '—',
			type: i.kind,
			soldTier: i.shop?.tier,
			mustHave: BREW_SECTIONS.includes(i.section),
		});
	}
	const bomb = dnd.weaponByName.get('bomb');
	if (bomb) {
		candidates.push({
			name: 'Bomb',
			anchor: 'bomb',
			href: bomb.href,
			summary: `${bomb.damage ?? '1d10 fire'} damage, bursting in a 15-foot sphere; Dexterity save.`,
			price: bomb.cost,
			bomb: true,
		});
	}
	for (const b of dnd.bombs) {
		const name = `${b.data.name} Bomb`;
		candidates.push({
			name,
			anchor: slugify(name),
			href: withBase(`dnd/weapons/bombs/#${slugify(b.data.name)}-bomb`),
			summary: bombSummary(b.data.damage, b.data.save),
			price: b.data.cost,
			bomb: true,
		});
	}

	const where = 'src/content/dnd/alchemy-recipes.yaml';
	const { entries, problems } = readFormulas(where);
	const byName = new Map(candidates.map((c) => [slugify(c.name), c]));
	const catalysts = materials.filter((m) => m.type === 'Catalysts');
	const catBySlug = new Map(catalysts.map((m) => [slugify(m.name), m]));
	const catOrder = (name: string) => catalysts.findIndex((m) => m.name === name);
	const brews: Brew[] = [];
	const used = new Set<string>();

	for (const e of entries) {
		const at = `${where} (${e.brew})`;
		const c = byName.get(slugify(e.brew));
		if (!c) {
			problems.push(`${at}: there's no brew called "${e.brew}". Write its name as its own page does.`);
			continue;
		}
		if (used.has(c.name)) {
			problems.push(`${at}: ${c.name} has more than one formula. Keep one.`);
			continue;
		}
		used.add(c.name);
		let kind: BrewKind;
		let tier: number;
		if (c.shop) {
			if (e.tier !== undefined) problems.push(`${at}: ${c.name} is a Tier ${c.shop.tier} Magic Shop item, so it's brewed at that Tier. Leave tier out.`);
			if (e.kind !== undefined) problems.push(`${at}: ${c.name} is a ${c.shop.kind} in the Magic Shop. Leave kind out.`);
			kind = c.shop.kind;
			// A Tier 0 item is brewed at Tier 1: catalysts start at Tier 1 (Tier 0 Materials on the Crafting overview).
			tier = Math.max(1, c.shop.tier);
		} else {
			if (e.tier === undefined) {
				problems.push(`${at}: ${c.name} has no Tier of its own, so its formula needs tier: the Tier it's brewed at.`);
				continue;
			}
			tier = e.tier;
			if (c.bomb) {
				if (e.kind !== undefined) problems.push(`${at}: ${c.name} is a bomb, so it's an Explosive. Leave kind out.`);
				kind = 'Explosive';
			} else {
				if (e.kind === undefined) {
					problems.push(`${at}: ${c.name} is a Mundane Item, so its formula needs kind (${BREW_KINDS.filter((k) => k !== 'Explosive').join(', ')}).`);
					continue;
				}
				kind = e.kind as BrewKind;
			}
		}
		const formula: FormulaCatalyst[] = [];
		for (const name of e.catalysts) {
			const m = catBySlug.get(slugify(name));
			if (!m) {
				problems.push(`${at}: "${name}" isn't a catalyst. Use one of ${catalysts.map((x) => x.name).join(', ')}.`);
				continue;
			}
			formula.push({ name: m.name, color: m.color ?? '', href: withBase(materialHref(m)) });
		}
		formula.sort((a, b) => catOrder(a.name) - catOrder(b.name));
		const row = ALCHEMY_TIERS.find((t) => t.tier === tier)!;
		if (formula.length < row.min || formula.length > row.max) {
			problems.push(`${at}: it takes ${formula.length} catalysts, but a Tier ${tier} formula takes ${row.min} to ${row.max} (the guide in the file's header).`);
		}
		const poison = kind === 'Poison' ? poisonType(c.type ?? '') : undefined;
		if (kind === 'Poison' && !poison) {
			problems.push(`${at}: ${c.name} is a poison, so its type line (type or kind in its own file) must say how it reaches its victim: ${POISON_TYPES.map((t) => `"Poison (${t.toLowerCase()})"`).join(', ')}.`);
		}
		brews.push({
			name: c.name,
			anchor: c.anchor,
			kind,
			poison,
			href: c.href,
			summary: c.summary,
			price: c.price,
			magic: Boolean(c.shop),
			tier,
			itemTier: c.shop?.tier ?? c.soldTier,
			hours: row.hours,
			dc: row.dc,
			makes: e.makes ?? 1,
			formula,
		});
	}

	for (const c of candidates) {
		if ((c.shop || c.bomb || c.mustHave) && !used.has(c.name)) {
			problems.push(`${where}: ${c.name} has no formula. Every brew alchemy makes needs one.`);
		}
	}
	problems.push(
		...findDuplicates(
			brews.map((b) => ({ name: b.name, where: b.href })),
			'brew',
			'Each brew is one row on the Recipes page, and a formula finds its brew by name.',
		),
	);
	// Two brews of the same kind and Tier can't share a formula (different kinds, or Tiers, can).
	const same = new Map<string, string[]>();
	for (const b of brews) {
		const key = `${b.kind}|${b.tier}|${b.formula.map((f) => f.name).join(',')}`;
		same.set(key, [...(same.get(key) ?? []), b.name]);
	}
	for (const names of same.values()) {
		if (names.length > 1) problems.push(`${where}: ${names.join(' and ')} are the same kind and Tier and share a formula. Change one.`);
	}
	failOnProblems(where, problems);

	return brews.sort((a, b) => a.name.localeCompare(b.name));
}
