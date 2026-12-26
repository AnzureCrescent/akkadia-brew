import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';

/** The drone upgrades (src/content/cyberpunk/drone-upgrades.yaml), grouped by what they do. */

/** The groups, in the order they show. Form and permanent upgrades can only be chosen when the drone is created. */
const GROUPS = {
	protection: 'Armor and protection',
	combat: 'Combat',
	movement: 'Movement',
	tools: 'Tools and extras',
	stealth: 'Stealth',
	control: 'Control and programming',
	skills: 'Skills (Autonomous Drones only)',
	form: 'Forms',
	permanent: 'Permanent',
} as const;

const plain = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘]/g, "'").replace(/[*_]/g, '').replace(/\]\([^)]*\)/g, ']').toLowerCase();

export async function getDroneUpgradeGroups() {
	const where = 'src/content/cyberpunk/drone-upgrades.yaml';
	const entries = (await getCollection('cpDroneUpgrades')).sort((a, b) => Number(a.id) - Number(b.id));
	failOnProblems(
		where,
		findDuplicates(
			entries.map((e) => ({ name: e.data.name, where: `${where} (${e.data.name})` })),
			'drone upgrade',
			'Each one gets its own row, found by its name.',
		),
	);
	const rows = entries.map(({ data, rendered }) => {
		const creation = data.group === 'form' || data.group === 'permanent';
		return {
			...data,
			creation,
			anchor: slugify(data.name),
			html: rendered?.html ?? '',
			search: plain(`${data.name} ${data.summary} ${data.text}`),
			kinds: [`cost-${data.cost}`, creation && 'creation', !data.slot && 'free'].filter(Boolean).join(' '),
		};
	});
	return (Object.keys(GROUPS) as (keyof typeof GROUPS)[]).map((key) => ({ key, label: GROUPS[key], rows: rows.filter((r) => r.group === key) }));
}
