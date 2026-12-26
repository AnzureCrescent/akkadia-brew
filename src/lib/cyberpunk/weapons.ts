import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';

/** The weapons and weapon attachments on /cyberpunk/weapons/ (src/content/cyberpunk/weapons.yaml and attachments.yaml). */

/** The weapon groups, in the order they show. A group with nothing in it doesn't show. */
export const WEAPON_TYPES = [
	{ key: 'light-melee', label: 'Light melee weapons' },
	{ key: 'medium-melee', label: 'Medium melee weapons' },
	{ key: 'heavy-melee', label: 'Heavy melee weapons' },
	{ key: 'very-heavy-melee', label: 'Very heavy melee weapons' },
	{ key: 'ranged', label: 'Ranged weapons' },
] as const;

/** Both lists, each in its file's order. A name is used once across the two, since they share a page. */
export async function getWeaponsPage() {
	const inOrder = <T extends { id: string }>(list: T[]) => list.sort((a, b) => Number(a.id) - Number(b.id));
	const weapons = inOrder(await getCollection('cpWeapons'));
	const attachments = inOrder(await getCollection('cpAttachments'));
	const dir = 'src/content/cyberpunk';
	failOnProblems(
		`${dir}/weapons.yaml and attachments.yaml`,
		findDuplicates(
			[
				...weapons.map((e) => ({ name: e.data.name, where: `${dir}/weapons.yaml (${e.data.name})` })),
				...attachments.map((e) => ({ name: e.data.name, where: `${dir}/attachments.yaml (${e.data.name})` })),
			],
			'weapon or attachment',
			'Each one gets its own row, found by its name.',
		),
	);
	return {
		weapons: weapons.map((e) => ({ ...e.data, anchor: slugify(e.data.name), html: e.rendered?.html ?? '' })),
		attachments: attachments.map((e) => ({ ...e.data, anchor: slugify(e.data.name), html: e.rendered?.html ?? '' })),
	};
}
