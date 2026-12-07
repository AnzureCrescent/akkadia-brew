import { getCollection, type CollectionEntry } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';
import { withBase } from '../url';

/**
 * Feats from the core rules that a feat here can require (in `requires:`). They aren't on the site,
 * so they show as "core rules" instead of a link. Add a name here if a new feat needs another one.
 */
export const CORE_FEATS = ['Chef'];

/** A feat group: one page in src/content/docs/dnd/feats/ with `feats:` in its frontmatter. */
export interface FeatGroup {
	/** The page's file name and the feats' folder name: "technique". */
	key: string;
	/** Page title: "Technique Feats". */
	title: string;
	/** Sidebar label: "Technique". */
	label: string;
	/** The page description, shown under the title and on the group's card. */
	intro: string;
	href: string;
	order: 'alphabetical' | 'by level';
	feats: Feat[];
}

/** A feat a prerequisite names: one on the site, or one from the core rules. */
export interface FeatRef {
	name: string;
	feat?: Feat;
}

export interface Feat {
	id: string;
	name: string;
	anchor: string;
	href: string;
	group: FeatGroup;
	prerequisite?: string;
	/** For the finder table: the brew's short version, or the full one. */
	shortPrerequisite?: string;
	/** The character level the prerequisite asks for, if any. */
	level?: number;
	asi?: string;
	summary: string;
	requires: FeatRef[];
	/** Feats that name this one in their prerequisite. */
	leadsTo: Feat[];
	entry: CollectionEntry<'dndFeats'>;
}

export interface FeatData {
	groups: FeatGroup[];
	feats: Feat[];
}

let cached: Promise<FeatData> | undefined;

/** Every feat and group, checked once per build (every time in `npm run dev`). */
export function getFeats(): Promise<FeatData> {
	if (import.meta.env.DEV) return load();
	return (cached ??= load());
}

/** "4th level and proficiency in Athletics" -> 4; "4th-level investigator" -> 4. */
export function levelOf(prerequisite?: string): number | undefined {
	const m = prerequisite?.match(/\b(\d+)(?:st|nd|rd|th)[ -]level\b/i);
	return m ? Number(m[1]) : undefined;
}

/** 4 -> "4th". */
export function ordinal(n: number): string {
	const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
	return `${n}${s}`;
}

/** The prerequisite split into plain text and the feats it names, so those can be linked. */
export type PrerequisitePart = { text: string; ref?: FeatRef };
export function prerequisiteParts(feat: Feat): PrerequisitePart[] {
	let parts: PrerequisitePart[] = [{ text: feat.prerequisite ?? '' }];
	// Longest names first, so "Pastry Chef" is found before "Chef" could be.
	for (const ref of [...feat.requires].sort((a, b) => b.name.length - a.name.length)) {
		parts = parts.flatMap((p) => {
			const i = p.ref ? -1 : p.text.indexOf(ref.name);
			if (i < 0) return [p];
			return [
				{ text: p.text.slice(0, i) },
				{ text: ref.name, ref },
				{ text: p.text.slice(i + ref.name.length) },
			].filter((x) => x.text);
		});
	}
	return parts;
}

/** Turns *italics* in a summary into HTML; everything else is shown as written. */
export function inlineMarkdown(text: string): string {
	const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
	return escaped.replace(/\*([^*]+)\*/g, '<em>$1</em>');
}

const fileOf = (e: CollectionEntry<'dndFeats'>) => e.filePath ?? `src/content/dnd/feats/${e.id}.md`;

async function load(): Promise<FeatData> {
	const problems: string[] = [];
	const pages = (await getCollection('docs', (p) => p.id.startsWith('dnd/feats/') && Boolean(p.data.feats))).sort(
		(a, b) => (a.data.sidebar.order ?? 0) - (b.data.sidebar.order ?? 0) || a.data.title.localeCompare(b.data.title),
	);
	const groups: FeatGroup[] = pages.map((p) => {
		const key = p.id.slice('dnd/feats/'.length);
		if (!p.data.description) {
			problems.push(
				`${p.filePath ?? p.id} has no description:. It's the line under the page title and on the group's card on the Feats overview.`,
			);
		}
		return {
			key,
			title: p.data.title,
			label: p.data.sidebar.label ?? p.data.title,
			intro: p.data.description ?? '',
			href: withBase(`dnd/feats/${key}/`),
			order: p.data.feats!.order,
			feats: [],
		};
	});
	const groupByKey = new Map(groups.map((g) => [g.key, g]));

	const entries = await getCollection('dndFeats');
	const feats: Feat[] = [];
	for (const entry of entries) {
		const d = entry.data;
		const folder = entry.id.includes('/') ? entry.id.split('/')[0] : '';
		const group = groupByKey.get(folder);
		if (!group) {
			problems.push(
				folder
					? `${fileOf(entry)} is in the folder "${folder}", but there's no group page src/content/docs/dnd/feats/${folder}.mdx with feats: in its frontmatter.\n    Move the file into one of these folders: ${groups.map((g) => g.key).join(', ')}.`
					: `${fileOf(entry)} isn't in a group folder. Move it into one of: ${groups.map((g) => g.key).join(', ')}.`,
			);
			continue;
		}
		const level = levelOf(d.prerequisite);
		if (d.prerequisite && /\blevel\b/i.test(d.prerequisite) && level === undefined) {
			problems.push(
				`Can't read the level in "${d.prerequisite}" (${fileOf(entry)}). Write it like "4th level" so the finder's level filter works.`,
			);
		}
		const anchor = slugify(d.name);
		const feat: Feat = {
			id: entry.id,
			name: d.name,
			anchor,
			href: withBase(`dnd/feats/${group.key}/#${anchor}`),
			group,
			prerequisite: d.prerequisite,
			shortPrerequisite: d.short_prerequisite ?? d.prerequisite,
			level,
			asi: d.asi,
			summary: d.summary,
			requires: [],
			leadsTo: [],
			entry,
		};
		feats.push(feat);
		group.feats.push(feat);
	}

	problems.push(
		...findDuplicates(
			feats.map((f) => ({ name: f.name, where: fileOf(f.entry) })),
			'feat',
			'Each feat gets its own place on its group page.',
		),
	);

	const byKey = new Map(feats.map((f) => [slugify(f.name), f]));
	const core = new Set(CORE_FEATS.map(slugify));
	for (const f of feats) {
		for (const name of f.entry.data.requires ?? []) {
			const target = byKey.get(slugify(name));
			if (!target && !core.has(slugify(name))) {
				problems.push(
					`"${name}" is under requires: in ${fileOf(f.entry)}, but there's no feat with that name.\n    If it's a feat from the core rules, add it to CORE_FEATS in src/lib/dnd/feats.ts.`,
				);
				continue;
			}
			if (!f.prerequisite?.includes(target?.name ?? name)) {
				problems.push(
					`"${name}" is under requires: in ${fileOf(f.entry)}, but the prerequisite doesn't name it, so it can't be linked. Write it in the prerequisite the same way.`,
				);
			}
			f.requires.push({ name: target?.name ?? name, feat: target });
			target?.leadsTo.push(f);
		}
	}

	for (const g of groups) {
		g.feats.sort((a, b) =>
			g.order === 'by level' ? (a.level ?? 0) - (b.level ?? 0) || a.name.localeCompare(b.name) : a.name.localeCompare(b.name),
		);
	}

	failOnProblems('the feats', problems);
	return { groups, feats: groups.flatMap((g) => g.feats) };
}
