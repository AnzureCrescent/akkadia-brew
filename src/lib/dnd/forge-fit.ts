/**
 * Whether a weapon or a piece of armor meets a modification's requirement, and what a modification
 * changes about it. Plain functions with no Astro imports, so the pages (at build time) and the
 * browser scripts (Fits your weapon, the Forge Planner) share them.
 * The requirements are each modification's fits: in src/content/dnd/weapon-modifications.yaml and
 * armor-modifications.yaml (the schema is modCondition in src/content.config.ts).
 */

export const RANKS = ['Basic', 'Apprentice', 'Journeyman', 'Master', 'Legendary'] as const;
export type Rank = (typeof RANKS)[number];

/** The extra time each rank adds to the job (the brew's "DT: +N Horas"). */
export const RANK_HOURS: Record<Rank, number> = { Basic: 0, Apprentice: 0, Journeyman: 2, Master: 4, Legendary: 8 };

export interface ModCondition {
	tier?: string[];
	type?: string;
	all?: string[];
	any?: string[];
	none?: string[];
	damage?: string;
	firearm?: boolean;
	masterwork?: boolean;
	structure?: string[];
	exotic?: boolean;
}

export interface ModGives {
	tier?: string;
	add?: string[];
	remove?: string[];
	masterwork?: boolean;
	exotic?: boolean;
	damage?: { from: string[]; to: string };
	weighted?: boolean;
}

/** An item as a requirement sees it. */
export interface ForgeState {
	kind: 'weapon' | 'armor';
	/** Weapons: Simple, Martial or Exotic (firearms are Exotic). */
	tier?: string;
	/** Weapons: Melee, Ranged or Switch. */
	type?: string;
	/** Property keys, lowercase: "two-handed", "loading"; "ammunition" when it fires ammunition. */
	props: string[];
	/** Weapons: the damage types it deals. */
	damage: string[];
	firearm: boolean;
	masterwork: boolean;
	/** Armor: Light, Medium or Heavy. */
	structure?: string;
	exotic: boolean;
}

function meets(s: ForgeState, c: ModCondition, assumeMasterwork: boolean): boolean {
	const has = (p: string) => s.props.includes(p);
	if (c.tier && !(s.tier && c.tier.includes(s.tier))) return false;
	if (c.type && s.type !== c.type) return false;
	if (c.all && !c.all.every(has)) return false;
	if (c.any && !c.any.some(has)) return false;
	if (c.none && c.none.some(has)) return false;
	if (c.damage && !s.damage.includes(c.damage)) return false;
	if (c.firearm !== undefined && s.firearm !== c.firearm) return false;
	if (c.masterwork === true && !s.masterwork && !assumeMasterwork) return false;
	if (c.masterwork === false && s.masterwork) return false;
	if (c.structure && !(s.structure && c.structure.includes(s.structure))) return false;
	if (c.exotic !== undefined && s.exotic !== c.exotic) return false;
	return true;
}

/**
 * True if the item meets one of the options in fits (no fits: anything does). With
 * assumeMasterwork, "has to be masterwork" counts as met, since any item can take the Masterwork
 * modification (the Fits your weapon filter checks items as they are, before other modifications).
 */
export function fits(s: ForgeState, options: ModCondition[] | undefined, assumeMasterwork = false): boolean {
	return !options || options.length === 0 || options.some((c) => meets(s, c, assumeMasterwork));
}

/** The item after a modification. */
export function apply(s: ForgeState, g: ModGives | undefined): ForgeState {
	if (!g) return s;
	let props = s.props.filter((p) => !(g.remove ?? []).includes(p));
	for (const p of g.add ?? []) if (!props.includes(p)) props.push(p);
	if (g.weighted) {
		props = props.includes('light') ? props.filter((p) => p !== 'light') : [...props, 'heavy'];
	}
	let damage = s.damage;
	if (g.damage) {
		const to = g.damage.to;
		damage = [...new Set(damage.map((d) => (g.damage!.from.includes(d) ? to : d)))];
	}
	return {
		...s,
		tier: g.tier ?? s.tier,
		props,
		damage,
		masterwork: s.masterwork || Boolean(g.masterwork),
		exotic: s.exotic || Boolean(g.exotic),
	};
}

/** "+3", "−5" (with a real minus sign). */
export function signed(n: number): string {
	return n < 0 ? `−${Math.abs(n)}` : `+${n}`;
}

/** "1,800", "2.5" */
export function gp(n: number): string {
	const r = Math.round(n * 100) / 100;
	return r.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

/** What a material of each Tier is worth, in gp: the Material Value table (Crafting overview). Change both together. */
export const TIER_VALUES = [5, 25, 100, 500, 1000];

/**
 * The fewest materials that cover a cost with the least left over, from the highest Tier down:
 * [how many of Tier 0, 1, 2, 3, 4]. `from` is the lowest Tier allowed (1 for a named material,
 * since Tier 0 is always ordinary). Each value divides the next one, so taking the biggest first works.
 */
export function fewestMaterials(cost: number, from: 0 | 1): number[] {
	const step = TIER_VALUES[from];
	let left = Math.ceil(Math.round(cost * 100) / 100 / step) * step;
	const counts = [0, 0, 0, 0, 0];
	for (let t = 4; t >= from; t--) {
		counts[t] = Math.floor(left / TIER_VALUES[t]);
		left -= counts[t] * TIER_VALUES[t];
	}
	return counts;
}

/** The magic ink a blueprint takes: its Tier comes from the highest rank among the item's modifications (Blueprints). */
export function inkTier(ranks: string[]): number {
	return Math.max(1, ...ranks.map((r) => RANKS.indexOf(r as Rank)));
}

/** "×2", "×0.5" */
export function times(n: number): string {
	return `×${n}`;
}

/*
 * Damage Scaling (the Smithing page): a modification that raises or lowers a weapon's damage moves
 * it one step up or down a scale. One die: 1d4 → 1d6 → 1d8 → 1d10 → 1d12 or 2d6 (the smith picks),
 * then +1 per step. Two dice: 2d4 → 2d4 + 1 → 2d6 → … → 2d12, then +1 per step. Nothing goes below
 * the bottom of its scale. Several modifications add up to one net number of steps.
 */
const ONE_DIE = ['1d4', '1d6', '1d8', '1d10', '1d12'];
const TWO_DICE = ['2d4', '2d4+1', '2d6', '2d6+1', '2d8', '2d8+1', '2d10', '2d10+1', '2d12'];

const spaced = (d: string) => d.replace('+', ' + ');

/** "1d8" from "1d8 slashing"; undefined when the damage doesn't start with dice ("—", "+1 slashing"). */
export function diceOf(damage: string | undefined): string | undefined {
	return damage?.match(/^\s*(\d+d\d+)\b/)?.[1];
}

/** True when a die is on one of the two scales. */
export function onScale(die: string): boolean {
	return ONE_DIE.includes(die) || TWO_DICE.includes(die);
}

/** A die moved a number of steps along the Damage Scaling, or null when the scale doesn't cover it (3d8, 4d6…). */
export function scaleDie(die: string, steps: number): string | null {
	const one = ONE_DIE.indexOf(die);
	if (one >= 0) {
		if (steps === 0) return die;
		const top = ONE_DIE.length - 1;
		const at = Math.max(0, one + steps);
		if (at < top) return ONE_DIE[at];
		const plus = at - top;
		// A weapon that reaches the top from below can be 1d12 or 2d6; one that started at 1d12 stays 1d12.
		const tops = one === top ? ['1d12'] : ['1d12', '2d6'];
		return tops.map((t) => (plus ? `${t} + ${plus}` : t)).join(' or ');
	}
	const two = TWO_DICE.indexOf(die);
	if (two >= 0) {
		if (steps === 0) return die;
		const top = TWO_DICE.length - 1;
		const at = Math.max(0, two + steps);
		return at <= top ? spaced(TWO_DICE[at]) : `2d12 + ${at - top}`;
	}
	return null;
}

/** How a modification's text says it changes the damage die: +1, −2, or 0. Null when it mentions the die but can't be read. */
export function dieStepsOf(text: string): number | null {
	const plain = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
	const m = plain.match(/damage die (increases|is reduced) by (one|two) sizes?/i);
	if (m) return (m[1].toLowerCase() === 'increases' ? 1 : -1) * (m[2].toLowerCase() === 'one' ? 1 : 2);
	return /damage die/i.test(plain) ? null : 0;
}

/** "1d8 → 1d10", with the versatile die in brackets when the weapon has one. */
export function damageChange(base: { dice?: string; versatile?: string }, steps: number): { from: string; to: string } | null {
	if (!base.dice) return null;
	const to = scaleDie(base.dice, steps);
	if (to === null) return null;
	const vTo = base.versatile ? scaleDie(base.versatile, steps) : null;
	const fmt = (d: string, v: string | null | undefined) => (v ? `${d} (versatile ${v})` : d);
	return { from: fmt(base.dice, base.versatile), to: fmt(to, base.versatile ? (vTo ?? base.versatile) : undefined) };
}
