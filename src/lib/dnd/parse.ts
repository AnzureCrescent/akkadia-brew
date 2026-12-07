import { slugify } from '../slug';

/** A property as written on a weapon, e.g. "sundering (2)". */
export interface Tag {
	/** Exactly as written: "sundering (2)". */
	raw: string;
	/** "sundering" */
	name: string;
	/** "2", or undefined when there are no parentheses. */
	value?: string;
	/** Lookup key: "sundering". */
	key: string;
}

const NONE = new Set(['', '—', '-', '–']);

export const isNone = (v: string | undefined) => v === undefined || NONE.has(v.trim());

/** Splits "Brutal, sundering (2), versatile (1d10)" on commas that are not inside parentheses. */
export function parseTags(list: string | undefined): Tag[] {
	if (isNone(list)) return [];
	const parts: string[] = [];
	let depth = 0;
	let cur = '';
	for (const ch of list!) {
		if (ch === '(') depth++;
		if (ch === ')') depth = Math.max(0, depth - 1);
		if (ch === ',' && depth === 0) {
			parts.push(cur);
			cur = '';
		} else cur += ch;
	}
	parts.push(cur);
	return parts
		.map((p) => p.trim())
		.filter((p) => !isNone(p))
		.map((raw) => {
			const m = /^(.+?)\s*(?:\((.+)\))?$/.exec(raw)!;
			const name = m[1].trim();
			return { raw, name, value: m[2]?.trim(), key: slugify(name) };
		});
}

export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "1,200 gp" -> 1200, "5 sp" -> 0.5, "—" -> null. Used for sorting. */
export function costInGp(cost: string): number | null {
	const m = /([\d,.]+)\s*(cp|sp|ep|gp|pp)/i.exec(cost);
	if (!m) return null;
	const n = Number(m[1].replace(/,/g, ''));
	const rate: Record<string, number> = { cp: 0.01, sp: 0.1, ep: 0.5, gp: 1, pp: 10 };
	return n * rate[m[2].toLowerCase()];
}

/** "2½ lb." -> 2.5, "¼ lb." -> 0.25, "—" -> null. */
export function weightInLb(weight: string): number | null {
	const m = /^(\d+)?\s*([½¼¾])?\s*lb/.exec(weight.trim());
	if (!m || (!m[1] && !m[2])) return null;
	const frac: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75 };
	return Number(m[1] ?? 0) + (m[2] ? frac[m[2]] : 0);
}

/** Average roll: "2d6 slashing" -> 7, "+1 bludgeoning" -> 1, "—" -> null. */
export function averageDamage(damage: string | undefined): number | null {
	if (isNone(damage)) return null;
	const dice = /(\d*)d(\d+)/.exec(damage!);
	if (dice) return Number(dice[1] || 1) * ((Number(dice[2]) + 1) / 2);
	const flat = /([+-]?\d+)/.exec(damage!);
	return flat ? Number(flat[1]) : null;
}

/** "150/600" -> 150. */
export function normalRange(range: string | undefined): number | null {
	if (isNone(range)) return null;
	const m = /(\d[\d,]*)/.exec(range!);
	return m ? Number(m[1].replace(/,/g, '')) : null;
}
