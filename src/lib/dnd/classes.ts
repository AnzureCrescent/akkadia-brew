import { getCollection, render, type CollectionEntry } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';
import { ordinal } from './feats';

/**
 * Class pages: the subclasses of a class (read from their own pages). The artificer's infusions are
 * in src/lib/dnd/infusions.ts.
 *
 * A subclass page has `subclass: { class, summary }` in its frontmatter. Its features are its
 * ## headings followed by a line like
 *   *3rd-level Bombardier feature*
 *   *9th-level Bombardier feature (10th level for the Alternate Artificer)*
 * so the overview's Features by Level table follows the page. The name in the line can be the page
 * title, its last words or its first words: "*3rd-level Banshee feature*" on the page "Path of the
 * Banshee", "*3rd-level Rider feature*" on the page "Rider Practice". A warlock patron's line adds
 * "Patron", as the brews write it: "*1st-level Archseed Patron feature*" on the page "The Archseed".
 *
 * A page can hold several subclasses of the same kind (the Elemental Knights' four knights), listed
 * as `subclass.variants`. Each one's lines carry its own name ("*3rd-level Air Knight feature*"),
 * its headings repeat the others' ("## Elemental Secrets" four times), and their anchors start with
 * its key (#air-elemental-secrets; see src/lib/element-headings.mjs).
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
	/** On a page with variants: the key of the one this feature belongs to ("air"). */
	variant?: string;
}

export interface Variant {
	key: string;
	name: string;
	summary: string;
}

export interface Subclass {
	name: string;
	summary: string;
	/** Its page, starting with /: "/dnd/classes/artificer/bombardier/". */
	href: string;
	features: Feature[];
	/** The subclasses a page holds side by side, if more than one (the Elemental Knights). */
	variants?: Variant[];
}

export const FEATURE_LINE =
	/^\*(\d+)(?:st|nd|rd|th)-level (.+?) feature(?: \((\d+)(?:st|nd|rd|th) level for the (.+?)\))?\*\s*$/;

/** The same line on a Spanish page: *Rasgo de Path of the Primeval de nivel 10* */
const FEATURE_LINE_ES = /^\*Rasgo de .+? de nivel (\d+)(?: \(.+\))?\*\s*$/;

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
	const variants = page.data.subclass?.variants ?? [];
	// How many times each heading has come up so far: a page with variants repeats its headings,
	// and the nth "## Elemental Secrets" in the file is the nth one on the page.
	const seen = new Map<string, number>();
	for (const s of sections(page.body ?? '')) {
		const key = slugify(s.heading);
		const nth = seen.get(key) ?? 0;
		seen.set(key, nth + 1);
		const m = FEATURE_LINE.exec(s.first);
		if (!m) continue;
		const title = page.data.title;
		const name = m[2].replace(/ Patron$/, '');
		const variant = variants.find((v) => v.name === name);
		if (variants.length > 0 && !variant) {
			problems.push(
				`The feature "${s.heading}" says it's a ${m[2]} feature, but this page's variants are ${variants.map((v) => v.name).join(', ')}.`,
			);
		} else if (!variant && name !== title && !title.endsWith(` ${name}`) && !title.startsWith(`${name} `)) {
			problems.push(
				`The feature "${s.heading}" says it's a ${m[2]} feature, but the page is ${page.data.title}. ` +
					`Its line should read *${ordinal(Number(m[1]))}-level ${page.data.title} feature*.`,
			);
		}
		const heading = headings.filter((h) => h.depth === 2 && slugify(h.text) === key)[nth];
		if (!heading) {
			problems.push(`Couldn't find the heading "${s.heading}" on the page.`);
			continue;
		}
		if (variant && !heading.slug.startsWith(`${variant.key}-`)) {
			problems.push(
				`The ${variant.name} feature "${s.heading}" isn't inside <div class="ab-knight" data-element="${variant.key}">, so its anchor is #${heading.slug} instead of #${variant.key}-….`,
			);
		}
		features.push({
			name: heading.text,
			slug: heading.slug,
			level: Number(m[1]),
			alt: m[3] ? { level: Number(m[3]), who: m[4] } : undefined,
			variant: variant?.key,
		});
	}
	for (const v of variants) {
		if (!features.some((f) => f.variant === v.key)) {
			problems.push(`subclass.variants names "${v.name}", but no feature line on the page reads *3rd-level ${v.name} feature*.`);
		}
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
	const pages = (await getCollection('docs', (p) => p.data.subclass?.class === className && !p.id.startsWith('es/'))).sort(byOrder);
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
			return { name: p.data.title, summary: p.data.subclass!.summary, href: `/${p.id}/`, features, variants: p.data.subclass!.variants };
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
		const line = paras[0] && (FEATURE_LINE.exec(paras[0]) ?? FEATURE_LINE_ES.exec(paras[0]));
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
