import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';

/** The vehicle upgrades on /cyberpunk/vehicles/ (src/content/cyberpunk/vehicle-upgrades.yaml), in the file's order. */
export async function getVehicleUpgrades() {
	const where = 'src/content/cyberpunk/vehicle-upgrades.yaml';
	const entries = (await getCollection('cpVehicleUpgrades')).sort((a, b) => Number(a.id) - Number(b.id));
	failOnProblems(
		where,
		findDuplicates(
			entries.map((e) => ({ name: e.data.name, where: `${where} (${e.data.name})` })),
			'vehicle upgrade',
			'Each one gets its own row, found by its name.',
		),
	);
	return entries.map((e) => ({ ...e.data, anchor: slugify(e.data.name), html: e.rendered?.html ?? '' }));
}
