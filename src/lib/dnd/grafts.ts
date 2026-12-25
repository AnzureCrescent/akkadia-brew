import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { CONDITION_WORDS_ES, splitConditions } from '../condition-links.mjs';
import { slugify } from '../slug';
import { withBase } from '../url';

/** How the brew writes each tier. */
export const TIER_LABELS = ['0', 'I', 'II', 'III', 'IV'] as const;
export const tierLabel = (tier: number) => TIER_LABELS[tier];

/** The books in the Book column, and the server's own (HB). */
export const BOOKS: Record<string, string> = {
	HB: 'This server’s own homebrew',
	ERLW: 'Eberron: Rising from the Last War',
	TCE: 'Tasha’s Cauldron of Everything',
	VSS: 'Valda’s Spire of Secrets',
	XGE: 'Xanathar’s Guide to Everything',
};

/**
 * Old planner keys (a graft's slug before it was renamed) and the graft they are now, so a saved
 * plan or loadout keeps them: the three Barrier Tattoo rows became one graft with three tiers.
 */
export const GRAFT_RENAMES: Record<string, string> = {
	'barrier-tattoo-small': 'barrier-tattoo',
	'barrier-tattoo-medium': 'barrier-tattoo',
	'barrier-tattoo-large': 'barrier-tattoo',
};

/** The finder's chips, in this order. */
export const GRAFT_TAGS = ['Offense', 'Defense', 'Mobility', 'Stealth', 'Social', 'Utility'] as const;
export type GraftTag = (typeof GRAFT_TAGS)[number];

/**
 * Parts of the body, for the finder's Slot filter and the body planner's figure. A graft's slot
 * ("Internal, arms, hands", "Torso, limbs", "Arms or head") counts for every part it names.
 */
export const AREAS = [
	{ key: 'head', label: 'Head', words: /\bhead\b/i },
	{ key: 'arms', label: 'Arms', words: /\b(arms?|limbs?)\b/i },
	{ key: 'hands', label: 'Hands', words: /\bhands?\b/i },
	{ key: 'torso', label: 'Torso and back', words: /\b(torso|shoulders?|back)\b/i },
	{ key: 'internal', label: 'Internal', words: /\binternal\b/i },
	{ key: 'legs', label: 'Legs', words: /\b(legs?|limbs?)\b/i },
	{ key: 'skin', label: 'Skin and hide', words: /\b(skin|external)\b/i },
	{ key: 'any', label: 'Anywhere', words: /\b(any|varies)\b/i },
] as const;
export type Area = (typeof AREAS)[number]['key'];

export interface GraftRow {
	name: string;
	tier: number;
	/** "II" */
	label: string;
	slot: string;
	areas: Area[];
	/** In PdA. */
	price: number;
	priceNote?: string;
	installer: string;
	self: boolean;
	book: string;
	tags: GraftTag[];
	effect: string;
	stackable: boolean;
	/** Grafts with a page only. */
	type?: string;
	donor?: string;
	/** The awakening group it lets you count as (counts_as:), with its anchor on Awakenings. */
	countsAs?: { key: string; name: string; href: string };
	/** A symbiote: it bonds itself (installer: Itself). */
	symbiote: boolean;
	needs?: GraftFamily;
	attunement?: 'optional';
	text?: string;
	/** A graft with a page: its tier there (/dnd/grafts/cyberclaws/#tier-ii). */
	href?: string;
	/** "tier-ii" */
	anchor: string;
	family?: GraftFamily;
	/** The tier below it on the same page, if any: what you pay to move up is the difference. */
	below?: GraftRow;
	/** A key for the planner and the finder: "cyberclaws.2", "beasts-hide.1". */
	key: string;
}

/**
 * A graft with a page: every one of the server's own, and a book graft once it has text. One page,
 * a tab for each tier it's sold at (a book graft is sold at one tier).
 */
export interface GraftFamily {
	name: string;
	slug: string;
	/** HB, or the book a book graft is from. */
	book: string;
	/** The awakening group it lets you count as, if any of its tiers does. */
	countsAs?: GraftRow['countsAs'];
	href: string;
	rows: GraftRow[];
	/** "I–IV", "II and IV", "0" */
	tiers: string;
}

export interface GraftData {
	/** Every row, by tier and then A to Z, as in Grafts at a Glance. */
	rows: GraftRow[];
	families: GraftFamily[];
	tiers: { tier: number; label: string; count: number }[];
	overviewHref: string;
	rulesHref: string;
	plannerHref: string;
	exhaustHref: string;
	acpHref: string;
	pdaHref: string;
	downtimeHref: string;
}

let cached: Promise<GraftData> | undefined;

/**
 * Loads every graft from src/content/dnd/grafts/. Stops the build if a file's name and tier
 * disagree, a name repeats in a tier, a server graft has no text, a graft has text at one tier but
 * not another, a book graft with no text is sold at two tiers, counts_as isn't an awakening group
 * or is on a Tier 0, cybernetic or symbiote graft, a book graft has page fields
 * (type, donor, needs, attunement) but no text to make the page, "needs" names a graft that
 * doesn't exist, a higher tier costs no more than the one below it, or a graft's page would take
 * the address of a Grafts page (rules, planner).
 */
export function getGrafts(): Promise<GraftData> {
	if (import.meta.env.DEV) return load();
	return (cached ??= load());
}

const tiersText = (tiers: number[]) => {
	const labels = tiers.map(tierLabel);
	if (labels.length === 1) return labels[0];
	const consecutive = tiers.every((t, i) => i === 0 || t === tiers[i - 1] + 1);
	if (consecutive && labels.length > 2) return `${labels[0]}–${labels.at(-1)}`;
	return `${labels.slice(0, -1).join(', ')} and ${labels.at(-1)}`;
};

async function load(): Promise<GraftData> {
	const problems: string[] = [];
	const files = (await getCollection('dndGrafts')).sort((a, b) => a.data.tier - b.data.tier);
	const pages = await getCollection('docs', (p) => p.id.startsWith('dnd/grafts'));
	const groupNames = (await getCollection('dndAwakeningGroups')).map((e) => ({ name: e.data.name, everyone: e.data.everyone ?? false }));
	const reserved = new Set(pages.map((p) => p.id.slice('dnd/grafts/'.length)).filter(Boolean));
	const rows: GraftRow[] = [];
	const named: { name: string; where: string }[] = [];
	const needs = new Map<GraftRow, { name: string; where: string }>();

	for (const file of files) {
		const where = file.filePath ?? `src/content/dnd/grafts/${file.id}.yaml`;
		if (file.id !== `tier-${file.data.tier}`) {
			problems.push(`${where} says "tier: ${file.data.tier}", but its name says otherwise. Name it tier-${file.data.tier}.yaml.`);
		}
		const tier = file.data.tier;
		problems.push(
			...findDuplicates(
				file.data.grafts.map((g) => ({ name: g.name, where: `${where} (${g.name})` })),
				'graft',
				'Two grafts at the same tier would share a row.',
			),
		);
		for (const g of file.data.grafts) {
			const at = `${where} (${g.name})`;
			const own = g.book === 'HB';
			if (own && !g.text) problems.push(`${at} is the server's own (book: HB) but has no text.`);
			for (const field of ['type', 'donor', 'needs', 'attunement', 'counts_as'] as const) {
				if (!own && !g.text && g[field]) {
					problems.push(`${at} has "${field}", which only shows on a graft's page, but no text to make the page. Add its text, or drop "${field}".`);
				}
			}
			if (!own && !g.text) named.push({ name: g.name, where: at });
			const row: GraftRow = {
				name: g.name.replace(/'/g, '’'),
				tier,
				label: tierLabel(tier),
				slot: g.slot,
				areas: AREAS.filter((a) => a.words.test(g.slot)).map((a) => a.key),
				price: g.price,
				priceNote: g.price_note,
				installer: g.installer.replace("'", '’'),
				self: g.self ?? false,
				book: g.book,
				tags: g.tags,
				effect: g.effect,
				stackable: /\bStackable\.$/.test(g.effect),
				type: g.type,
				donor: g.donor,
				symbiote: g.installer === 'Itself',
				attunement: g.attunement,
				text: g.text,
				anchor: `tier-${tierLabel(tier).toLowerCase()}`,
				key: `${slugify(g.name)}.${tier}`,
			};
			if (row.areas.length === 0) problems.push(`${at}: the slot "${g.slot}" names no part of the body the site knows.`);
			if (g.counts_as) {
				// The user's rules: only grafts that take a loadout slot (Tier I and up), and never a cybernetic graft or a symbiote.
				const group = groupNames.find((n) => slugify(n.name) === slugify(g.counts_as!));
				if (!group || group.everyone) problems.push(`${at} counts as "${g.counts_as}", which isn't an awakening group in src/content/dnd/awakening-groups.yaml (General can't be one).`);
				else if (tier === 0) problems.push(`${at} counts as ${group.name}, but a Tier 0 graft takes no loadout slot, so it can't open a group.`);
				else if (g.installer === "Tinker's tools" || g.installer === 'Itself')
					problems.push(`${at} counts as ${group.name}, but cybernetic grafts (tinker's tools) and symbiotes never count as a group.`);
				else {
					const key = slugify(group.name);
					row.countsAs = { key, name: group.name, href: withBase(`dnd/awakenings/#group-${key}`) };
				}
			}
			if (g.needs) needs.set(row, { name: g.needs, where: at });
			rows.push(row);
		}
	}
	problems.push(
		...findDuplicates(
			named,
			'book graft with no text',
			'A book graft with no page is sold at one tier; the planner tells those apart by name. Give it text to make one page with a tab per tier.',
		),
	);
	// A graft's tiers are all on its page, so a name with text at one tier needs it at every tier.
	for (const row of rows) {
		if (!row.text && rows.some((r) => r.text && slugify(r.name) === slugify(row.name))) {
			problems.push(`${row.name} has text at another tier but none at Tier ${row.label}. Every tier on a graft's page needs its text.`);
		}
	}

	// Grafts with text (all the server's own, and book grafts given text): one page per name.
	const families: GraftFamily[] = [];
	for (const row of rows) {
		if (!row.text) continue;
		const slug = slugify(row.name);
		let family = families.find((f) => f.slug === slug);
		if (family && family.book !== row.book) {
			problems.push(`${row.name} is both ${family.book} and ${row.book}. A graft's page is one graft; rename one of them.`);
			continue;
		}
		if (!family) {
			family = { name: row.name, slug, book: row.book, href: withBase(`dnd/grafts/${slug}/`), rows: [], tiers: '' };
			families.push(family);
			if (reserved.has(slug)) {
				problems.push(`The graft "${row.name}" would have the same address as the page src/content/docs/dnd/grafts/${slug}.mdx. Rename one.`);
			}
		}
		row.below = family.rows.at(-1);
		row.family = family;
		if (row.countsAs) {
			if (family.countsAs && family.countsAs.key !== row.countsAs.key)
				problems.push(`${row.name} counts as ${family.countsAs.name} at one tier and ${row.countsAs.name} at another. Pick one.`);
			family.countsAs ??= row.countsAs;
		}
		row.href = `${family.href}#${row.anchor}`;
		if (row.below && row.price <= row.below.price) {
			problems.push(
				`${row.name} costs ${row.price} PdA at Tier ${row.label}, no more than at Tier ${row.below.label} (${row.below.price} PdA). Moving up a tier costs the difference, so each tier must cost more.`,
			);
		}
		family.rows.push(row);
	}
	families.sort((a, b) => a.name.localeCompare(b.name, 'en'));
	for (const f of families) f.tiers = tiersText(f.rows.map((r) => r.tier));

	for (const [row, need] of needs) {
		const family = families.find((f) => slugify(f.name) === slugify(need.name));
		if (!family) problems.push(`${need.where} needs "${need.name}", but no graft with a page has that name.`);
		else row.needs = family;
	}

	failOnProblems('the grafts (src/content/dnd/grafts/)', problems);

	return {
		rows,
		families,
		tiers: TIER_LABELS.map((label, tier) => ({ tier, label, count: rows.filter((r) => r.tier === tier).length })),
		overviewHref: withBase('dnd/grafts/'),
		rulesHref: withBase('dnd/grafts/rules/'),
		plannerHref: withBase('dnd/grafts/planner/'),
		exhaustHref: withBase('dnd/exhaust-and-stress/#exhaust'),
		acpHref: withBase('dnd/checkpoints-and-downtime/#adventure-checkpoints-acp'),
		pdaHref: withBase('dnd/checkpoints-and-downtime/#soul-stones-pda'),
		downtimeHref: withBase('dnd/checkpoints-and-downtime/#downtime-dt'),
	};
}

/** "28 PdA", "4 PdA or 100 gp" */
export const priceText = (row: GraftRow) => `${row.price} PdA${row.priceNote ? ` ${row.priceNote}` : ''}`;

/** "Graft (hands), 45 PdA", the brew's line under a graft's name. */
export function typeLine(row: GraftRow): string {
	const notes = [row.needs ? 'requires a datajack' : '', row.attunement ? 'optional attunement' : '', row.self ? 'can be self-installed' : '']
		.filter(Boolean)
		.join('; ');
	return `Graft (${row.type ?? row.slot.toLowerCase()}), ${priceText(row)}${notes ? ` (${notes})` : ''}`;
}

/* ---------------------------------------------------------------------------------------------
 * A graft's text as HTML, with what changed since the tier below marked.
 * ------------------------------------------------------------------------------------------- */

type BlockKind = 'p' | 'ul' | 'ol';
interface Block {
	kind: BlockKind;
	text: string;
}

/** Paragraphs and list items, one block each. */
function blocks(text: string): Block[] {
	const out: Block[] = [];
	for (const chunk of text.trim().split(/\n\s*\n/)) {
		let para: string[] = [];
		const flush = () => {
			if (para.length) out.push({ kind: 'p', text: para.join(' ') });
			para = [];
		};
		for (const line of chunk.split('\n').map((l) => l.trim()).filter(Boolean)) {
			const ul = /^- (.*)$/.exec(line);
			const ol = /^\d+\. (.*)$/.exec(line);
			if (ul || ol) {
				flush();
				out.push({ kind: ul ? 'ul' : 'ol', text: (ul ?? ol)![1] });
			} else para.push(line);
		}
		flush();
	}
	return out;
}

/** The longest common subsequence of two lists, as pairs of positions. */
function lcs<T>(a: T[], b: T[], same: (x: T, y: T) => boolean): [number, number][] {
	const n = a.length;
	const m = b.length;
	const table = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
	for (let i = n - 1; i >= 0; i--)
		for (let j = m - 1; j >= 0; j--)
			table[i][j] = same(a[i], b[j]) ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
	const pairs: [number, number][] = [];
	let i = 0;
	let j = 0;
	while (i < n && j < m) {
		if (same(a[i], b[j])) {
			pairs.push([i, j]);
			i++;
			j++;
		} else if (table[i + 1][j] >= table[i][j + 1]) i++;
		else j++;
	}
	return pairs;
}

const words = (s: string) => s.match(/\S+\s*/g) ?? [];
/** Words count as the same if they only differ in the punctuation around them ("light" and "light,"). */
const bare = (w: string) => w.trim().replace(/^[^\w+]+|[^\w%]+$/g, '');
const sameWord = (x: string, y: string) => bare(x) === bare(y);
const similarity = (a: string, b: string) => {
	const x = words(a);
	const y = words(b);
	return (2 * lcs(x, y, sameWord).length) / (x.length + y.length || 1);
};

// Marks put in the raw text before it becomes HTML: added words, then removed ones.
const INS = '\u0001';
const INS_END = '\u0002';
const DEL = '\u0003';
const DEL_END = '\u0004';
const BR = '\u0005';

/** The new text with the words added since `old` and the words dropped from it marked. */
function markWords(old: string, now: string): string {
	const a = words(old);
	const b = words(now);
	const pairs = lcs(a, b, sameWord);
	let out = '';
	let i = 0;
	let j = 0;
	const removed = (to: number) => {
		// Dropped words lose their * marks, so they can't pair with the ones in the new text.
		const gone = a.slice(i, to).join('').replace(/\*/g, '').trimEnd();
		if (gone) out += `${out && !/\s$/.test(out) ? ' ' : ''}${DEL}${gone}${DEL_END} `;
		i = to;
	};
	const added = (to: number) => {
		if (j < to) {
			const run = b.slice(j, to).join('');
			const space = run.slice(run.trimEnd().length);
			out += `${INS}${run.trimEnd()}${INS_END}${space}`;
		}
		j = to;
	};
	for (const [ai, bj] of pairs) {
		removed(ai);
		added(bj);
		out += b[bj];
		i = ai + 1;
		j = bj + 1;
	}
	removed(a.length);
	added(b.length);
	return out.trimEnd();
}

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** One block's text as HTML: links, curly quotes, ***bold italics***, **bold**, *italics*, <br>. */
function inline(text: string): string {
	return escape(text.replace(/<br>/g, BR))
		.replace(/\[([^\]]+)\]\((\/[^)\s]+)\)/g, (_, label, href) => `<a href="${withBase(href.replace(/^\//, ''))}">${label}</a>`)
		.replace(/(^|[\s(\[—\u0001-\u0005])"/g, '$1“')
		.replace(/"(?![^<]*>)/g, '”')
		.replace(/'(?![^<]*>)/g, '’')
		.replace(/\*\*\*([^*]+)\*\*\*/g, '<em><strong>$1</strong></em>')
		.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
		.replace(/\*([^*]+)\*/g, '<em>$1</em>')
		.replace(new RegExp(BR, 'g'), '<br>');
}

/** Turns the marks into <ins>/<del>, closing and reopening them around tags so they nest. */
function marksToTags(html: string): string {
	let open: 'ins' | 'del' | null = null;
	return html
		.split(/(<[^>]+>)/)
		.map((piece) => {
			if (piece.startsWith('<')) return open ? `</${open}>${piece}<${open}>` : piece;
			let out = '';
			for (const ch of piece) {
				if (ch === INS || ch === DEL) {
					open = ch === INS ? 'ins' : 'del';
					out += `<${open}>`;
				} else if (ch === INS_END || ch === DEL_END) {
					out += `</${open}>`;
					open = null;
				} else out += ch;
			}
			return out;
		})
		.join('')
		.replace(/<(ins|del)><\/\1>/g, '');
}

/** Links the first mention of each condition, never inside a link or removed words. */
function linkConditions(html: string, linked: Set<string>, es: boolean): string {
	let inLink = false;
	let inDel = false;
	return html
		.split(/(<[^>]+>)/)
		.map((piece) => {
			if (piece.startsWith('<')) {
				if (/^<a[\s>]/.test(piece)) inLink = true;
				else if (piece === '</a>') inLink = false;
				else if (piece === '<del>') inDel = true;
				else if (piece === '</del>') inDel = false;
				return piece;
			}
			if (inLink || inDel || !piece) return piece;
			return splitConditions(piece, linked, undefined, es ? CONDITION_WORDS_ES : undefined)
				.map((part: string | { word: string; anchor: string }) =>
					typeof part === 'string'
						? part
						: `<a class="ab-cond" href="${withBase(`dnd/conditions/#${part.anchor}`)}">${part.word}</a>`,
				)
				.join('');
		})
		.join('');
}

export interface GraftChanges {
	/** Blocks that are new or changed since the tier below. */
	changed: number;
}

/**
 * A graft's text as HTML. With `below` (the same graft's text at the tier below), every paragraph
 * or list item that's new gets class "ab-new", one that changed gets "ab-changed" with its added
 * words in <ins> and dropped words in <del>, and a paragraph that's gone comes back as a
 * struck-out "ab-gone" one where it was. The page shows or hides the marks.
 */
export function graftHtml(text: string, below?: string, es = false): { html: string; changed: number } {
	const now = blocks(text);
	const old = below ? blocks(below) : [];
	type Out = { kind: BlockKind; cls?: 'ab-new' | 'ab-changed' | 'ab-gone'; raw: string };
	const out: Out[] = [];
	let changed = 0;

	if (!below) {
		for (const b of now) out.push({ kind: b.kind, raw: b.text });
	} else {
		const pairs = lcs(old, now, (x, y) => x.kind === y.kind && x.text === y.text);
		const kept = new Map(pairs.map(([o, n]) => [n, o]));
		const usedOld = new Set(pairs.map(([o]) => o));
		// For each block that isn't kept as is, the most similar old block left over (if close enough).
		const partner = new Map<number, number>();
		now.forEach((b, n) => {
			if (kept.has(n)) return;
			let best = -1;
			let score = 0.5;
			old.forEach((o, i) => {
				if (usedOld.has(i) || o.kind !== b.kind) return;
				const s = similarity(o.text, b.text);
				if (s >= score) {
					score = s;
					best = i;
				}
			});
			if (best >= 0) {
				partner.set(n, best);
				usedOld.add(best);
			}
		});
		// Old blocks with no place in the new text are shown struck out after the block before them.
		const goneAfter = new Map<number, Block[]>();
		old.forEach((o, i) => {
			if (usedOld.has(i)) return;
			const before = pairs.filter(([oi]) => oi < i).at(-1);
			const at = before ? before[1] : -1;
			goneAfter.set(at, [...(goneAfter.get(at) ?? []), o]);
		});
		const gone = (at: number) => {
			for (const g of goneAfter.get(at) ?? []) {
				out.push({ kind: g.kind, cls: 'ab-gone', raw: `${DEL}${g.text}${DEL_END}` });
				changed++;
			}
		};
		gone(-1);
		now.forEach((b, n) => {
			if (kept.has(n)) out.push({ kind: b.kind, raw: b.text });
			else if (partner.has(n)) {
				out.push({ kind: b.kind, cls: 'ab-changed', raw: markWords(old[partner.get(n)!].text, b.text) });
				changed++;
			} else {
				out.push({ kind: b.kind, cls: 'ab-new', raw: b.text });
				changed++;
			}
			gone(n);
		});
	}

	const linked = new Set<string>();
	let html = '';
	let list: BlockKind | null = null;
	for (const b of out) {
		if (list && b.kind !== list) {
			html += `</${list}>`;
			list = null;
		}
		if (b.kind !== 'p' && !list) {
			html += `<${b.kind}>`;
			list = b.kind;
		}
		const tag = b.kind === 'p' ? 'p' : 'li';
		const body = linkConditions(marksToTags(inline(b.raw)), linked, es);
		html += `<${tag}${b.cls ? ` class="${b.cls}"` : ''}>${body}</${tag}>`;
	}
	if (list) html += `</${list}>`;
	return { html, changed };
}

/** A single line (an effect or a note) as HTML: curly quotes and *italics*. */
export function graftInline(text: string): string {
	return marksToTags(inline(text));
}
