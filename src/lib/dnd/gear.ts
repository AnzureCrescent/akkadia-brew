import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';
import { withBase } from '../url';
import { SECTIONS, TOOL_SECTIONS, WHETBLADES_PAGE } from './gear-sections';
import { curly, getItems, type Item } from './items';
import { costInGp, weightInLb } from './parse';

/**
 * The equipment that isn't weapons, armor or magic, a list per page: adventuring gear, tools, mounts and
 * vehicles, and trade goods. The book's gear comes from gear.yaml, tools.yaml, mounts-and-vehicles.yaml and
 * trade-goods.yaml; the server's own items (items/) and the whetblades join it, in the same tables.
 */

export type GearPage = 'gear' | 'tools' | 'mounts' | 'trade';

export interface GearRow {
	/** "Dragon’s Dab", with a curly apostrophe. */
	name: string;
	anchor: string;
	section: string;
	/** Small, under its name: what the price buys ("50 feet"), or a brew's Tier, or a poison's type. */
	note?: string;
	cost: string;
	/** "or 3 PdA", for gear the Magic Shop also sells. */
	costNote?: string;
	/** For sorting. A price that isn't in coins (barding's ×4) sorts last. */
	gp: number;
	weight?: string;
	speed?: string;
	carries?: string;
	amount?: string;
	/** Trade goods: how much of it is worth 5 gp, and so counts as one Tier 0 material. "2½ lb." */
	tier0?: string;
	/** What its row says: its whole text when that's short, or a line about it. */
	lineHtml?: string;
	/** What the row opens to. Without it, the row doesn't open. */
	bodyHtml?: string;
	/** The server's own items: the line and the tags above the text, "Alchemical concoction, Tier 1, 25 gp". */
	meta?: string;
	quick: string[];
	/** A whetblade's name goes to its rules on the Whetblades page. */
	href?: string;
	/** Everything the search looks through. */
	search: string;
}

/** "38 gp 5 sp" -> 38.5, "5 to 20 gp" -> 5, "×4" -> Infinity. */
function priceInGp(cost: string): number {
	const range = /^([\d,]+) to [\d,]+ (cp|sp|gp)$/.exec(cost);
	if (range) return costInGp(`${range[1]} ${range[2]}`)!;
	const coins = cost.match(/[\d,]+ (?:cp|sp|gp)/g);
	return coins && coins.join(' ') === cost ? coins.reduce((n, c) => n + costInGp(c)!, 0) : Infinity;
}

/** What a Tier 0 material is worth, in gp: the Material Value table on the Crafting overview says it too. */
const TIER_0_VALUE = 5;
const FRACTIONS: [number, string][] = [[1 / 3, '⅓'], [1 / 2, '½'], [2 / 3, '⅔']];
/** "1 lb." at 2 gp -> "2½ lb."; "One" (an animal) at 5 sp -> "10". */
function worthTier0(amount: string, gp: number): string {
	const n = TIER_0_VALUE / gp;
	const whole = Math.floor(n + 1e-9);
	const part = FRACTIONS.find(([v]) => Math.abs(n - whole - v) < 1e-6)?.[1] ?? '';
	const text = Math.abs(n - whole) < 1e-6 || part ? `${whole || !part ? whole.toLocaleString('en-US') : ''}${part}` : String(Number(n.toFixed(2)));
	return `${text} ${amount.replace(/^(1|One) ?/, '')}`.trim();
}

const plain = (html: string) =>
	html
		.replace(/<[^>]+>/g, ' ')
		.replace(/&[a-z#0-9]+;/gi, ' ')
		.replace(/[’‘]/g, "'")
		.toLowerCase()
		// Words with one space before each, so a search for "rope" finds ropes and not "proficient" or "drop".
		.replace(/[^a-z0-9'½+]+/g, ' ')
		.trim();

/** A one-paragraph text loses its <p>, so it can sit in the row. */
const unwrap = (html: string) => html.trim().replace(/^<p>([\s\S]*)<\/p>$/, (all, inner) => (inner.includes('<p>') ? all : inner));

/** "Tier 2" from "Alchemical concoction, Tier 2", "Injury" from "Poison (injury)". Its section says the rest. */
function kindNote(kind: string) {
	const poison = /^poison \((\w+)\)$/i.exec(kind)?.[1];
	return /Tier \d/.exec(kind)?.[0] ?? (poison && poison[0].toUpperCase() + poison.slice(1));
}

const fromItem = (i: Item): GearRow => ({
	name: i.title,
	anchor: i.anchor,
	section: i.section,
	note: kindNote(i.kind),
	cost: i.cost ?? '—',
	costNote: i.shop && `or ${i.shop.pda} PdA`,
	gp: priceInGp(i.cost ?? ''),
	weight: i.weight,
	lineHtml: curly(i.summary),
	bodyHtml: i.entry.rendered?.html ?? '',
	meta: i.costText ? `${i.kind}, ${i.costText}` : i.kind,
	quick: i.quick.map(curly),
	search: plain([i.name, i.section, i.kind, i.summary, ...i.quick, i.entry.rendered?.html ?? ''].join(' ')),
});

let cached: Promise<Record<GearPage, GearRow[]>> | undefined;

/** Every row of every page, in the order the tables show them. Problems stop the build with what to fix. */
export function getGear(): Promise<Record<GearPage, GearRow[]>> {
	if (import.meta.env.DEV) return load();
	return (cached ??= load());
}

async function load() {
	const problems: string[] = [];
	const [{ items, whetblades }, gear, tools, mounts, trade] = await Promise.all([
		getItems(),
		getCollection('dndGear'),
		getCollection('dndTools'),
		getCollection('dndMounts'),
		getCollection('dndTradeGoods'),
	]);

	const named: { name: string; where: string }[] = [
		...items.map((i) => ({ name: i.name, where: i.entry.filePath ?? i.entry.id })),
		...whetblades.map((w) => ({ name: w.name, where: 'src/content/dnd/whetblades.yaml' })),
	];
	const read = (list: typeof gear | typeof tools | typeof mounts | typeof trade, file: string, sections?: readonly string[]) =>
		[...list]
			// The collection hands ids back as 0, 1, 10, 11, 2…
			.sort((a, b) => Number(a.id) - Number(b.id))
			.map(({ data: d, rendered }): GearRow => {
				const where = `src/content/dnd/${file} (${d.name})`;
				named.push({ name: d.name, where });
				if (sections && !sections.includes(d.section)) problems.push(`${where}: there's no section called "${d.section}". Use one of: ${sections.join(', ')}.`);
				if ((d.summary || d.opens) && !d.text) problems.push(`${where}: it has ${d.opens ? 'opens' : 'a summary'}: but no text: for its row to open to.`);
				if (priceInGp(d.cost) === Infinity && !/^×\d+$/.test(d.cost)) problems.push(`${where}: can't read the cost "${d.cost}". Write it like "5 sp", "38 gp 5 sp" or "5 to 20 gp".`);
				const html = d.text ? (rendered?.html ?? '') : '';
				return {
					name: curly(d.name),
					anchor: slugify(d.name),
					section: curly(d.section),
					note: d.per,
					cost: d.cost,
					gp: priceInGp(d.cost),
					weight: d.weight,
					speed: d.speed,
					carries: d.carries,
					amount: d.amount,
					tier0: d.amount && worthTier0(d.amount, priceInGp(d.cost)),
					lineHtml: d.summary ? curly(d.summary) : html && !d.opens ? unwrap(html) : undefined,
					bodyHtml: d.summary || d.opens ? html : undefined,
					quick: [],
					search: plain([d.name, d.section, d.per, d.summary, html].filter(Boolean).join(' ')),
				};
			});

	/** The book's rows and the server's own, together: A to Z in each section, or by the items' order: where they have one. */
	const merge = (rows: GearRow[], sections: readonly string[]) => {
		const own = items.filter((i) => sections.includes(i.section));
		const order = new Map(own.map((i) => [i.anchor, i.order]));
		return [...rows, ...own.map(fromItem)].sort(
			(a, b) =>
				sections.findIndex((s) => curly(s) === curly(a.section)) - sections.findIndex((s) => curly(s) === curly(b.section)) ||
				(order.get(a.anchor) ?? 1) - (order.get(b.anchor) ?? 1) ||
				a.name.localeCompare(b.name),
		);
	};

	const out: Record<GearPage, GearRow[]> = {
		gear: [
			...merge(read(gear, 'gear.yaml', SECTIONS), SECTIONS),
			...whetblades.map(
				(w): GearRow => ({
					name: w.name,
					anchor: w.anchor,
					section: 'Whetblades',
					cost: w.cost ?? '—',
					gp: priceInGp(w.cost ?? ''),
					lineHtml: `Gives a melee or thrown weapon an affinity: ${new Intl.ListFormat('en', { type: 'disjunction' }).format(w.affinities.map((a) => a.name))}.`,
					quick: [],
					href: withBase(`${WHETBLADES_PAGE}#${w.anchor}`),
					search: plain([w.name, w.kind, 'affinity', ...w.affinities.flatMap((a) => [a.name, a.text])].join(' ')),
				}),
			),
		],
		tools: merge(read(tools, 'tools.yaml', TOOL_SECTIONS), TOOL_SECTIONS),
		mounts: read(mounts, 'mounts-and-vehicles.yaml'),
		trade: read(trade, 'trade-goods.yaml'),
	};
	for (const row of Object.values(out).flat())
		if (row.weight && !/^×|\bto\b/.test(row.weight) && weightInLb(row.weight) === null) problems.push(`${row.name}: can't read the weight "${row.weight}". Write it like "5 lb." or "½ lb.".`);

	problems.push(...findDuplicates(named, 'item', 'Each item needs its own name, or two rows would share a link.'));
	failOnProblems('the adventuring gear, tools, mounts and trade goods', problems);
	return out;
}
