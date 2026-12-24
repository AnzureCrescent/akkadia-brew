import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';

/** FFRPG 3e's Advantages and Disadvantages, from src/content/ffrpg/advantages.yaml. */

export const TRAIT_KINDS = [
	{ key: 'advantage', label: 'Advantages' },
	{ key: 'disadvantage', label: 'Disadvantages' },
] as const;

export interface Trait {
	name: string;
	anchor: string;
	kind: 'advantage' | 'disadvantage';
	points: string;
	summary: string;
	html: string;
	/** Everything in it as plain lower-case text, for the search. */
	search: string;
}

const plain = (s: string) =>
	s
		.replace(/<[^>]+>/g, ' ')
		.replace(/&[a-z#0-9]+;/gi, ' ')
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/[’‘]/g, "'")
		.replace(/\s+/g, ' ')
		.toLowerCase();

export async function getTraits(): Promise<Trait[]> {
	const where = 'src/content/ffrpg/advantages.yaml';
	const entries = (await getCollection('ffAdvantages')).sort((a, b) => Number(a.id) - Number(b.id));
	failOnProblems(
		where,
		findDuplicates(
			entries.map((e) => ({ name: e.data.name, where: `${where} (${e.data.name})` })),
			'Advantage or Disadvantage',
			'Each one gets its own place on the page, found by its name.',
		),
	);
	return entries.map((e) => {
		const html = e.rendered?.html ?? '';
		return {
			name: e.data.name,
			anchor: slugify(e.data.name),
			kind: e.data.kind,
			points: e.data.points,
			summary: e.data.summary,
			html,
			search: plain([e.data.name, e.data.summary, html].join(' ')),
		};
	});
}
