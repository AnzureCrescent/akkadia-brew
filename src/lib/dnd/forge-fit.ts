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

/** "×2", "×0.5" */
export function times(n: number): string {
	return `×${n}`;
}
