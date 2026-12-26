import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';

/** The gear on /cyberpunk/gear/ (src/content/cyberpunk/gear.yaml), in groups. A group with nothing in it doesn't show. */
export const GEAR_GROUPS = [
	{ key: 'drones', label: 'For drones' },
	{ key: 'suits', label: 'Bodyweight suits' },
	{ key: 'weapons', label: 'For weapons' },
	{ key: 'repairs', label: 'Vehicles and repairs' },
	{ key: 'signals', label: 'Radar and jamming' },
] as const;

export async function getGear() {
	const where = 'src/content/cyberpunk/gear.yaml';
	const entries = (await getCollection('cpGear')).sort((a, b) => Number(a.id) - Number(b.id));
	failOnProblems(
		where,
		findDuplicates(
			entries.map((e) => ({ name: e.data.name, where: `${where} (${e.data.name})` })),
			'item',
			'Each one gets its own row, found by its name.',
		),
	);
	const rows = entries.map((e) => ({ ...e.data, anchor: slugify(e.data.name.replace(/\s*\([^)]*\)/g, '')), html: e.rendered?.html ?? '' }));
	return GEAR_GROUPS.map((g) => ({ label: g.label as string, rows: rows.filter((r) => r.group === g.key) })).filter((g) => g.rows.length);
}
