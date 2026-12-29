/**
 * The groups of the vehicles, as the anchors of their headings in src/content/docs/cyberpunk/vehicles/, which set their
 * order. Nothing here imports Astro, so content.config.ts can use it.
 */
export const VEHICLE_KINDS = [
	// air.mdx
	'aerodynes',
	'helicopters-and-gyrocopters',
	'aerozeps-and-jetpacks',
	// land.mdx
	'compact-groundcars',
	'high-performance-and-super-groundcars',
	'bikes',
	'bicycles',
	'hoverboards-and-cyberhorses',
	// sea.mdx
	'boats-and-jetskis',
] as const;
export type VehicleKind = (typeof VEHICLE_KINDS)[number];

/** The groups of the vehicle upgrades, as the anchors of their headings in vehicles.mdx. */
export const UPGRADE_GROUPS = [
	'armor-and-protection',
	'weapons',
	'speed-and-handling',
	'air-and-water',
	'security-and-electronics',
	'room-and-storage',
	'bicycle-upgrades',
] as const;
export type UpgradeGroup = (typeof UPGRADE_GROUPS)[number];

const LAND = ['Groundcar', 'Bike'];
const AIR = ['Aerodyne', 'Aerozep', 'Gyrocopter', 'Helicopter'];
const SEA = ['Jetski', 'Speedboat', 'Cabin Cruiser', 'Yacht'];
const ALL = [...LAND, ...AIR, ...SEA];
const but = (list: string[], ...out: string[]) => list.filter((v) => !out.includes(v));

/** The choices of the upgrades' "For any vehicle" filter. */
export const VEHICLE_CHOICES = [...ALL, 'CyberHorse', 'Bicycle'];

/** What an upgrade's fits: can say, with the choices it answers to. */
export const UPGRADE_FITS: Record<string, string[]> = {
	'All vehicles': ALL,
	'All vehicles except Bikes, Jetskis and Gyrocopters': but(ALL, 'Bike', 'Jetski', 'Gyrocopter'),
	'All land and sea vehicles': [...LAND, ...SEA],
	'All land and sea vehicles except Bikes and Jetskis': but([...LAND, ...SEA], 'Bike', 'Jetski'),
	'All land and air vehicles': [...LAND, ...AIR],
	'All land vehicles': LAND,
	'All air vehicles': AIR,
	'All sea vehicles except Submarines and Jetskis': but(SEA, 'Jetski'),
	'All Bikes': ['Bike'],
	'All Groundcars': ['Groundcar'],
	'Aerodynes, Aerozeps, Cabin Cruisers, Groundcars and Yachts': ['Aerodyne', 'Aerozep', 'Cabin Cruiser', 'Groundcar', 'Yacht'],
	'Gyrocopters and Jetskis': ['Gyrocopter', 'Jetski'],
	Bicycles: ['Bicycle'],
};

/** The CyberHorse's own rules only let it take these two. */
export const HORSE_UPGRADES = ['Armored Chassis', 'Enhanced Interface Plug Integration'];
