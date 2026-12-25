import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';

/** The cyberpets (src/content/cyberpunk/cyberpets.yaml) and what their sheets work out from it. */

/** A month of each lifestyle, from the catalog's Lifestyle & Housing. */
const MONTH = { 'Generic Prepak': 300, 'Good Prepak': 600, 'Fresh Food': 1500 } as const;
const BEDS: Record<string, number> = { Mook: 0, Lieutenant: 1, 'Mini-Boss': 2, Boss: 3 };

export const LINES = [
	{ key: 'biotechnica', label: 'The Biotechnica line' },
	{ key: 'akkadia', label: 'New cyberpets' },
] as const;

/** A number, or one for each version: "30 / 40". */
export const shown = (n: number | [number, number]) => (typeof n === 'number' ? String(n) : n.join(' / '));

/** SP against melee and charged tech attacks: half, rounded up. */
export const meleeSP = (sp: number) => Math.ceil(sp / 2);

/** Splits "A (x, y), B" at the commas outside brackets. */
export function splitList(s: string): string[] {
	const out: string[] = [];
	let depth = 0;
	let item = '';
	for (const c of s) {
		if (c === '(') depth++;
		if (c === ')') depth--;
		if (c === ',' && depth === 0) {
			out.push(item.trim());
			item = '';
		} else item += c;
	}
	return [...out, item.trim()].filter(Boolean);
}

export async function getCyberpets() {
	const where = 'src/content/cyberpunk/cyberpets.yaml';
	const entries = (await getCollection('cpCyberpets')).sort((a, b) => Number(a.id) - Number(b.id));
	const problems = findDuplicates(
		entries.map((e) => ({ name: e.data.name, where: `${where} (${e.data.name})` })),
		'cyberpet',
		'Each cyberpet gets its own row, found by its name.',
	);
	for (const { data: d } of entries) {
		const pairs = [d.hp, d.wounded, d.death, ...Object.values(d.stats)].some((n) => typeof n !== 'number');
		if (pairs !== !!d.variants) problems.push(`${d.name}: numbers written as [first, second] need variants:, and variants: needs at least one of them.`);
		for (const a of d.abilities ?? [])
			if (a.only && !d.variants?.includes(a.only)) problems.push(`${d.name}: ${a.name} says only: "${a.only}", which isn't one of its variants.`);
	}
	failOnProblems(where, problems);

	return entries.map((e) => {
		const d = e.data;
		return {
			...d,
			anchor: slugify(d.name),
			html: e.rendered?.html ?? '',
			month: MONTH[d.lifestyle] * (d.lifestyles ?? 1),
			beds: BEDS[d.level.replace('Hardened ', '')],
		};
	});
}
export type Cyberpet = Awaited<ReturnType<typeof getCyberpets>>[number];
