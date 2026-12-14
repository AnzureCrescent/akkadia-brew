/**
 * Alchemy's numbers as plain constants and functions, with no Astro imports, so the Alchemy page (at
 * build time) and the Brew Planner's browser script share them. The modifiers and the extra
 * catalysts are data (src/lib/dnd/alchemy.ts reads them); the Tier rows are rules and live here.
 */

export interface AlchemyTier {
	tier: number;
	/** Time to make it, in hours. */
	hours: number;
	dc: number;
	/** How many catalysts a potion or other brew of this Tier takes. */
	potion: number;
	/** How many a magic ink takes; null when there are no inks of this Tier. */
	ink: number | null;
}

/** Potions and Inks by Tier: brews (potions, resins, concoctions, explosives, dusts) and magic inks share their times and DCs. */
export const ALCHEMY_TIERS: AlchemyTier[] = [
	{ tier: 0, hours: 2, dc: 5, potion: 3, ink: null },
	{ tier: 1, hours: 2, dc: 10, potion: 3, ink: 2 },
	{ tier: 2, hours: 4, dc: 15, potion: 3, ink: 2 },
	{ tier: 3, hours: 6, dc: 20, potion: 3, ink: 2 },
	{ tier: 4, hours: 8, dc: 25, potion: 3, ink: 2 },
];

/** A basic potion (only extra catalysts, no base potion) starts at this DC. */
export const BASIC_DC = 8;

/** A basic potion is made from this many different catalysts. */
export const BASIC_CATALYSTS = 3;

/** Catalysts start at Tier 1 (Tier 0 materials are never catalysts), so a Tier 0 potion's catalysts are Tier 1 or higher. */
export const lowestMaterialTier = (tier: number) => Math.max(1, tier);

/** A camp crafting action during a long rest covers this many hours at most. */
export const CAMP_HOURS = 2;

/**
 * Taking 10 (Standard Actions): 10 minutes or ten times the task's time, whichever is longer, and the
 * d20 counts as a 20. Hours in, hours out.
 */
export const takeTenHours = (hours: number) => Math.max(10 / 60, hours * 10);

/** Whole DT for a number of hours (8 hours each). */
export const toDt = (hours: number) => Math.ceil(hours / 8);
