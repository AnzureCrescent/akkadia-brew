/**
 * The groups of the Cyberdecks, their Hardware and the Programs, as the anchors of their headings in
 * src/content/docs/cyberpunk/netrunning/cyberdecks.mdx, which sets their order, and the two groups of Defenses of
 * src/content/docs/cyberpunk/netrunning/net-architectures.mdx. Nothing here imports Astro, so content.config.ts
 * can use it.
 */
export const NET_GEAR_GROUPS = [
	'cyberdecks',
	'hardware',
	'booster-programs',
	'defender-programs',
	'attacker-programs',
	'black-ice-programs',
	'emplaced-defenses',
	'environmental-defenses',
] as const;
export type NetGearGroup = (typeof NET_GEAR_GROUPS)[number];
