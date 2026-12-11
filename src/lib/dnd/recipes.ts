import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';
import { withBase } from '../url';
import { inlineMarkdown } from './feats';

/** inlineMarkdown, plus [links](/dnd/…/), which get the base path (a recipe's materials link catalysts). */
function inlineWithLinks(text: string): string {
	return inlineMarkdown(text).replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label: string, href: string) => {
		const url = href.startsWith('/') ? withBase(href.slice(1)) : href;
		return `<a href="${url}">${label}</a>`;
	});
}

/** The cooking recipes, from src/content/dnd/recipes.yaml, for the Recipes page (RecipeFinder.astro). */

export const RECIPE_KINDS = ['Feast', 'Ration', 'Snack'] as const;

/** The "What can I cook?" chips: a recipe's needs: keys, with their labels. */
export const INGREDIENTS = [
	['fresh', 'Fresh ingredient'],
	['meat', 'Meat'],
	['fish', 'Fish'],
	['catalyst', 'Catalysts'],
	['essence', 'Essences'],
	['ration', 'Rations'],
] as const;

export interface Recipe {
	name: string;
	anchor: string;
	kind: (typeof RECIPE_KINDS)[number];
	tier: number;
	makes?: number;
	materialsHtml: string[];
	needs: string[];
	hours: number;
	dc: number;
	summaryHtml: string;
	html: string;
}

let cached: Promise<Recipe[]> | undefined;

/** Every recipe, in the order of the file (feasts, rations, snacks). */
export function getRecipes() {
	if (!cached || import.meta.env.DEV) cached = load();
	return cached;
}

async function load(): Promise<Recipe[]> {
	const entries = (await getCollection('dndRecipes')).sort((a, b) => Number(a.id) - Number(b.id));
	const where = 'src/content/dnd/recipes.yaml';
	const problems = findDuplicates(
		entries.map((e) => ({ name: e.data.name, where: `${where} (${e.data.name})` })),
		'recipe',
		'Each recipe gets its own row on the Recipes page, found by its name.',
	);
	failOnProblems(where, problems);
	return entries.map((e) => ({
		name: e.data.name,
		anchor: slugify(e.data.name),
		kind: e.data.kind,
		tier: e.data.tier,
		makes: e.data.makes,
		materialsHtml: e.data.materials.map(inlineWithLinks),
		needs: e.data.needs,
		hours: e.data.hours,
		dc: e.data.dc,
		summaryHtml: inlineMarkdown(e.data.summary),
		html: e.rendered?.html ?? '',
	}));
}
