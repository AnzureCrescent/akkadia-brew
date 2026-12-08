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
 * so the overview's Features by Level table and the strip at the top of the page follow the page.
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

const FEATURE_LINE =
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
		if (m[2] !== page.data.title) {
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
		pages.map(async (p) => ({
			name: p.data.title,
			summary: p.data.subclass!.summary,
			href: `/${p.id}/`,
			features: await featuresOf(p),
		})),
	);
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
