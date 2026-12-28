/**
 * The groups of the Invented Tech Upgrades, as the anchors of their headings in src/content/docs/cyberpunk/tech-upgrades.mdx,
 * which sets their order. Nothing here imports Astro, so content.config.ts can use it.
 */
export const TECH_UPGRADE_GROUPS = ['weapons', 'attachments', 'ammunition', 'armor', 'cyberware', 'cyberdecks', 'gear', 'vehicles'] as const;
export type TechUpgradeGroup = (typeof TECH_UPGRADE_GROUPS)[number];

/** The DVs to install one, and how long each takes (CP:R page 149). */
export const INSTALL_TIMES: Record<number, string> = { 13: '6 hours', 17: '1 day', 21: '1 week', 24: '2 weeks', 29: '1 month' };
