import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';

/** The weapons, weapon attachments and ammunition on /cyberpunk/weapons/ (src/content/cyberpunk/weapons.yaml, attachments.yaml, ammunition.yaml). */

/** The weapon groups. Each is a table on its page (melee.mdx or ranged.mdx); an empty one says "None for now". */
export const WEAPON_TYPES = ['light-melee', 'medium-melee', 'heavy-melee', 'very-heavy-melee', 'handguns', 'shoulder-arms', 'archery', 'heavy-weapons', 'heavy-machine-guns', 'light-machine-guns', 'railguns'] as const;
export type WeaponType = (typeof WEAPON_TYPES)[number];

type Kind = 'cpWeapons' | 'cpAttachments' | 'cpAmmunition';

/** One of the lists, in its file's order. */
async function list<K extends Kind>(kind: K, file: string, what: string) {
	const where = `src/content/cyberpunk/${file}`;
	const entries = (await getCollection(kind)).sort((a, b) => Number(a.id) - Number(b.id));
	failOnProblems(
		where,
		findDuplicates(
			entries.map((e) => ({ name: e.data.name, where: `${where} (${e.data.name})` })),
			what,
			'Each one gets its own row, found by its name.',
		),
	);
	return entries.map((e) => ({ ...e.data, anchor: slugify(e.data.name), html: e.rendered?.html ?? '' }));
}

export const getWeapons = async (type: WeaponType) => (await list('cpWeapons', 'weapons.yaml', 'weapon')).filter((w) => w.type === type);
export const getAttachments = () => list('cpAttachments', 'attachments.yaml', 'weapon attachment');
export const getAmmunition = () => list('cpAmmunition', 'ammunition.yaml', 'ammunition');
