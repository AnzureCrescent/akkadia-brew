import { parse } from 'yaml';
// Read as text rather than as a content collection, so an empty file (no recipes yet) builds quietly.
import recipesYaml from '../../content/dnd/alchemy-recipes.yaml?raw';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';
import { withBase } from '../url';
import { ALCHEMY_TIERS, mundaneRow } from './alchemy-calc';
import { getDnd } from './data';
import { getItems } from './items';
import { getMagicItems, priceText } from './magic-items';
import { getMaterials, materialHref } from './materials';

/**
 * Everything alchemy makes, for /dnd/crafting/alchemy-recipes/: the magic brews in consumables.yaml
 * (potions, resins, concoctions, dusts), the mundane Alchemical Concoctions (src/content/dnd/items/),
 * and the bombs (the Bomb in weapons/thrown.yaml and the variants in bombs/). Magic brews get their recipe
 * from src/content/dnd/alchemy-recipes.yaml when one is written; mundane brews (gold prices: the
 * concoctions and the bombs) have none (Mundane Brews on the Alchemy page). Poisons and drugs come from
 * poison making, and alchemical devices are gear, so neither is here.
 */

export const ALCHEMY_RECIPES_PAGE = 'dnd/crafting/alchemy-recipes/';

/** Alchemy's kinds of brew, in the order of What Alchemy Makes on the Alchemy page. */
export const BREW_KINDS = ['Potion', 'Resin', 'Concoction', 'Explosive', 'Dust'] as const;
export type BrewKind = (typeof BREW_KINDS)[number];

export interface RecipeCatalyst {
	name: string;
	color?: string;
	/** Its box on the Catalysts page, with the base path. */
	href: string;
}

export interface Brew {
	/** As shown, with curly apostrophes: "Dragon’s Dab". */
	name: string;
	/** Its row's id on the page. */
	anchor: string;
	kind: BrewKind;
	/** Its page or its box, with the base path. */
	href: string;
	summary: string;
	/** "8 PdA" or "200 gp". */
	price: string;
	/** Its own Tier: magic brews only. */
	tier?: number;
	/** For a magic brew, its Tier's; for a mundane brew, the Mundane Brews row for it brewed alone. */
	hours?: number;
	dc?: number;
	/** A magic brew's recipe, once written. */
	recipe?: {
		catalysts: RecipeCatalyst[];
		/** How many more catalysts the Tier calls for, of the brewer's choice. */
		free: number;
	};
	/** A mundane brew (Mundane Brews on the Alchemy page): no recipe, catalysts of any kind worth half its price. */
	mundane?: {
		/** Half its price, as it reads: "12 gp 5 sp". */
		half: string;
	};
}

/** Gold pieces as the site writes them: 500 → "500 gp", 12.5 → "12 gp 5 sp", 1000 → "1,000 gp". */
function gpText(gp: number): string {
	const whole = Math.floor(gp);
	const sp = Math.round((gp - whole) * 10);
	if (!sp) return `${whole.toLocaleString('en-US')} gp`;
	return whole ? `${whole.toLocaleString('en-US')} gp ${sp} sp` : `${sp} sp`;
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

interface RecipeEntry {
	brew: string;
	catalysts: string[];
}

/** The recipes file's entries, with a problem for each one that isn't shaped as its header says. */
function readRecipes(where: string): { recipes: RecipeEntry[]; problems: string[] } {
	const problems: string[] = [];
	let data: unknown;
	try {
		data = parse(recipesYaml) ?? [];
	} catch (e) {
		return { recipes: [], problems: [`${where} isn't valid YAML: ${(e as Error).message}`] };
	}
	if (!Array.isArray(data)) return { recipes: [], problems: [`${where} must be a list of recipes (each starting with "- brew:").`] };
	const recipes: RecipeEntry[] = [];
	data.forEach((raw, n) => {
		const at = `${where} (recipe ${n + 1})`;
		const e = (raw ?? {}) as Record<string, unknown>;
		if ('tier' in e) problems.push(`${at}: recipes have no tier any more. A magic brew is brewed at its own Tier, and mundane brews have no recipe.`);
		const extra = Object.keys(e).filter((k) => !['brew', 'tier', 'catalysts'].includes(k));
		if (extra.length) problems.push(`${at}: unknown ${extra.length === 1 ? 'field' : 'fields'} ${extra.join(', ')}. A recipe has brew and catalysts.`);
		const brew = typeof e.brew === 'string' ? e.brew.trim() : '';
		if (!brew) problems.push(`${at}: it needs brew: the brew's name.`);
		const cats = e.catalysts;
		const okCats = Array.isArray(cats) && cats.length >= 1 && cats.length <= 3 && cats.every((c) => typeof c === 'string' && c.trim());
		if (!okCats) problems.push(`${at}: catalysts must list 1 to 3 catalyst names, like [Avidity, Choler].`);
		if (brew && okCats) recipes.push({ brew, catalysts: (cats as string[]).map((c) => c.trim()) });
	});
	return { recipes, problems };
}

let cached: Promise<Brew[]> | undefined;

/** Every brew, sorted by kind (as in BREW_KINDS), then Tier (mundane brews, which have none, last), then name. */
export function getBrews() {
	if (!cached || import.meta.env.DEV) cached = load();
	return cached;
}

async function load(): Promise<Brew[]> {
	const [magic, mundane, dnd, materials] = await Promise.all([
		getMagicItems(),
		getItems(),
		getDnd(),
		getMaterials(),
	]);
	const brews: Brew[] = [];

	for (const i of magic.items) {
		if (i.kind !== 'consumables' || !(BREW_KINDS as readonly string[]).includes(i.category)) continue;
		brews.push({
			name: i.name,
			anchor: slugify(i.name),
			kind: i.category as BrewKind,
			href: i.href,
			summary: i.summary,
			price: priceText(i),
			tier: i.tier,
		});
	}
	for (const i of mundane.items) {
		if (i.section !== 'Alchemical Concoctions') continue;
		brews.push({
			name: i.title,
			anchor: i.anchor,
			kind: 'Concoction',
			href: withBase(`dnd/mundane-items/#${i.anchor}`),
			summary: i.summary,
			price: i.cost ?? '—',
			mundane: { half: '' },
		});
	}
	const bomb = dnd.weaponByName.get('bomb');
	if (bomb) {
		brews.push({
			name: 'Bomb',
			anchor: 'bomb',
			kind: 'Explosive',
			href: bomb.href,
			summary: `${bomb.damage ?? '1d10 fire'} damage, bursting in a 15-foot sphere; Dexterity save.`,
			price: bomb.cost,
			mundane: { half: '' },
		});
	}
	for (const b of dnd.bombs) {
		const name = `${b.data.name} Bomb`;
		brews.push({
			name,
			anchor: slugify(name),
			kind: 'Explosive',
			href: withBase(`dnd/weapons/bombs/#${slugify(b.data.name)}-bomb`),
			summary: bombSummary(b.data.damage, b.data.save),
			price: b.data.cost,
			mundane: { half: '' },
		});
	}

	const where = 'src/content/dnd/alchemy-recipes.yaml';
	const { recipes, problems: shape } = readRecipes(where);
	const problems = shape;
	problems.push(...findDuplicates(
		brews.map((b) => ({ name: b.name, where: b.href })),
		'brew',
		'Each brew is one row on the Recipes page, and a recipe finds its brew by name.',
	));
	// Mundane brews: half the price in catalysts of any kind, and the Mundane Brews row for one brewed alone.
	for (const b of brews) {
		if (!b.mundane) continue;
		const gp = /^(\d[\d,]*)\s*gp$/.exec(b.price.trim());
		if (!gp) {
			problems.push(`${b.name}: its price "${b.price}" isn't in gold pieces, so the catalysts it takes (worth half of it) can't be worked out.`);
			continue;
		}
		const price = Number(gp[1].replace(/,/g, ''));
		const row = mundaneRow(price);
		if (!row) {
			problems.push(`${b.name}: at ${b.price} it's worth more than a single brew can be (2,000 gp, the last row of Mundane Brews).`);
			continue;
		}
		b.mundane.half = gpText(price / 2);
		b.hours = row.hours;
		b.dc = row.dc;
	}
	const byName = new Map(brews.map((b) => [slugify(b.name), b]));
	const catalysts = new Map(materials.filter((m) => m.type === 'Catalysts').map((m) => [slugify(m.name), m]));
	const seen = new Set<string>();

	for (const r of recipes) {
		const { brew: name, catalysts: named } = r;
		const at = `${where} (${name})`;
		const brew = byName.get(slugify(name));
		if (!brew) {
			problems.push(`${at}: there's no brew called "${name}". Write its name as the Recipes page does.`);
			continue;
		}
		if (brew.mundane) {
			problems.push(`${at}: ${brew.name} is a mundane brew, and mundane brews have no recipe: they take catalysts of any kind worth half their price (Mundane Brews on the Alchemy page). Remove this entry.`);
			continue;
		}
		if (seen.has(brew.name)) {
			problems.push(`${at}: ${brew.name} has more than one recipe. Keep one.`);
			continue;
		}
		seen.add(brew.name);
		if (brew.tier === undefined) {
			problems.push(`${at}: ${brew.name} has no Tier on its own page, so there's no Tier to brew it at. Give the item a Tier first.`);
			continue;
		}
		const list: RecipeCatalyst[] = [];
		for (const c of named) {
			const m = catalysts.get(slugify(c));
			if (!m) {
				problems.push(`${at}: "${c}" isn't a catalyst. Use one of ${[...catalysts.values()].map((x) => x.name).join(', ')}.`);
				continue;
			}
			if (list.some((x) => x.name === m.name)) {
				problems.push(`${at}: it names ${m.name} twice, but a recipe's catalysts are each a different kind.`);
				continue;
			}
			list.push({ name: m.name, color: m.color, href: withBase(materialHref(m)) });
		}
		const t = brew.tier;
		const row = ALCHEMY_TIERS.find((x) => x.tier === t);
		if (!row) continue;
		if (list.length > row.potion) {
			problems.push(`${at}: it names ${list.length} catalysts, but a Tier ${t} brew takes ${row.potion}.`);
		}
		brew.recipe = { catalysts: list, free: Math.max(0, row.potion - list.length) };
	}
	failOnProblems(where, problems);

	for (const b of brews) {
		if (b.mundane) continue;
		const row = b.tier === undefined ? undefined : ALCHEMY_TIERS.find((x) => x.tier === b.tier);
		b.hours = row?.hours;
		b.dc = row?.dc;
	}
	const kindIndex = (k: BrewKind) => BREW_KINDS.indexOf(k);
	// The plain bomb leads the explosives, before its variants.
	const lead = (b: Brew) => (b.anchor === 'bomb' ? 0 : 1);
	return brews.sort(
		(a, b) =>
			kindIndex(a.kind) - kindIndex(b.kind) ||
			(a.tier ?? 99) - (b.tier ?? 99) ||
			lead(a) - lead(b) ||
			a.name.localeCompare(b.name),
	);
}
