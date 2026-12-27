import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';
import type { GearGroup } from './gear-groups';
import type { TechUpgradeGroup } from './tech-upgrade-groups';

/** One of the two lists, in its file's order. */
async function list<K extends 'cpGear' | 'cpTechUpgrades'>(kind: K, file: string, what: string) {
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
	return entries.map((e) => ({ ...e.data, anchor: slugify(e.data.name.replace(/\s*\([^)]*\)/g, '')), html: e.rendered?.html ?? '' }));
}

/** One group of the gear on /cyberpunk/gear/ (src/content/cyberpunk/gear.yaml). */
export const getGear = async (group: GearGroup) => (await list('cpGear', 'gear.yaml', 'item')).filter((g) => g.group === group);

/** One group of the Invented Tech Upgrades on /cyberpunk/tech-upgrades/ (src/content/cyberpunk/tech-upgrades.yaml). */
export const getTechUpgrades = async (group: TechUpgradeGroup) => (await list('cpTechUpgrades', 'tech-upgrades.yaml', 'upgrade')).filter((u) => u.group === group);
