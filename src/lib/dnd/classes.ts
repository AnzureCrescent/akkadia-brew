import { getCollection, render, type CollectionEntry } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';
import { ordinal } from './feats';

/**
 * Class pages: the subclasses of a class (read from their own pages) and an infusions page's finder.
 *
 * A subclass page has `subclass: { class, summary }` in its frontmatter. Its features are its
 * ## headings followed by a line like
 *   *3rd-level Bombardier feature*
 *   *9th-level Bombardier feature (10th level for the Alternate Artificer)*
 * so the overview's Features by Level table follows the page. The name in the line can be the page
 * title, its last words or its first words: "*3rd-level Banshee feature*" on the page "Path of the
 * Banshee", "*3rd-level Rider feature*" on the page "Rider Practice". A warlock patron's line adds
 * "Patron", as the brews write it: "*1st-level Archseed Patron feature*" on the page "The Archseed".
 */

type Page = CollectionEntry<'docs'>;
type Heading = { depth: number; slug: string; text: string };

export interface Feature {
	name: string;
	/** The heading's anchor on its page. */
	slug: string;
	level: number;
	/** Another version of the class that gets it at a different level, e.g. { level: 10, who: 'Alternate Artificer' }. */
	alt?: { level: number; who: string };
}

export interface Subclass {
	name: string;
	summary: string;
	/** Its page, starting with /: "/dnd/classes/artificer/bombardier/". */
	href: string;
	features: Feature[];
}

export const FEATURE_LINE =
	/^\*(\d+)(?:st|nd|rd|th)-level (.+?) feature(?: \((\d+)(?:st|nd|rd|th) level for the (.+?)\))?\*\s*$/;

const fileOf = (p: Page) => p.filePath ?? `src/content/docs/${p.id}.mdx`;
const byOrder = (a: Page, b: Page) =>
	(a.data.sidebar.order ?? 0) - (b.data.sidebar.order ?? 0) || a.data.title.localeCompare(b.data.title);

/** The ## headings of a page's source, each with the first line of text under it. */
function sections(body: string): { heading: string; first: string }[] {
	const lines = body.split(/\r?\n/);
	const out: { heading: string; first: string }[] = [];
	lines.forEach((line, i) => {
		const m = /^## (.+?)\s*$/.exec(line);
		if (!m) return;
		const first = lines.slice(i + 1).find((l) => l.trim() !== '') ?? '';
		out.push({ heading: m[1], first: first.trim() });
	});
	return out;
}

/**
 * A subclass page's features, in page order. On the page itself, pass its headings
 * (Astro.locals.starlightRoute.headings); otherwise they're read by rendering the page.
 */
export async function featuresOf(page: Page, pageHeadings?: Heading[]): Promise<Feature[]> {
	const problems: string[] = [];
	const headings = pageHeadings ?? (await render(page)).headings;
	const features: Feature[] = [];
	for (const s of sections(page.body ?? '')) {
		const m = FEATURE_LINE.exec(s.first);
		if (!m) continue;
		const title = page.data.title;
		const name = m[2].replace(/ Patron$/, '');
		if (name !== title && !title.endsWith(` ${name}`) && !title.startsWith(`${name} `)) {
			problems.push(
				`The feature "${s.heading}" says it's a ${m[2]} feature, but the page is ${page.data.title}. ` +
					`Its line should read *${ordinal(Number(m[1]))}-level ${page.data.title} feature*.`,
			);
		}
		const heading = headings.find((h) => h.depth === 2 && slugify(h.text) === slugify(s.heading));
		if (!heading) {
			problems.push(`Couldn't find the heading "${s.heading}" on the page.`);
			continue;
		}
		features.push({
			name: heading.text,
			slug: heading.slug,
			level: Number(m[1]),
			alt: m[3] ? { level: Number(m[3]), who: m[4] } : undefined,
		});
	}
	if (features.length === 0) {
		problems.push(
			`This page is marked as a subclass, but none of its ## headings is followed by a line like *3rd-level ${page.data.title} feature*.`,
		);
	}
	failOnProblems(fileOf(page), problems);
	return features;
}

/** Every subclass of a class, in sidebar order. */
export async function getSubclasses(className: string): Promise<Subclass[]> {
	const pages = (await getCollection('docs', (p) => p.data.subclass?.class === className)).sort(byOrder);
	failOnProblems(
		`the ${className} subclass pages`,
		findDuplicates(
			pages.map((p) => ({ name: p.data.title, where: fileOf(p) })),
			'subclass',
			'Each subclass gets one page.',
		),
	);
	return Promise.all(
		pages.map(async (p) => {
			const features = await featuresOf(p);
			// Levels where a feature gives more without a heading of its own (subclass.also).
			const problems: string[] = [];
			for (const a of p.data.subclass!.also ?? []) {
				const f = features.find((x) => slugify(x.name) === slugify(a.feature));
				if (!f) {
					problems.push(`subclass.also names "${a.feature}", which isn't one of this page's features.`);
					continue;
				}
				features.push({ name: a.label ?? f.name, slug: f.slug, level: a.level, alt: a.alt });
			}
			failOnProblems(fileOf(p), problems);
			return { name: p.data.title, summary: p.data.subclass!.summary, href: `/${p.id}/`, features };
		}),
	);
}

export interface BeastGrowth {
	/** The feature that gives it, e.g. "Fury of the Wilds", and its heading's anchor. */
	feature: string;
	slug: string;
	level: number;
	/** The feature's text that every beast gets, then the paragraph for this beast without its name. */
	common: string[];
	own: string;
}

/**
 * What a companion gains at higher levels, read from the subclass page: every feature with a
 * paragraph that starts with the companion's name in bold italics, like
 *   ***Fierce Beast.*** The beast gains a bonus to the damage...
 * The feature's other paragraphs (except a lead-in ending in ":") are the part every companion gets.
 */
export function beastGrowth(page: Page, beast: string): BeastGrowth[] {
	const lines = (page.body ?? '').split(/\r?\n/);
	const out: BeastGrowth[] = [];
	let i = 0;
	while (i < lines.length) {
		const h = /^## (.+?)\s*$/.exec(lines[i]);
		if (!h) {
			i++;
			continue;
		}
		let end = i + 1;
		while (end < lines.length && !/^#{1,2} /.test(lines[end])) end++;
		const paras = lines
			.slice(i + 1, end)
			.join('\n')
			.split(/\n\s*\n/)
			.map((p) => p.trim().replace(/\s*\n\s*/g, ' '))
			.filter(Boolean);
		const line = paras[0] && FEATURE_LINE.exec(paras[0]);
		const lead = `***${beast}.***`;
		const own = paras.find((p) => p.startsWith(lead));
		if (line && own) {
			const named = /^\*\*\*[^*]+\.\*\*\*/;
			const first = paras.findIndex((p) => named.test(p));
			out.push({
				feature: h[1],
				slug: slugify(h[1]),
				level: Number(line[1]),
				common: paras.slice(1, first).filter((p) => !p.endsWith(':')),
				own: own.slice(lead.length).trim(),
			});
		}
		i = end;
	}
	if (out.length === 0) {
		failOnProblems(fileOf(page), [
			`No feature on this page has a paragraph starting with ***${beast}.***, so its "At higher levels" box would be empty. Check the name.`,
		]);
	}
	return out;
}

export interface Infusion {
	name: string;
	anchor: string;
	level: number;
	/** As its *Item:* line says, without "(requires attunement)": "A piton". */
	item: string;
	attunement: boolean;
	kind: string;
	effect: string;
}

const LEVEL_HEADING = /^(\d+)(?:st|nd|rd|th)-Level Infusions$/;
const ITEM_LINE = /\*Item: (.+?)\*\s*$/;
const ATTUNE = /\s*\(requires attunement\)$/;

/**
 * The infusions on an infusions page, in page order: its `infusions:` frontmatter, plus the level
 * (from the ## heading above each infusion) and the item (from its *Item:* line).
 */
export function infusionsOf(
	page: Page,
	headings: Heading[],
): Infusion[] {
	const problems: string[] = [];
	const lines = (page.body ?? '').split(/\r?\n/);
	const found: { name: string; level?: number; item?: string }[] = [];
	let level: number | undefined;
	for (const line of lines) {
		const h2 = /^## (.+?)\s*$/.exec(line);
		if (h2) {
			const m = LEVEL_HEADING.exec(h2[1]);
			level = m ? Number(m[1]) : undefined;
			continue;
		}
		const h3 = /^### (.+?)\s*$/.exec(line);
		if (h3) {
			if (level !== undefined) found.push({ name: h3[1], level });
			continue;
		}
		const item = ITEM_LINE.exec(line);
		const current = found.at(-1);
		if (item && current && current.item === undefined) current.item = item[1];
	}

	const listed = page.data.infusions ?? [];
	problems.push(
		...findDuplicates(
			listed.map((i) => ({ name: i.name, where: `infusions: in the frontmatter (${i.name})` })),
			'infusion',
			'Each infusion gets one line.',
		),
	);
	const infusions: Infusion[] = [];
	for (const f of found) {
		const data = listed.find((i) => slugify(i.name) === slugify(f.name));
		if (!data) {
			problems.push(`"${f.name}" has a heading but no line in infusions: at the top of the page, so the finder can't show it.`);
			continue;
		}
		if (!f.item) {
			problems.push(`"${f.name}" has no *Item: ...* line under its heading.`);
			continue;
		}
		const heading = headings.find((h) => h.depth === 3 && slugify(h.text) === slugify(f.name));
		infusions.push({
			name: heading?.text ?? f.name,
			anchor: heading?.slug ?? slugify(f.name),
			level: f.level!,
			item: f.item.replace(ATTUNE, ''),
			attunement: ATTUNE.test(f.item),
			kind: data.kind,
			effect: data.effect,
		});
	}
	for (const i of listed) {
		if (!found.some((f) => slugify(f.name) === slugify(i.name))) {
			problems.push(
				`"${i.name}" is in infusions: at the top of the page, but has no ### heading under a "Nth-Level Infusions" heading.`,
			);
		}
	}
	failOnProblems(fileOf(page), problems);
	return infusions;
}
