import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';
import { withBase } from '../url';
import { HORSE_UPGRADES, UPGRADE_FITS, type UpgradeGroup, type VehicleKind } from './vehicle-groups';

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
	return Promise.all(
		entries
			.filter((e) => e.data.group === group)
			.map(async (e) => {
				const bicycle = group === 'bicycles';
				// The bicycles have no rules of their own, so their list of upgrades goes in their place.
				const html = e.rendered?.html || (bicycle && e.data.features ? `<p><b>Upgrades/Notes:</b> ${e.data.features}</p>` : '');
				return { ...e.data, anchor: slugify(e.data.name), image: picture(e.data.picture), html: await linkUpgrades(html, bicycle) };
			}),
	);
}

/** These can't take a Heavy Chassis, so the filter leaves out the upgrades that need one (or a weapon mount, which needs it). */
const NO_HEAVY_CHASSIS = ['Bike', 'Jetski', 'Gyrocopter'];
const NEEDS_HEAVY_CHASSIS = /Requires (Heavy Chassis|Vehicle Heavy Weapon Mount)/;

/** The vehicle upgrades on /cyberpunk/vehicles/ (src/content/cyberpunk/vehicle-upgrades.yaml), all or one group, in the file's order. */
export async function getVehicleUpgrades(group?: UpgradeGroup) {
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
	return entries
		.filter((e) => !group || e.data.group === group)
		.map((e) => ({
			...e.data,
			anchor: slugify(e.data.name.replace('™', '')),
			goes: [...UPGRADE_FITS[e.data.fits].filter((v) => !(NO_HEAVY_CHASSIS.includes(v) && NEEDS_HEAVY_CHASSIS.test(e.data.text))), ...(HORSE_UPGRADES.includes(e.data.name) ? ['CyberHorse'] : [])].map(slugify).join(' '),
			html: e.rendered?.html ?? '',
		}));
}

/** Links the first mention of each upgrade in a vehicle's rules or its Upgrades/Notes to the upgrade's row. */
async function linkUpgrades(html: string, bicycle: boolean) {
	const upgrades = (await getVehicleUpgrades()).filter((u) => (u.group === 'bicycle-upgrades') === bicycle);
	const names = new Map(upgrades.map((u) => [u.name.replace(/^Bicycle /, ''), u.anchor]));
	// The vehicles call these by a shorter name.
	const short: [string, string][] = bicycle ? [] : [['Housing Upgrade', 'Housing Capacity'], ['Seating Upgrades', 'Seating Upgrade']];
	for (const [name, full] of short) names.set(name, names.get(full)!);
	const any = new RegExp(`\\b(${[...names.keys()].sort((a, b) => b.length - a.length).join('|')})\\b`, 'gi');
	const lower = new Map([...names].map(([name, anchor]) => [name.toLowerCase(), anchor]));
	const done = new Set<string>();
	let link = 0;
	return html
		.split(/(<[^>]+>)/)
		.map((part) => {
			if (part.startsWith('<')) {
				if (/^<a\b/.test(part)) link++;
				if (part === '</a>') link--;
				return part;
			}
			if (link) return part;
			return part.replace(any, (name) => {
				const anchor = lower.get(name.toLowerCase())!;
				if (done.has(anchor)) return name;
				done.add(anchor);
				return `<a href="${withBase(`cyberpunk/vehicles/#${anchor}`)}">${name}</a>`;
			});
		})
		.join('');
}
