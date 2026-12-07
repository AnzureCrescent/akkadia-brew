import { ordinal, type Feat, type FeatGroup } from './feats';

/**
 * Lays out a group's prerequisite tree: each feat in a column by how many feats lead up to it,
 * and the order inside each column chosen so arrows cross as little as possible.
 */

export interface TreeNode {
	name: string;
	/** Missing for core-rules feats, which aren't on the site. */
	feat?: Feat;
	/** "4th level", "No prerequisite", "Core rules". */
	note: string;
	x: number;
	y: number;
}
export interface TreeEdge {
	from: TreeNode;
	to: TreeNode;
}
export interface Tree {
	nodes: TreeNode[];
	edges: TreeEdge[];
	width: number;
	height: number;
	/** True when some feat has two arrows into it (either one is enough). */
	anyOf: boolean;
}

export const BOX = { w: 140, h: 52, colGap: 44, rowGap: 14 };

const permutations = <T>(items: T[]): T[][] =>
	items.length <= 1 ? [items] : items.flatMap((x, i) => permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((p) => [x, ...p]));

/** The tree for a group, or null if none of its feats lead into each other. */
export function featTree(group: FeatGroup): Tree | null {
	const inTree = group.feats.filter((f) => f.requires.length || f.leadsTo.some((g) => g.group === group));
	if (!inTree.length) return null;

	// Nodes: the group's feats in a chain, plus whatever they require (core-rules feats included).
	const nodes = new Map<string, { name: string; feat?: Feat; parents: string[] }>();
	const add = (name: string, feat?: Feat) => {
		if (!nodes.has(name)) nodes.set(name, { name, feat, parents: [] });
		return nodes.get(name)!;
	};
	for (const f of inTree) {
		const n = add(f.name, f);
		for (const r of f.requires) {
			add(r.name, r.feat);
			n.parents.push(r.name);
		}
	}

	// Column = the longest chain of feats leading up to it.
	const depth = new Map<string, number>();
	const depthOf = (name: string, seen = new Set<string>()): number => {
		if (depth.has(name)) return depth.get(name)!;
		if (seen.has(name)) return 0; // a loop; can't happen with real prerequisites
		seen.add(name);
		const d = Math.max(-1, ...nodes.get(name)!.parents.map((p) => depthOf(p, seen))) + 1;
		depth.set(name, d);
		return d;
	};
	const columns: string[][] = [];
	for (const name of [...nodes.keys()].sort()) (columns[depthOf(name)] ??= []).push(name);

	const rows = Math.max(...columns.map((c) => c.length));
	const yOf = (col: string[], i: number) => i + (rows - col.length) / 2;
	const links = [...nodes.values()].flatMap((n) => n.parents.map((p) => [p, n.name] as const));

	// Try every order of every column (the trees are small) and keep the one with the fewest
	// crossings, then the straightest arrows. Big trees fall back to alphabetical.
	const choices = columns.map((c) => permutations(c));
	const total = choices.reduce((n, c) => n * c.length, 1);
	let best = columns;
	if (total <= 50000) {
		let bestScore = [Infinity, Infinity];
		const pick = (i: number, chosen: string[][]) => {
			if (i === choices.length) {
				const pos = new Map<string, number>();
				chosen.forEach((col) => col.forEach((name, r) => pos.set(name, yOf(col, r))));
				let crossings = 0;
				let bends = 0;
				for (const [a, b] of links) {
					bends += Math.abs(pos.get(a)! - pos.get(b)!);
					for (const [c, d] of links) {
						if (depth.get(a) !== depth.get(c) || depth.get(b) !== depth.get(d)) continue;
						if ((pos.get(a)! - pos.get(c)!) * (pos.get(b)! - pos.get(d)!) < 0) crossings++;
					}
				}
				if (crossings < bestScore[0] || (crossings === bestScore[0] && bends < bestScore[1])) {
					bestScore = [crossings, bends];
					best = chosen;
				}
				return;
			}
			for (const option of choices[i]) pick(i + 1, [...chosen, option]);
		};
		pick(0, []);
	}

	const placed = new Map<string, TreeNode>();
	best.forEach((col, c) =>
		col.forEach((name, r) => {
			const n = nodes.get(name)!;
			const level = n.feat?.level;
			placed.set(name, {
				name,
				feat: n.feat,
				note: !n.feat ? 'Core rules' : level ? `${ordinal(level)} level` : n.feat.prerequisite ? 'Any level' : 'No prerequisite',
				x: c * (BOX.w + BOX.colGap),
				y: yOf(col, r) * (BOX.h + BOX.rowGap),
			});
		}),
	);
	return {
		nodes: [...placed.values()],
		edges: links.map(([a, b]) => ({ from: placed.get(a)!, to: placed.get(b)! })),
		width: best.length * BOX.w + (best.length - 1) * BOX.colGap,
		height: rows * BOX.h + (rows - 1) * BOX.rowGap,
		anyOf: [...nodes.values()].some((n) => n.parents.length > 1),
	};
}
