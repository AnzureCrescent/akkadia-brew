import { getCollection, type CollectionEntry } from 'astro:content';
import { CONDITION_WORDS, CONDITION_WORDS_ES } from '../condition-links.mjs';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';
import { withBase } from '../url';

export interface Condition {
	name: string;
	/** Its anchor on /dnd/conditions/, the same as its file name: "the-upper-hand". */
	anchor: string;
	group: 'Server' | 'Core';
	href: string;
	entry: CollectionEntry<'dndConditions'>;
}

export const CONDITIONS_PAGE = 'dnd/conditions/';

let cached: Promise<Condition[]> | undefined;

/**
 * Every condition, Server ones first (by `order`), then Core ones A to Z.
 * Stops the build if a file name doesn't match its name, two conditions share a name, or a word the
 * site links automatically (src/lib/condition-links.mjs) points at a condition that doesn't exist.
 */
export function getConditions(): Promise<Condition[]> {
	if (import.meta.env.DEV) return load();
	return (cached ??= load());
}

async function load(): Promise<Condition[]> {
	const problems: string[] = [];
	const entries = await getCollection('dndConditions');
	const conditions = entries.map((entry) => {
		const anchor = slugify(entry.data.name);
		if (entry.id !== anchor) {
			problems.push(`${entry.filePath ?? entry.id}: a condition called "${entry.data.name}" should be in ${anchor}.md.`);
		}
		return { name: entry.data.name, anchor, group: entry.data.group, href: withBase(`${CONDITIONS_PAGE}#${anchor}`), entry };
	});
	problems.push(
		...findDuplicates(
			conditions.map((c) => ({ name: c.name, where: c.entry.filePath ?? c.entry.id })),
			'condition',
			'Each condition has its own heading on the Conditions page.',
		),
	);
	for (const [re, anchor] of [...CONDITION_WORDS, ...CONDITION_WORDS_ES]) {
		if (!conditions.some((c) => c.anchor === anchor)) {
			problems.push(`src/lib/condition-links.mjs links ${re} to "${anchor}", but there is no src/content/dnd/conditions/${anchor}.md.`);
		}
	}
	failOnProblems('the conditions', problems);
	const rank = (c: Condition) => (c.group === 'Server' ? 0 : 1);
	return conditions.sort(
		(a, b) => rank(a) - rank(b) || (a.entry.data.order ?? 99) - (b.entry.data.order ?? 99) || a.name.localeCompare(b.name),
	);
}
