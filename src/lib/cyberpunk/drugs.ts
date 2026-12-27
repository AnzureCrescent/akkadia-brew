import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';

/** The drugs on /cyberpunk/drugs/ (src/content/cyberpunk/drugs.yaml), in the file's order. */
export async function getDrugs() {
	const where = 'src/content/cyberpunk/drugs.yaml';
	const entries = (await getCollection('cpDrugs')).sort((a, b) => Number(a.id) - Number(b.id));
	failOnProblems(
		where,
		findDuplicates(
			entries.map((e) => ({ name: e.data.name, where: `${where} (${e.data.name})` })),
			'drug',
			'Each one gets its own row, found by its name.',
		),
	);
	return entries.map((e) => ({ ...e.data, anchor: slugify(e.data.name) }));
}
