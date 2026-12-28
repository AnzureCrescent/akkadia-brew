import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';
import type { BenchGroup, GearGroup, HomeGroup } from './gear-groups';
import type { TechUpgradeGroup } from './tech-upgrade-groups';

/** One of the lists, in its file's order. */
async function list<K extends 'cpGear' | 'cpTechUpgrades' | 'cpHouseware' | 'cpWorkbenches'>(kind: K, file: string, what: string) {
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

/** One group of what goes in a home, on /cyberpunk/lifestyle/houseware/ (src/content/cyberpunk/houseware.yaml). */
export const getHouseware = async (group: HomeGroup) => (await list('cpHouseware', 'houseware.yaml', 'item')).filter((g) => g.group === group);

/** One group of /cyberpunk/lifestyle/workbenches/ (src/content/cyberpunk/workbenches.yaml). */
export const getBenches = async (group: BenchGroup) => (await list('cpWorkbenches', 'workbenches.yaml', 'item')).filter((g) => g.group === group);

/** The Invented Tech Upgrades (src/content/cyberpunk/tech-upgrades.yaml), each with the anchor of the Tech who sells it. */
async function techUpgrades() {
	const upgrades = await list('cpTechUpgrades', 'tech-upgrades.yaml', 'upgrade');
	const people = (await getCollection('cityPeople')).map((p) => p.data.name);
	failOnProblems(
		'src/content/cyberpunk/tech-upgrades.yaml',
		upgrades.filter((u) => u.by && u.by !== '???' && !people.includes(u.by)).map((u) => `${u.name} is by "${u.by}", who isn't in night-city/people.yaml.`),
	);
	return upgrades.map((u) => ({ ...u, maker: u.by && u.by !== '???' ? slugify(u.by) : undefined }));
}
/** One group of them, on /cyberpunk/tech-upgrades/. */
export const getTechUpgrades = async (group: TechUpgradeGroup) => (await techUpgrades()).filter((u) => u.group === group);
/** The ones one Tech invented, for their page. */
export const getUpgradesBy = async (name: string) => (await techUpgrades()).filter((u) => u.by === name);
