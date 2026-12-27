import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';
import type { VehicleKind } from './vehicle-groups';

const pictures = import.meta.glob<{ default: ImageMetadata }>('../../assets/vehicles/*.webp', { eager: true });

/** One group of the vehicles (src/content/cyberpunk/vehicles.yaml), in the file's order. */
export async function getVehicles(group: VehicleKind) {
	const where = 'src/content/cyberpunk/vehicles.yaml';
	const entries = (await getCollection('cpVehicles')).sort((a, b) => Number(a.id) - Number(b.id));
	const picture = (file?: string) => (file ? pictures[`../../assets/vehicles/${file}`]?.default : undefined);
	failOnProblems(where, [
		...findDuplicates(
			entries.map((e) => ({ name: e.data.name, where: `${where} (${e.data.name})` })),
			'vehicle',
			'Each one gets its own row, found by its name.',
		),
		...entries.filter(({ data }) => data.picture && !picture(data.picture)).map(({ data }) => `${data.name}: there is no picture ${data.picture} in src/assets/vehicles/.`),
		...entries.filter(({ data }) => data.picture && !data.alt).map(({ data }) => `${data.name}: its picture has no alt: text.`),
	]);
	return entries
		.filter((e) => e.data.group === group)
		.map((e) => ({ ...e.data, anchor: slugify(e.data.name), image: picture(e.data.picture), html: e.rendered?.html ?? '' }));
}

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
