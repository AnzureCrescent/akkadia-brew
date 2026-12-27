/**
 * The groups of the armor, as the anchors of their headings in src/content/docs/cyberpunk/armor.mdx, which sets their
 * order, and where it goes. Nothing here imports Astro, so content.config.ts can use it.
 */
export const ARMOR_GROUPS = [
	'plain-armor',
	'armored-clothes',
	'bodyweight-suits-and-netsuits',
	'riding-armor',
	'combat-and-rescue-armor',
	'metalgear-and-power-armor',
	'shields',
	'armor-upgrades',
	'fashion',
] as const;
export type ArmorGroup = (typeof ARMOR_GROUPS)[number];

/** Head or body is sold one by one, Head and body is one suit. */
export const ARMOR_PLACES = ['Head', 'Body', 'Head or body', 'Head and body', 'Arm'] as const;
