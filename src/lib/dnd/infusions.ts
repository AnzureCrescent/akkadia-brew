import { getCollection, type CollectionEntry } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';
import { withBase } from '../url';
import { inlineMarkdown } from './feats';

/**
 * The artificer's expanded infusions, from src/content/dnd/infusions.yaml, for the table on the
 * Expanded Infusions page (src/components/dnd/InfusionFinder.astro).
 */

export const INFUSIONS_PAGE = 'dnd/classes/artificer/infusions/';

/** The Item filter's options, in this order. An infusion's kind: is one of them. */
export const INFUSION_KINDS = ['Armor', 'Weapons', 'Worn gear', 'Gadgets'] as const;

export interface Infusion {
	id: string;
	name: string;
	anchor: string;
	href: string;
	/** The artificer level it needs: 2, 6, 10 or 14. */
	level: number;
	/** Its Item line without "(requires attunement)": "A piton". */
	item: string;
	attunement: boolean;
	/** One of INFUSION_KINDS. */
	kind: string;
	/** Its one line for the table, as HTML. */
	effectHtml: string;
	/** Its rules, as HTML. */
	html: string;
	entry: CollectionEntry<'dndInfusions'>;
}

const ATTUNE = /\s*\(requires attunement\)$/i;

let cached: Promise<Infusion[]> | undefined;

/** Every infusion, by level and then by name. */
export function getInfusions() {
	if (!cached || import.meta.env.DEV) cached = load();
	return cached;
}

async function load(): Promise<Infusion[]> {
	const entries = await getCollection('dndInfusions');
	const where = 'src/content/dnd/infusions.yaml';
	const problems = findDuplicates(
		entries.map((e) => ({ name: e.data.name, where: `${where} (${e.data.name})` })),
		'infusion',
		'Each infusion gets its own row on the page, found by its name.',
	);
	const infusions: Infusion[] = entries.map((e) => {
		const anchor = slugify(e.data.name);
		return {
			id: e.id,
			name: e.data.name,
			anchor,
			href: withBase(`${INFUSIONS_PAGE}#${anchor}`),
			level: e.data.level,
			item: e.data.item.replace(ATTUNE, ''),
			attunement: ATTUNE.test(e.data.item),
			kind: e.data.kind,
			effectHtml: inlineMarkdown(e.data.effect),
			html: e.rendered?.html ?? '',
			entry: e,
		};
	});
	failOnProblems(where, problems);
	return infusions.sort((a, b) => a.level - b.level || a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
}
