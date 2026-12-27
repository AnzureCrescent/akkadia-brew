import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';
import { FASHION_ITEMS } from './fashion-items';

/** The fashion styles on /cyberpunk/fashion/ (src/content/cyberpunk/fashion.yaml), in the file's order. */
export async function getFashion() {
	const where = 'src/content/cyberpunk/fashion.yaml';
	const entries = (await getCollection('cpFashion')).sort((a, b) => Number(a.id) - Number(b.id));
	failOnProblems(where, [
		...findDuplicates(
			entries.map((e) => ({ name: e.data.name, where: `${where} (${e.data.name})` })),
			'style',
			'Each one gets its own row, found by its name.',
		),
		...entries.flatMap(({ data }) =>
			FASHION_ITEMS.filter((item) => data.pieces.filter((p) => p.item === item).length !== 1).map((item) => `${data.name}: it needs one ${item}.`),
		),
	]);
	return entries.map(({ data }) => {
		const pieces = [...data.pieces].sort((a, b) => FASHION_ITEMS.indexOf(a.item) - FASHION_ITEMS.indexOf(b.item));
		const costs = pieces.map((p) => p.cost);
		return { ...data, pieces, anchor: slugify(data.name), from: Math.min(...costs), to: Math.max(...costs) };
	});
}
