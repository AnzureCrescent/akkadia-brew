/**
 * Alchemy's numbers as plain constants and functions, with no Astro imports, so the Alchemy page (at
 * build time) and the Brew Planner's browser script share them. The formulas, modifiers and extra
 * catalysts are data (src/lib/dnd/alchemy-recipes.ts and alchemy.ts read them); the Tier rows are rules
 * and live here.
 */

export interface AlchemyTier {
	tier: number;
	/** Time to brew it, in hours. */
	hours: number;
	dc: number;
	/** How many catalysts a formula of this Tier can take, as a guide (the build checks it). */
	min: number;
	max: number;
}

/** Formulae on the Alchemy page: a formula's Tier sets its DC and time. */
export const ALCHEMY_TIERS: AlchemyTier[] = [
	{ tier: 1, hours: 2, dc: 10, min: 2, max: 5 },
	{ tier: 2, hours: 4, dc: 15, min: 2, max: 6 },
	{ tier: 3, hours: 6, dc: 20, min: 2, max: 8 },
	{ tier: 4, hours: 8, dc: 25, min: 2, max: 9 },
];

/** The written formula in front of you: +2 to the alchemy check. */
export const WRITTEN_FORMULA_BONUS = 2;

/** A basic potion (only extra catalysts, no formula) starts at this DC. */
export const BASIC_DC = 8;
/** A basic potion is made from this many different catalysts. */
export const BASIC_CATALYSTS = 3;

/** Taking 10 (Standard Actions): 10 minutes or ten times as long, whichever is longer. */
export const takeTenHours = (hours: number) => Math.max(10 / 60, hours * 10);

/** Hours as DT: each DT is 8 hours, and a DT can't be split. */
export const toDt = (hours: number) => Math.max(1, Math.ceil(hours / 8));
