import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';
import { GOES_CHOICES, GOES_ON, type AmmoGroup, type AttachmentGroup } from './plain-weapons';

/** The weapons, weapon attachments and ammunition on /cyberpunk/weapons/ (src/content/cyberpunk/weapons.yaml, attachments.yaml, ammunition.yaml). */

/** The weapon groups. Each is a heading on its page (melee.mdx, handguns.mdx, shoulder-arms.mdx, archery.mdx, heavy-weapons.mdx or machine-guns.mdx); an empty one says "None for now". */
export const WEAPON_TYPES = ['gloves-melee', 'thrown-melee', 'light-melee', 'medium-melee', 'heavy-melee', 'very-heavy-melee', 'plasmatic-revolvers', 'long-barreled-pistols', 'medium-pistols', 'heavy-pistols', 'very-heavy-pistols', 'smgs', 'heavy-smgs', 'shotguns', 'assault-rifles', 'sniper-rifles', 'bows', 'crossbows', 'grenade-launchers', 'rocket-launchers', 'heavy-machine-guns', 'light-machine-guns', 'railguns'] as const;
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

const pictures = import.meta.glob<{ default: ImageMetadata }>('../../assets/weapons/*.webp', { eager: true });

/** One group of weapons, each with what its stat block says when its data leaves it out. */
export async function getWeapons(type: WeaponType) {
	const weapons = await list('cpWeapons', 'weapons.yaml', 'weapon');
	const picture = (file?: string) => (file ? pictures[`../../assets/weapons/${file}`]?.default : undefined);
	failOnProblems('src/content/cyberpunk/weapons.yaml', [
		...weapons.filter((w) => w.picture && !picture(w.picture)).map((w) => `${w.name}: there is no picture ${w.picture} in src/assets/weapons/.`),
		...weapons.filter((w) => w.picture && !w.alt).map((w) => `${w.name}: its picture has no alt: text.`),
		...weapons.filter((w) => !w.range && !w.type.endsWith('melee')).map((w) => `${w.name}: a ranged weapon needs its range:.`),
	]);
	return weapons
		.filter((w) => w.type === type)
		.map((w) => {
			const melee = w.type.endsWith('melee');
			return { ...w, melee, image: picture(w.picture), range: w.range ?? 'Melee', slots: w.slots ?? (melee ? 3 : 0) };
		});
}

/** What the "For any weapon" filter offers, and the value each one has in data-goes. */
export const GOES = GOES_CHOICES.map((name) => ({ name, value: slugify(name) }));

/** One group of weapon attachments, each with the filter values of what it goes on. */
export async function getAttachments(group: AttachmentGroup) {
	const attachments = await list('cpAttachments', 'attachments.yaml', 'weapon attachment');
	failOnProblems(
		'src/content/cyberpunk/attachments.yaml',
		attachments.flatMap((a) => a.goes.filter((g) => !GOES_ON[g]).map((g) => `${a.name}: goes: ${g} isn't one of ${Object.keys(GOES_ON).join(', ')}.`)),
	);
	return attachments.filter((a) => a.group === group).map((a) => ({ ...a, goes: [...new Set(a.goes.flatMap((g) => GOES_ON[g]))].map(slugify).join(' ') }));
}

/** One group of ammunition, each with its price (or its two prices) and the filter values of the types it comes in. */
export async function getAmmunition(group: AmmoGroup) {
	const ammunition = await list('cpAmmunition', 'ammunition.yaml', 'ammunition');
	const many = <T>(v: T | T[]) => (Array.isArray(v) ? v : [v]);
	return ammunition
		.filter((a) => a.group === group)
		.map(({ cost, rarity, buys, ...a }) => ({
			...a,
			fits: a.fits ?? a.types.join(', '),
			types: a.types.map(slugify).join(' '),
			prices: many(cost).map((c, i) => ({ cost: c, rarity: many(rarity)[i], buys: buys === undefined ? undefined : many(buys)[i] })),
		}));
}
