import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';
import type { GearGroup } from './gear-groups';

/** One group of the gear on /cyberpunk/gear/ (src/content/cyberpunk/gear.yaml), in the file's order. */
export async function getGear(group: GearGroup) {
	const where = 'src/content/cyberpunk/gear.yaml';
	const entries = (await getCollection('cpGear')).sort((a, b) => Number(a.id) - Number(b.id));
	failOnProblems(
		where,
		findDuplicates(
			entries.map((e) => ({ name: e.data.name, where: `${where} (${e.data.name})` })),
			'item',
			'Each one gets its own row, found by its name.',
		),
	);
	return entries
		.filter((e) => e.data.group === group)
		.map((e) => ({ ...e.data, anchor: slugify(e.data.name.replace(/\s*\([^)]*\)/g, '')), html: e.rendered?.html ?? '' }));
}
