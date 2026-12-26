import type { ImageMetadata } from 'astro';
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

/** What each Drone Core sets on a drone's sheet (the table is on /cyberpunk/drones/building/). */
const CORES = {
	'Toy Drone': { range: 25, counter: 'DV9' },
	'Agent Drone': { range: 25, counter: 'DV9' },
	'NET Drone I': { range: 50, counter: 'DV13' },
	'NET Drone II': { range: 50, counter: 'DV17' },
	'NET Drone III': { range: 50, counter: 'DV21' },
	'Autonomous Drone': { range: 50, counter: 'Impossible' },
} as const;

const pictures = import.meta.glob<{ default: ImageMetadata }>('../../assets/drones/*.webp', { eager: true });

/** The ready-made drones (src/content/cyberpunk/drones.yaml), in the file's order. */
export async function getDrones() {
	const where = 'src/content/cyberpunk/drones.yaml';
	const entries = (await getCollection('cpDrones')).sort((a, b) => Number(a.id) - Number(b.id));
	const picture = (file?: string) => (file ? pictures[`../../assets/drones/${file}`]?.default : undefined);
	failOnProblems(where, [
		...findDuplicates(
			entries.map((e) => ({ name: e.data.name, where: `${where} (${e.data.name})` })),
			'drone',
			'Each one gets its own row, found by its name.',
		),
		...entries.filter((e) => e.data.picture && !picture(e.data.picture)).map((e) => `${e.data.name}: there is no picture ${e.data.picture} in src/assets/drones/.`),
		...entries.filter((e) => e.data.picture && !e.data.alt).map((e) => `${e.data.name}: its picture has no alt: text.`),
	]);
	return entries.map(({ data, rendered }) => ({
		...data,
		...CORES[data.core],
		// None yet for some drones: they show without it.
		image: picture(data.picture),
		// A figure taller than it's wide: the row shows it from the chest up. A whole standing one gets more height on the sheet.
		bust: (picture(data.picture)?.height ?? 0) > 1.3 * (picture(data.picture)?.width ?? 1),
		tall: (picture(data.picture)?.height ?? 0) > 2 * (picture(data.picture)?.width ?? 1),
		cores: [...new Set(data.versions.map((v) => v.core ?? data.core))].join(' or '),
		from: Math.min(...data.versions.map((v) => v.cost)),
		// Each version with the drone's own numbers and weapons under its own.
		versions: data.versions.map((v) => ({
			...v,
			core: v.core ?? data.core,
			range: CORES[v.core ?? data.core].range,
			move: v.move ?? data.move,
			movement: v.movement ?? data.movement,
			size: v.size ?? data.size,
			battery: v.battery ?? data.battery,
			sdp: v.sdp ?? data.sdp,
			sp: v.sp ?? data.sp,
			combat: v.combat ?? data.combat,
			stats: v.stats ?? data.stats,
			skills: v.skills ?? data.skills,
			counter: v.counter ?? CORES[v.core ?? data.core].counter,
			// The ones you choose from go in a table of their own, under the ones it always has.
			weapons: (v.choose
				? [
						['Weapons Installed', data.weapons] as const,
						[v.choose === 2 ? 'Choose Two Weapons' : 'Choose One Weapon', v.weapons] as const,
					]
				: [['Weapons Installed', [...data.weapons, ...v.weapons]] as const]
			).filter(([, list]) => list.length > 0),
		})),
		anchor: slugify(data.name),
		html: rendered?.html ?? '',
	}));
}
