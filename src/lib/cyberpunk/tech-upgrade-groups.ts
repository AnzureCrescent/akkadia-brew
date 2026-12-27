/**
 * The groups of the Invented Tech Upgrades, as the anchors of their headings in src/content/docs/cyberpunk/tech-upgrades.mdx,
 * which sets their order. Nothing here imports Astro, so content.config.ts can use it.
 */
export const TECH_UPGRADE_GROUPS = ['weapons'] as const;
export type TechUpgradeGroup = (typeof TECH_UPGRADE_GROUPS)[number];
