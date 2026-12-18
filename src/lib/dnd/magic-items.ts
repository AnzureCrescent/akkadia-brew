import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';
import { withBase } from '../url';
import { itemHref } from './gear-sections';
import { getItems } from './items';

/**
 * The magic item lists: one data file per kind (src/content/dnd/consumables.yaml, scrolls.yaml).
 * Each item gets a page at /dnd/magic-items/<name>/, a row in its kind's finder, and a row in the
 * Magic Shop (/dnd/shops/magic-shop/), which sells everything in the Tower's stock. An item with
 * variants (the spell scroll's levels) gets one page with a table of them, and a row per variant in
 * the lists and the Loadout Planner, each with its own Tier and price. When the variants have their own
 * rules (Bonze's Bokken, Flooze), the page shows one at a time, picked by Tier. An item or variant with
 * no price yet is in its kind's list but not in the Magic Shop.
 */

/** Where an item comes from: HB for the server's own, or a book. Add a book here when an item first needs it. */
export const BOOKS: Record<string, { name: string; short: string }> = {
	HB: { name: 'This server’s own homebrew', short: 'the server’s own' },
	'BG:DA': { name: 'Baldur’s Gate: Descent into Avernus', short: 'Descent into Avernus' },
	DMG: { name: 'Dungeon Master’s Guide', short: 'Dungeon Master’s Guide' },
	XGE: { name: 'Xanathar’s Guide to Everything', short: 'Xanathar’s' },
	TCE: { name: 'Tasha’s Cauldron of Everything', short: 'Tasha’s' },
	VSS: { name: 'Valda’s Spire of Secrets', short: 'Valda’s Spire' },
	ERLW: { name: 'Eberron: Rising from the Last War', short: 'Eberron' },
	SCC: { name: 'Strixhaven: A Curriculum of Chaos', short: 'Strixhaven' },
	IDRotF: { name: 'Icewind Dale: Rime of the Frostmaiden', short: 'Rime of the Frostmaiden' },
	WDH: { name: 'Waterdeep: Dragon Heist', short: 'Dragon Heist' },
	GGR: { name: 'Guildmasters’ Guide to Ravnica', short: 'Ravnica' },
	DS: { name: 'Dungeon Strugglers', short: 'Dungeon Strugglers' },
	KCCC: { name: 'Kibbles’ Compendium of Craft and Creation', short: 'Kibbles’ Craft and Creation' },
	TEaB: { name: 'The Elements and Beyond', short: 'Elements and Beyond' },
	HGtMH: { name: 'Heliana’s Guide to Monster Hunting', short: 'Heliana’s Guide' },
};

/** The kinds of magic items, as on the overview and in the Loadout Planner. Only kinds with a data file are here. */
export const KINDS = [
	{
		key: 'consumables',
		collection: 'dndConsumables',
		label: 'Consumables',
		one: 'consumable',
		/** The Loadout Planner's key for the kind. */
		planner: 'c',
		/** Words to try in the finder's search box. */
		example: 'soul or healing',
	},
	{
		key: 'scrolls',
		collection: 'dndScrolls',
		label: 'Scrolls and Runes',
		one: 'scroll',
		planner: 's',
		example: '3rd or cantrip',
	},
	{
		key: 'permanent',
		collection: 'dndPermanent',
		label: 'Permanent Items',
		one: 'permanent item',
		planner: 'p',
		example: 'ring or lantern',
	},
] as const;
export type KindKey = (typeof KINDS)[number]['key'];

/**
 * The finder's Type chips for consumables, read from the item's type line. The first five are the
 * kinds of alchemy (What Alchemy Makes on the Alchemy page), sorted by how an item is used, not by its
 * name; poisons and drugs come from poisoncraft. A chip shows only when an item has that type.
 * ?type=potion (the category in lower case) in the address picks a chip.
 */
export const CATEGORIES = ['Potion', 'Resin', 'Concoction', 'Explosive', 'Dust', 'Poison', 'Drug', 'Ammunition', 'Other'] as const;
export type Category = (typeof CATEGORIES)[number];
/** From the type line: "Potion", "Resin", "Concoction", "Explosive", "Dust", "Poison", "Drug", "Ammunition (arrows)", "Weapon (arrow)" or "Weapon (any ammunition)". */
const categoryOf = (type: string): Category => {
	for (const c of ['Potion', 'Resin', 'Concoction', 'Explosive', 'Dust', 'Poison', 'Drug'] as const) {
		if (new RegExp(`^${c}`, 'i').test(type)) return c;
	}
	return /^ammunition|^weapon \((any ammunition|arrows?|bolts?|bullets?|needles?)\)/i.test(type) ? 'Ammunition' : 'Other';
};

/**
 * A row in the lists, the Magic Shop and the Loadout Planner: an item, or one variant of it (then its
 * name is the variant's full name, and href points at the variant's row on the item's page).
 */
export interface MagicItem {
	name: string;
	/** The item's page. */
	slug: string;
	href: string;
	/** For sorting by name: variants in their own order, not A to Z. */
	sortName: string;
	kind: KindKey;
	kindLabel: string;
	/** "consumable" */
	kindOne: string;
	tier: number;
	/** Not set: it has no price yet, so the Magic Shop doesn't sell it. */
	price?: number;
	priceNote?: string;
	type: string;
	category: Category;
	/** "Requires attunement", "Requires attunement by a spellcaster", "Optional attunement" */
	attunement?: string;
	book: string;
	bookName: string;
	summary: string;
	html: string;
	serverHtml?: string;
	/** Tags: permanent parts of the item (Mechanical, Stackable…). */
	tags: string[];
	/** Adventuring gear the shop also sells for PdA (the basic poisons): no page of its own. */
	gear?: boolean;
}

/** One variant on an item's page: a row of its table. */
export interface MagicItemVariant {
	name: string;
	full: string;
	/** Its row's id on the item's page. */
	id: string;
	tier: number;
	price?: number;
	priceNote?: string;
	/** The table's other columns, in the order of MagicItemPage.columns. */
	cells: string[];
	attunement?: string;
	/** "Tier 2", or "Tier 3 · Wyrmskull" for a version with a name of its own. */
	label: string;
	/** Its own rules, stat block and server box, when the rules change with the Tier (MagicItemPage.byTier). */
	html?: string;
	extraHtml?: string;
	serverHtml?: string;
}

/** An item's own page at /dnd/magic-items/<slug>/. */
export interface MagicItemPage extends Omit<MagicItem, 'tier' | 'price' | 'priceNote' | 'sortName'> {
	/** Lowest and highest Tier (the same for an item without variants). */
	tiers: [number, number];
	/** Lowest and highest price in PdA; not set when nothing on the page has a price yet. */
	prices?: [number, number];
	/** Each variant has its own rules: the page shows one at a time. */
	byTier: boolean;
	priceNote?: string;
	/** The rules after the variants table, when the text places it with a {table} line. */
	htmlAfter?: string;
	/** Stat blocks, "in brief" boxes. */
	extraHtml?: string;
	/** The page has SRD 5.1 material, so the footer shows its attribution. */
	srd?: true;
	variantLabel: string;
	columns: string[];
	variants: MagicItemVariant[];
}

export interface MagicItemData {
	/** Every row (items, and each variant of an item that has them), by kind, then Tier, then A to Z. */
	items: MagicItem[];
	/** Every item's page. */
	pages: MagicItemPage[];
	/** The kinds that have items, with their list pages. */
	kinds: { key: KindKey; label: string; one: string; planner: string; href: string; count: number }[];
	overviewHref: string;
	rulesHref: string;
	plannerHref: string;
	shopHref: string;
	pdaHref: string;
	loadoutHref: string;
	/** The Tags section of Magic Item Rules. */
	tagsHref: string;
}

let cached: Promise<MagicItemData> | undefined;

/**
 * Loads every magic item. Stops the build if a name repeats (two items would share a page, or two
 * rows a name), an item's page would take the address of a Magic Items page (rules, planner,
 * consumables…), its book isn't in BOOKS, it has both variants and its own Tier or price (or no Tier
 * at all), its text has a {table} line with no variants to fill it, or only some of its variants have
 * rules of their own.
 */
export function getMagicItems(): Promise<MagicItemData> {
	if (import.meta.env.DEV) return load();
	return (cached ??= load());
}

/** "1 PdA", "4 PdA for 20 arrows" */
export const priceText = (i: Pick<MagicItem, 'price' | 'priceNote'>) =>
	i.price === undefined ? 'Not set yet' : `${i.price} PdA${i.priceNote ? ` ${i.priceNote}` : ''}`;
/** "2" for [2, 2], "2–24" for [2, 24]: an item page's Tiers or prices. */
export const rangeText = ([a, b]: [number, number]) => (a === b ? String(a) : `${a}–${b}`);
const attunementText = (a: string | true | undefined) =>
	a === undefined ? undefined : a === true ? 'Requires attunement' : a === 'optional' ? 'Optional attunement' : `Requires attunement ${a}`;

async function load(): Promise<MagicItemData> {
	const problems: string[] = [];
	const pages = await getCollection('docs', (p) => p.id.startsWith('dnd/magic-items'));
	const reserved = new Set(pages.map((p) => p.id.slice('dnd/magic-items/'.length)).filter(Boolean));
	const items: MagicItem[] = [];
	const itemPages: MagicItemPage[] = [];
	const TABLE = /<p>\{table\}<\/p>/;

	for (const kind of KINDS) {
		const where = `src/content/dnd/${kind.key}.yaml`;
		const list = (await getCollection(kind.collection)).sort((a, b) => Number(a.id) - Number(b.id));
		for (const { data: d, rendered } of list) {
			const at = `${where} (${d.name})`;
			const slug = slugify(d.name);
			if (reserved.has(slug)) {
				problems.push(`${at}: its page would have the same address as src/content/docs/dnd/magic-items/${slug}.mdx. Rename one.`);
			}
			if (!BOOKS[d.book]) {
				problems.push(`${at}: the book "${d.book}" isn't in BOOKS in src/lib/dnd/magic-items.ts. Add it there with its full name.`);
			}
			const variants = d.variants ?? [];
			if (variants.length && (d.tier !== undefined || d.price !== undefined || d.price_note !== undefined)) {
				problems.push(`${at}: it has variants, so its Tier and price go on each variant, not on the item.`);
			}
			if (!variants.length && d.tier === undefined) {
				problems.push(`${at}: it needs a tier (or variants, each with its own).`);
			}
			const byTier = variants.some((v) => v.text);
			if (byTier && !variants.every((v) => v.text)) {
				problems.push(`${at}: some of its variants have a text: and some don't. Give every variant its own, or none.`);
			}
			if (!d.text && !byTier) problems.push(`${at}: it has no text.`);
			const html = rendered?.html ?? '';
			const [before, ...after] = html.split(TABLE);
			if (!variants.length && after.length) {
				problems.push(`${at}: its text has a {table} line, but it has no variants to fill the table.`);
			}
			const columns = [...new Set(variants.flatMap((v) => Object.keys(v.table ?? {})))];
			const href = withBase(`dnd/magic-items/${slug}/`);
			const base = {
				name: d.name.replace(/'/g, '’'),
				slug,
				href,
				kind: kind.key,
				kindLabel: kind.label,
				kindOne: kind.one,
				type: d.type,
				category: categoryOf(d.type),
				attunement: attunementText(d.attunement),
				book: d.book,
				bookName: BOOKS[d.book]?.name ?? d.book,
				summary: d.summary,
				html,
				serverHtml: d.html?.server,
				tags: d.tags ?? [],
			};
			const rows: MagicItem[] = variants.length
				? variants.map((v, n) => ({
						...base,
						name: v.full.replace(/'/g, '’'),
						href: `${href}#${slugify(v.name)}`,
						sortName: `${base.name.toLowerCase()} ${String(n).padStart(2, '0')}`,
						tier: v.tier,
						price: v.price,
						priceNote: v.price_note,
						summary: v.summary,
						attunement: attunementText(v.attunement ?? d.attunement),
						html: html + (v.html?.text ?? ''),
					}))
				: [{ ...base, sortName: base.name.toLowerCase(), tier: d.tier ?? 0, price: d.price, priceNote: d.price_note }];
			const priced = rows.flatMap((r) => (r.price === undefined ? [] : [r.price]));
			items.push(...rows);
			itemPages.push({
				...base,
				html: before,
				htmlAfter: after.length ? after.join('') : undefined,
				tiers: [Math.min(...rows.map((r) => r.tier)), Math.max(...rows.map((r) => r.tier))],
				prices: priced.length ? [Math.min(...priced), Math.max(...priced)] : undefined,
				byTier,
				priceNote: variants.length ? undefined : d.price_note,
				extraHtml: d.html?.extra,
				srd: d.srd,
				variantLabel: d.variant_label ?? 'Version',
				columns,
				variants: variants.map((v) => ({
					name: v.name,
					full: v.full,
					id: slugify(v.name),
					tier: v.tier,
					price: v.price,
					priceNote: v.price_note,
					cells: columns.map((c) => (v.table?.[c] === undefined ? '—' : String(v.table[c]))),
					attunement: attunementText(v.attunement ?? d.attunement),
					label: v.name === `Tier ${v.tier}` ? v.name : `Tier ${v.tier} · ${v.name}`,
					html: v.html?.text,
					extraHtml: v.html?.extra,
					serverHtml: v.html?.server,
				})),
			});
		}
	}

	// Gear with a shop: price (src/content/dnd/items/) is sold for gold or PdA. It stays on Adventuring Gear, where its row links.
	for (const g of (await getItems()).items) {
		if (!g.shop) continue;
		const kind = KINDS.find((k) => k.key === 'consumables')!;
		const where = `src/content/dnd/items/${g.entry.id}.md`;
		if (!BOOKS[g.shop.book]) problems.push(`${where}: the book "${g.shop.book}" isn't in BOOKS in src/lib/dnd/magic-items.ts.`);
		if (itemPages.some((p) => p.slug === g.anchor)) problems.push(`${where}: ${g.name} is also a magic item in src/content/dnd/. Keep one.`);
		items.push({
			name: g.title,
			slug: g.anchor,
			href: withBase(itemHref(g)),
			sortName: g.title.toLowerCase(),
			kind: kind.key,
			kindLabel: kind.label,
			kindOne: kind.one,
			tier: g.shop.tier,
			price: g.shop.pda,
			priceNote: `or ${g.cost}`,
			type: g.kind,
			category: categoryOf(g.kind),
			book: g.shop.book,
			bookName: BOOKS[g.shop.book]?.name ?? g.shop.book,
			summary: g.summary,
			html: g.entry.body ?? '',
			tags: [],
			gear: true,
		});
	}

	// Every page, and every variant's row, needs a name of its own (a variant can share its own page's
	// name, like the plain Potion of Healing on the Potion of Healing page).
	const variantRows = items.filter((i) => {
		if (i.gear) return false;
		const page = itemPages.find((p) => p.slug === i.slug)!;
		return page.variants.length && i.name !== page.name;
	});
	problems.push(
		...findDuplicates(
			[...itemPages, ...variantRows].map((i) => ({ name: i.name, where: `src/content/dnd/${i.kind}.yaml (${i.name})` })),
			'magic item',
			'Every magic item has its own page at /dnd/magic-items/<name>/, and each variant (a spell scroll’s level) its own row in the lists.',
		),
	);
	failOnProblems('the magic items (src/content/dnd/)', problems);

	const order = KINDS.map((k) => k.key as string);
	items.sort(
		(a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.tier - b.tier || a.sortName.localeCompare(b.sortName, 'en'),
	);

	return {
		items,
		pages: itemPages,
		kinds: KINDS.map((k) => ({
			key: k.key,
			label: k.label,
			one: k.one,
			planner: k.planner,
			href: withBase(`dnd/magic-items/${k.key}/`),
			count: items.filter((i) => i.kind === k.key).length,
		})).filter((k) => k.count > 0),
		overviewHref: withBase('dnd/magic-items/'),
		rulesHref: withBase('dnd/magic-items/rules/'),
		plannerHref: withBase('dnd/magic-items/planner/'),
		shopHref: withBase('dnd/shops/magic-shop/'),
		pdaHref: withBase('dnd/checkpoints-and-downtime/#soul-stones-pda'),
		loadoutHref: withBase('dnd/magic-items/rules/#your-loadout'),
		tagsHref: withBase('dnd/magic-items/rules/#tags'),
	};
}
