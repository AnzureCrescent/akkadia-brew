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
	/** How many catalysts a potion or other magic brew of this Tier takes. */
	potion: number;
	/** How many a magic ink takes; null when there are no inks of this Tier. */
	ink: number | null;
}

/** Potions and Inks by Tier: magic brews (potions, resins, concoctions, dusts) and magic inks share their times and DCs. */
export const ALCHEMY_TIERS: AlchemyTier[] = [
	{ tier: 0, hours: 2, dc: 5, potion: 3, ink: null },
	{ tier: 1, hours: 2, dc: 10, potion: 3, ink: 2 },
	{ tier: 2, hours: 4, dc: 15, potion: 3, ink: 2 },
	{ tier: 3, hours: 6, dc: 20, potion: 3, ink: 2 },
	{ tier: 4, hours: 8, dc: 25, potion: 3, ink: 2 },
];

/** Material Value on the Crafting overview, in gp by Tier. That table is static Markdown: change both together. */
export const MATERIAL_VALUE: Record<number, number> = { 0: 5, 1: 25, 2: 100, 3: 500, 4: 1000 };

export interface MundaneRow {
	/** The Tier row it borrows its time and DC from. */
	tier: number;
	/** The most a brew on this row can be worth in all, in gp: twice the Tier's material value. */
	upTo: number;
	hours: number;
	dc: number;
}

/**
 * Mundane Brews (bombs and alchemical concoctions): catalysts of any kind worth half the total price,
 * brewed in the time and against the DC of the lowest Tier (1 to 4) whose material value covers that half.
 */
export const MUNDANE_ROWS: MundaneRow[] = ALCHEMY_TIERS.filter((t) => t.tier >= 1).map((t) => ({
	tier: t.tier,
	upTo: MATERIAL_VALUE[t.tier] * 2,
	hours: t.hours,
	dc: t.dc,
}));

/** The Mundane Brews row for a brew worth this many gp in all; undefined past the last row (2,000 gp). */
export const mundaneRow = (totalGp: number) => MUNDANE_ROWS.find((r) => totalGp <= r.upTo);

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
