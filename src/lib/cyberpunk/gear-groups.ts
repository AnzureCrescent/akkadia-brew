/**
 * The groups of the gear, as the anchors of their headings in src/content/docs/cyberpunk/gear.mdx, which sets their order.
 * Nothing here imports Astro, so content.config.ts can use it.
 */
export const GEAR_GROUPS = [
	'phones-and-radios',
	'agents',
	'computers-and-chips',
	'spying-and-disguises',
	'gambling-and-cons',
	'detectors-radar-and-jamming',
	'security-and-break-ins',
	'weapons-and-fighting',
	'explosives',
	'medgear',
	'tools-and-repairs',
	'for-drones',
	'mobility',
	'skate-board-and-scooter-upgrades',
	'survival',
	'lifestyle',
	'entertainment',
] as const;
export type GearGroup = (typeof GEAR_GROUPS)[number];

/** The groups of what goes in a home, as the anchors of their headings in src/content/docs/cyberpunk/lifestyle/houseware.mdx, which sets their order. */
export const HOME_GROUPS = ['houseware', 'homeware', 'furniture-sets-cargo-containers', 'furniture-sets-studios-and-conapts', 'home-accessories'] as const;
export type HomeGroup = (typeof HOME_GROUPS)[number];

/** The groups of the Workbenches page, as the anchors of their headings in src/content/docs/cyberpunk/lifestyle/workbenches.mdx, which sets their order. */
export const BENCH_GROUPS = ['workbenches', 'theatres', 'options', 'machines'] as const;
export type BenchGroup = (typeof BENCH_GROUPS)[number];
