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
