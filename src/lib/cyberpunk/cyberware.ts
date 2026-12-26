import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';

/** The cyberware (src/content/cyberpunk/cyberware.yaml), in the groups of the server's catalog. */

/** The groups, in the order they show. A group with nothing in it doesn't show. */
export const CYBERWARE_TYPES = [
	{ key: 'fashionware', label: 'Fashionware (7 option slots available)' },
	{ key: 'neuralware', label: 'Neuralware' },
	{ key: 'cyberoptics', label: 'Cyberoptics' },
	{ key: 'cyberaudio', label: 'Cyberaudio' },
	{ key: 'internal', label: 'Internal cyberware' },
	{ key: 'external', label: 'External cyberware' },
	{ key: 'cyberarm', label: 'Cyberarms' },
	{ key: 'cyberfinger', label: 'Cyberfingers' },
	{ key: 'cyberleg', label: 'Cyberlegs' },
	{ key: 'borgware', label: 'Borgware' },
] as const;

/** The average of some d6s, rounded down, as the book gives it: 1d6 is 3, 2d6 is 7, 4d6 is 14. */
export const averageLoss = (dice: string) => Math.floor(Number(dice.split('d')[0]) * 3.5);

export async function getCyberware() {
	const where = 'src/content/cyberpunk/cyberware.yaml';
	const entries = (await getCollection('cpCyberware')).sort((a, b) => Number(a.id) - Number(b.id));
	failOnProblems(
		where,
		findDuplicates(
			entries.map((e) => ({ name: e.data.name, where: `${where} (${e.data.name})` })),
			'cyberware',
			'Each piece gets its own row, found by its name.',
		),
	);
	return entries.map((e) => ({
		...e.data,
		anchor: slugify(e.data.name),
		html: e.rendered?.html ?? '',
		average: e.data.hl === 0 ? 0 : averageLoss(e.data.hl),
	}));
}
