import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';
import { getMaterials, materialHref, type Material } from './materials';

/**
 * Alchemy's data for the Alchemy page and the Brew Planner: the alchemical modifiers
 * (src/content/dnd/alchemy-modifiers.yaml) and the extra catalysts (the catalysts in
 * src/content/dnd/materials.yaml that have an alchemy: block). The Tier rows are in alchemy-calc.ts.
 */

/** The pages, without the base path. */
export const ALCHEMY_PAGE = 'dnd/crafting/alchemy/';
export const BREW_PLANNER_PAGE = 'dnd/crafting/brew-planner/';

export interface AlchemyModifier {
	name: string;
	anchor: string;
	dc: number;
	/** How many more catalysts of any kind it needs, of at least the potion's Tier. */
	catalysts?: number;
	/** A named catalyst it needs, with its lowest Tier and its box on the Catalysts page. */
	needs?: { catalyst: string; tier: number; href: string; color?: string };
	html: string;
}

export interface ExtraCatalyst {
	name: string;
	color?: string;
	/** Its box on the Catalysts page, without the base path. */
	href: string;
	effect: string;
	dice: string[];
	dc: number[];
}

let cached: Promise<{ modifiers: AlchemyModifier[]; catalysts: ExtraCatalyst[] }> | undefined;

/** The modifiers in file order, and the extra catalysts in the order of materials.yaml. */
export function getAlchemy() {
	if (!cached || import.meta.env.DEV) cached = load();
	return cached;
}

async function load() {
	const [entries, materials] = await Promise.all([getCollection('dndAlchemyModifiers'), getMaterials()]);
	entries.sort((a, b) => Number(a.id) - Number(b.id));
	const where = 'src/content/dnd/alchemy-modifiers.yaml';
	const problems = findDuplicates(
		entries.map((e) => ({ name: e.data.name, where: `${where} (${e.data.name})` })),
		'alchemical modifier',
		'Each modifier gets its own row on the Alchemy page and its own box in the Brew Planner.',
	);
	const catalystsByName = new Map(materials.filter((m) => m.type === 'Catalysts').map((m) => [m.name, m]));
	const modifiers: AlchemyModifier[] = entries.map((e) => {
		const n = e.data.needs;
		let needs: AlchemyModifier['needs'];
		if (n) {
			const m = catalystsByName.get(n.catalyst);
			if (!m) problems.push(`${e.data.name} (${where}) needs "${n.catalyst}", which isn't a catalyst in src/content/dnd/materials.yaml.`);
			else needs = { catalyst: m.name, tier: n.tier, href: materialHref(m), color: m.color };
		}
		return {
			name: e.data.name,
			anchor: slugify(e.data.name),
			dc: e.data.dc,
			catalysts: e.data.catalysts,
			needs,
			html: e.rendered?.html ?? '',
		};
	});
	failOnProblems(where, problems);
	const catalysts: ExtraCatalyst[] = materials
		.filter((m): m is Material & { alchemy: NonNullable<Material['alchemy']> } => !!m.alchemy)
		.map((m) => ({ name: m.name, color: m.color, href: materialHref(m), ...m.alchemy }));
	return { modifiers, catalysts };
}
