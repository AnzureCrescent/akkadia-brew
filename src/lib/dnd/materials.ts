import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';
import { signed, times } from './forge-fit';

/**
 * The named materials, from src/content/dnd/materials.yaml. Each type has its own page under
 * /dnd/crafting/materials/ (Metals, Woods, Catalysts…), where every material is a box
 * (src/components/dnd/MaterialList.astro).
 */

/** The material types that can have named materials. Keep in step with type: in src/content.config.ts. */
export const MATERIAL_TYPES = ['Metal', 'Wood', 'Cloth', 'Gems', 'Essences', 'Catalysts'] as const;

/** Each type's page. Cloth and gems have none yet (dashed cards on the Materials overview). */
export const TYPE_PAGES: Record<(typeof MATERIAL_TYPES)[number], string> = {
	Metal: 'dnd/crafting/materials/metals/',
	Wood: 'dnd/crafting/materials/woods/',
	Cloth: 'dnd/crafting/materials/cloth/',
	Gems: 'dnd/crafting/materials/gems/',
	Essences: 'dnd/crafting/materials/essences/',
	Catalysts: 'dnd/crafting/materials/catalysts/',
};

/** A material's box on its type's page, without the base path: "dnd/crafting/materials/metals/#adamantine". */
export const materialHref = (m: Material) => `${TYPE_PAGES[m.type]}#${m.anchor}`;

export interface Material {
	name: string;
	/** Its box's id on its type's page: "dark-steel". */
	anchor: string;
	type: (typeof MATERIAL_TYPES)[number];
	/** As HTML; each can be missing. */
	loreHtml?: string;
	weaponsHtml?: string;
	armorHtml?: string;
	/** Catalysts: the sin, its color, keywords and signs of corruption (HTML). */
	sin?: string;
	color?: string;
	keywords?: string[];
	corruptionHtml?: string;
	/** Catalysts used as extra catalysts in alchemy (Extra Catalysts on the Alchemy page). */
	alchemy?: { effect: string; dice: string[]; dc: number[] };
	/** Its Material Modifiers row: added to the crafting DC, and the cost and time multipliers. */
	dc?: number;
	cost?: number;
	time?: number;
}

/** "DC +7 · cost ×2 · time ×2" */
export function modifierLine(m: Material): string {
	return `DC ${signed(m.dc ?? 0)} · cost ${times(m.cost ?? 1)} · time ${times(m.time ?? 1)}`;
}

let cached: Promise<Material[]> | undefined;

/** Every named material, in the order of the file. */
export function getMaterials() {
	if (!cached || import.meta.env.DEV) cached = load();
	return cached;
}

async function load(): Promise<Material[]> {
	const entries = (await getCollection('dndMaterials')).sort((a, b) => Number(a.id) - Number(b.id));
	const where = 'src/content/dnd/materials.yaml';
	const problems = findDuplicates(
		entries.map((e) => ({ name: e.data.name, where: `${where} (${e.data.name})` })),
		'material',
		'Each material gets its own box on its type’s page, found by its name.',
	);
	for (const e of entries) {
		const { dc, cost, time } = e.data;
		const numbers = [dc, cost, time].filter((n) => n !== undefined).length;
		if (numbers !== 0 && numbers !== 3) {
			problems.push(`${e.data.name} (${where}) has only some of dc:, cost: and time:. Give it all three, or none.`);
		}
		if (e.data.alchemy && e.data.type !== 'Catalysts') {
			problems.push(`${e.data.name} (${where}) has alchemy:, but only catalysts are used in alchemy.`);
		}
		if (e.data.type === 'Catalysts' && (!e.data.sin || !e.data.color || !e.data.lore)) {
			problems.push(`${e.data.name} (${where}) is a catalyst, so it needs sin:, color: and lore: (how the sin feels).`);
		}
		if (!e.data.weapons && !e.data.armor && !e.data.lore && numbers === 0) {
			problems.push(
				`${e.data.name} (${where}) has no weapons:, armor: or crafting numbers. Its box would be empty; give it at least one of them.`,
			);
		}
	}
	failOnProblems(where, problems);
	return entries.map((e) => ({
		name: e.data.name,
		anchor: slugify(e.data.name),
		type: e.data.type,
		loreHtml: e.data.html.lore,
		weaponsHtml: e.data.html.weapons,
		armorHtml: e.data.html.armor,
		sin: e.data.sin,
		color: e.data.color,
		keywords: e.data.keywords,
		corruptionHtml: e.data.html.corruption,
		alchemy: e.data.alchemy,
		dc: e.data.dc,
		cost: e.data.cost,
		time: e.data.time,
	}));
}
