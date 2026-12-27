import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';
import type { ArmorGroup } from './armor-groups';
import { getWeapons } from './weapons';

const pictures = import.meta.glob<{ default: ImageMetadata }>('../../assets/armor/*.webp', { eager: true });

/** One group of the armor on /cyberpunk/armor/ (src/content/cyberpunk/armor.yaml), in the file's order. */
export async function getCyberArmor(group: ArmorGroup) {
	const where = 'src/content/cyberpunk/armor.yaml';
	const entries = (await getCollection('cpArmor')).sort((a, b) => Number(a.id) - Number(b.id));
	const picture = (file?: string) => (file ? pictures[`../../assets/armor/${file}`]?.default : undefined);
	failOnProblems(where, [
		...findDuplicates(
			entries.map((e) => ({ name: e.data.name, where: `${where} (${e.data.name})` })),
			'armor',
			'Each one gets its own row, found by its name.',
		),
		...entries.filter(({ data }) => data.picture && !picture(data.picture)).map(({ data }) => `${data.name}: there is no picture ${data.picture} in src/assets/armor/.`),
		...entries.filter(({ data }) => data.picture && !data.alt).map(({ data }) => `${data.name}: its picture has no alt: text.`),
	]);
	const all = entries
		.map((e) => ({ ...e.data, anchor: slugify(e.data.name.replace(/[®™]/g, '')), image: picture(e.data.picture), html: e.rendered?.html ?? '' }));
	const armor = all.filter((a) => a.group === group);
	// The Mimic Clothing Kit is armor and an upgrade, so it shows in both groups, each with its own link.
	const kit = all.find((a) => a.name === 'Mimic Clothing Kit');
	if (group === 'armor-upgrades' && kit)
		return [...armor, { ...kit, anchor: `${kit.anchor}-upgrade`, sp: undefined, where: undefined, fits: 'A Fashion Jacket or Top' }].sort((a, b) => a.name.localeCompare(b.name));
	if (group !== 'fashion') return armor;
	// The Battleglove is one entry (weapons.yaml) on two pages, so a change to it shows on both.
	const glove = (await getWeapons('gloves-melee')).find((w) => w.name === 'Battleglove');
	if (!glove) return armor;
	const { name, anchor, cost, rarity, maker, features, lore, html, image, alt, credit } = glove;
	const row = { name, anchor, cost: [cost].flat()[0], rarity: [rarity].flat()[0], maker, features, lore, html, image, alt, credit, group };
	const at = armor.findIndex((a) => a.name === 'MechaMan Smart Glove') + 1;
	return [...armor.slice(0, at), row as (typeof armor)[number], ...armor.slice(at)];
}
