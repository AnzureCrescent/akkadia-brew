import { getCollection, type CollectionEntry } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { withBase } from '../url';

/** A page in src/content/docs/dnd/races/. */
export type RacePage = CollectionEntry<'docs'>;

export interface RaceData {
	/** New races (pages with `race:`), alphabetical. */
	races: RacePage[];
	/** Subrace pages for official races (pages with `subraces_for:`), alphabetical. */
	official: RacePage[];
}

const fileOf = (p: RacePage) => p.filePath ?? `src/content/docs/${p.id}.mdx`;

let cached: Promise<RaceData> | undefined;

/** The race pages, checked once per build. */
export function getRaces(): Promise<RaceData> {
	cached ??= load();
	return cached;
}

/** Link to a race page. */
export const raceHref = (p: RacePage) => withBase(`${p.id}/`);

async function load(): Promise<RaceData> {
	const pages = (await getCollection('docs', (e) => e.id.startsWith('dnd/races/'))).sort((a, b) =>
		a.data.title.localeCompare(b.data.title, 'en'),
	);
	const races = pages.filter((p) => p.data.race);
	const official = pages.filter((p) => p.data.subraces_for);

	const problems: string[] = [
		...findDuplicates(
			[...races, ...official].map((p) => ({ name: p.data.title, where: fileOf(p) })),
			'race page',
			'Each race gets one page.',
		),
		...findDuplicates(
			official.map((p) => ({ name: p.data.subraces_for!.race, where: fileOf(p) })),
			'official race',
			'Put all the new subraces for one official race on the same page.',
		),
	];
	for (const p of pages) {
		if (p.data.race && p.data.subraces_for) {
			problems.push(
				`${fileOf(p)} has both race: and subraces_for:. A page is either a new race (race:) or new subraces for an official race (subraces_for:).`,
			);
		}
		problems.push(
			...findDuplicates(
				(p.data.subraces ?? []).map((s) => ({ name: s.name, where: `${fileOf(p)} (subraces:)` })),
				'subrace',
				'Each subrace gets one card.',
			),
		);
	}
	failOnProblems('the race pages', problems);
	return { races, official };
}
