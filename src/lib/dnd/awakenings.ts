import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';
import { withBase } from '../url';
import { inlineMarkdown, levelOf, ordinal } from './feats';
import { getRaces, raceHref } from './races';

/**
 * Awakenings (/dnd/awakenings/): the groups races belong to, from
 * src/content/dnd/awakening-groups.yaml, and each group's awakenings, from
 * src/content/dnd/awakenings.yaml. A subrace ("Elf (Wood)") also belongs to its race's groups.
 * An awakening can require others (requires:, such as Deva's Resolve's Celestial Calling): their
 * names link in its prerequisite, and every awakening in such a chain gets the whole path.
 * An awakening can also be in several groups (group: [Cursed, Outsiders], such as Guardian): any of
 * them is enough, its prerequisite reads "Cursed or Outsiders", and it's sorted under the first.
 */

export const AWAKENINGS_PAGE = 'dnd/awakenings/';

export interface AwakeningGroup {
	key: string;
	name: string;
	/** The id of its row in the Groups table. */
	anchor: string;
	/** Every race is in it (General); races is empty. */
	everyone: boolean;
	races: GroupRace[];
}

/** A race as written in one group's list, with its link when it has a page on the site. */
export interface GroupRace {
	name: string;
	key: string;
	href?: string;
}

/** One entry in the "Your race" search. */
export interface RaceEntry {
	/** "Elf (Wood)". */
	name: string;
	/** slug of the name: "elf-wood". */
	key: string;
	/** The race's own key, for a subrace whose race is listed too ("elf"). */
	baseKey?: string;
	/** Every group it belongs to, its own, its race's and the ones every race is in, in the groups file's order. */
	groups: string[];
}

/** A piece of the prerequisite line: plain text, or an awakening it names (linked to its row). */
export interface PrerequisitePart {
	text: string;
	anchor?: string;
}

/** One awakening in a chain's path. */
export interface PathStep {
	name: string;
	anchor: string;
	/** "8th level", from its prerequisite. */
	level?: string;
}

export interface Awakening {
	name: string;
	anchor: string;
	/** Its first group's key, which it's sorted under. */
	group: string;
	/** Every group it's in (usually one), in the order written. */
	groups: string[];
	/** "Cursed", or "Cursed or Outsiders" for one in several groups. */
	groupName: string;
	/** "General", or "General, 4th level" with a prerequisite of its own. */
	prerequisite: string;
	/** The prerequisite with the awakenings it names marked, for links. */
	prerequisiteParts: PrerequisitePart[];
	/**
	 * For an awakening in a chain (it requires another, or another requires it): the whole chain,
	 * one step per depth from its start (several awakenings at the same depth share a step).
	 */
	path?: PathStep[][];
	/** The group it lets you count as (counts_as:), with its name. */
	countsAs?: { key: string; name: string };
	summaryHtml: string;
	html: string;
}

export interface AwakeningData {
	groups: AwakeningGroup[];
	races: RaceEntry[];
	/** By group, in the groups file's order, then by name. */
	awakenings: Awakening[];
}

/** Headings on the Awakenings page, which an awakening's own id mustn't take. */
const PAGE_IDS = ['find-an-awakening', 'groups'];

const NAME = /^([^()]+?)(?: \(([^()]+)\))?$/;
const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

let cached: Promise<AwakeningData> | undefined;

export function getAwakenings(): Promise<AwakeningData> {
	if (!cached || import.meta.env.DEV) cached = load();
	return cached;
}

async function load(): Promise<AwakeningData> {
	const groupFile = 'src/content/dnd/awakening-groups.yaml';
	const listFile = 'src/content/dnd/awakenings.yaml';
	const problems: string[] = [];

	// Race pages on the site, for links: a new race's page by its title, its subraces by their
	// headings, and an official race (Aasimar) by its subraces page.
	const { races: racePages, official } = await getRaces();
	const pageFor = new Map<string, { href: string; subraces: string[] }>();
	for (const p of racePages)
		pageFor.set(p.data.title, { href: raceHref(p), subraces: (p.data.subraces ?? []).map((s) => s.name) });
	for (const p of official)
		pageFor.set(p.data.subraces_for!.race, { href: raceHref(p), subraces: (p.data.subraces ?? []).map((s) => s.name) });
	const spelled = new Map([...pageFor.keys()].map((t) => [squash(t), t]));

	const entries = (await getCollection('dndAwakeningGroups')).sort((a, b) => Number(a.id) - Number(b.id));
	problems.push(
		...findDuplicates(
			entries.map((e) => ({ name: e.data.name, where: `${groupFile} (${e.data.name})` })),
			'group',
			'Each group is listed once.',
		),
	);

	const groups: AwakeningGroup[] = entries.map((e) => {
		const key = slugify(e.data.name);
		const everyone = e.data.everyone === true;
		if (everyone && e.data.races)
			problems.push(`${e.data.name} (${groupFile}) is for every race, so it can't also list races. Remove one of the two.`);
		if (!everyone && !e.data.races)
			problems.push(`${e.data.name} (${groupFile}) has no races. List them, or write everyone: true.`);
		problems.push(
			...findDuplicates(
				(e.data.races ?? []).map((r) => ({ name: r, where: `${groupFile} (${e.data.name})` })),
				`${e.data.name} race`,
				'Each race is written once per group.',
			),
		);
		const races = (e.data.races ?? []).map((name): GroupRace => {
			const m = NAME.exec(name);
			if (!m) {
				problems.push(`"${name}" in ${e.data.name} (${groupFile}) isn't "Race" or "Race (Subrace)".`);
				return { name, key: slugify(name) };
			}
			const [, base, sub] = m;
			const page = pageFor.get(base);
			const other = spelled.get(squash(base));
			if (!page && other)
				problems.push(`"${name}" in ${e.data.name} (${groupFile}): the site's race page is "${other}". Write it that way so it links.`);
			let href: string | undefined;
			if (page && !sub) href = page.href;
			else if (page && sub && page.subraces.includes(sub)) href = `${page.href}#${slugify(sub)}`;
			return { name, key: slugify(name), href };
		});
		return { key, name: e.data.name, anchor: `group-${key}`, everyone, races };
	});

	// The "Your race" list: every race and subrace written in a group, with all its groups.
	const own = new Map<string, { name: string; base: string; groups: Set<string> }>();
	for (const g of groups)
		for (const r of g.races) {
			const base = NAME.exec(r.name)?.[1] ?? r.name;
			const entry = own.get(r.key) ?? { name: r.name, base, groups: new Set<string>() };
			entry.groups.add(g.key);
			own.set(r.key, entry);
		}
	const order = groups.map((g) => g.key);
	const forEveryone = groups.filter((g) => g.everyone).map((g) => g.key);
	const races: RaceEntry[] = [...own.entries()]
		.map(([key, r]) => {
			const baseKey = slugify(r.base);
			const base = baseKey !== key ? own.get(baseKey) : undefined;
			const all = new Set([...forEveryone, ...r.groups, ...(base?.groups ?? [])]);
			return {
				name: r.name,
				key,
				baseKey: base ? baseKey : undefined,
				groups: order.filter((k) => all.has(k)),
			};
		})
		.sort((a, b) => a.name.localeCompare(b.name, 'en'));

	const list = (await getCollection('dndAwakenings')).sort((a, b) => Number(a.id) - Number(b.id));
	problems.push(
		...findDuplicates(
			list.map((e) => ({ name: e.data.name, where: `${listFile} (${e.data.name})` })),
			'awakening',
			'Each awakening gets its own row, found by its name.',
		),
	);
	const byName = new Map(groups.map((g) => [slugify(g.name), g]));
	const awakenings: Awakening[] = [];
	// What each awakening requires (requires:), by anchor, for the links and the paths below.
	const required = new Map<string, string[]>();
	const known = new Map(list.map((e) => [slugify(e.data.name), e.data.name]));
	for (const e of list) {
		const written = typeof e.data.group === 'string' ? [e.data.group] : e.data.group;
		const its: AwakeningGroup[] = [];
		for (const name of written) {
			const g = byName.get(slugify(name));
			if (!g) problems.push(`${e.data.name} (${listFile}) is in the group "${name}", which isn't in ${groupFile}.`);
			else if (its.includes(g)) problems.push(`${e.data.name} (${listFile}) lists the group ${g.name} twice.`);
			else its.push(g);
		}
		if (its.length !== written.length) continue;
		const all = its.find((x) => x.everyone);
		if (all && its.length > 1)
			problems.push(`${e.data.name} (${listFile}) is in ${all.name}, which every race is in, so it needs no other group.`);
		const g = its[0];
		const groupName = its.map((x) => x.name).join(' or ');
		let countsAs: Awakening['countsAs'];
		if (e.data.counts_as) {
			const c = byName.get(slugify(e.data.counts_as));
			if (!c) problems.push(`${e.data.name} (${listFile}) counts as "${e.data.counts_as}", which isn't a group in ${groupFile}.`);
			else if (c.everyone || (its.length === 1 && c === g))
				problems.push(`${e.data.name} (${listFile}) counts as ${c.name}, which every race that can take it already is.`);
			else countsAs = { key: c.key, name: c.name };
		}
		const anchor = slugify(e.data.name);
		if (PAGE_IDS.includes(anchor) || anchor.startsWith('group-'))
			problems.push(`${e.data.name} (${listFile}) would get the id "${anchor}", which the page already uses. Rename it.`);
		// The awakenings it requires: each must exist and be written in its prerequisite, to be linked.
		const own = e.data.prerequisite ?? '';
		let parts: PrerequisitePart[] = own ? [{ text: own }] : [];
		const needs: string[] = [];
		for (const name of [...(e.data.requires ?? [])].sort((a, b) => b.length - a.length)) {
			const key = slugify(name);
			if (!known.has(key)) {
				problems.push(`"${name}" is under requires: for ${e.data.name} (${listFile}), but there's no awakening with that name.`);
				continue;
			}
			if (key === anchor) {
				problems.push(`${e.data.name} (${listFile}) requires itself.`);
				continue;
			}
			if (!own.includes(name)) {
				problems.push(
					`"${name}" is under requires: for ${e.data.name} (${listFile}), but its prerequisite doesn't name it, so it can't be linked. Write it in the prerequisite the same way.`,
				);
				continue;
			}
			needs.push(key);
			// Longest names first, so a name inside a longer one isn't split out of it.
			parts = parts.flatMap((p) => {
				const i = p.anchor ? -1 : p.text.indexOf(name);
				if (i < 0) return [p];
				return [{ text: p.text.slice(0, i) }, { text: name, anchor: key }, { text: p.text.slice(i + name.length) }].filter(
					(x) => x.text,
				);
			});
		}
		required.set(anchor, needs);
		awakenings.push({
			name: e.data.name,
			anchor,
			group: g.key,
			groups: its.map((x) => x.key),
			groupName,
			prerequisite: [groupName, own].filter(Boolean).join(', '),
			prerequisiteParts: [{ text: own ? `${groupName}, ` : groupName }, ...parts],
			countsAs,
			summaryHtml: inlineMarkdown(e.data.summary),
			html: e.rendered?.html ?? '',
		});
	}
	awakenings.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || a.name.localeCompare(b.name, 'en'));

	// Chains: an awakening's depth is how many awakenings come before it on its longest way back.
	const byAnchor = new Map(awakenings.map((a) => [a.anchor, a]));
	const depth = new Map<string, number>();
	const visiting = new Set<string>();
	const looped = new Set<string>();
	const depthOf = (key: string): number => {
		if (depth.has(key)) return depth.get(key)!;
		if (visiting.has(key)) {
			if (!looped.has(key))
				problems.push(`${byAnchor.get(key)?.name ?? key} (${listFile}) is part of a loop of requires:, so none of them could be taken.`);
			looped.add(key);
			return 0;
		}
		visiting.add(key);
		const d = Math.max(-1, ...(required.get(key) ?? []).map(depthOf)) + 1;
		visiting.delete(key);
		depth.set(key, d);
		return d;
	};
	// The awakenings linked to each other, either way, make one chain.
	const linked = new Map<string, Set<string>>();
	for (const [key, needs] of required)
		for (const n of needs) {
			if (!linked.has(key)) linked.set(key, new Set());
			if (!linked.has(n)) linked.set(n, new Set());
			linked.get(key)!.add(n);
			linked.get(n)!.add(key);
		}
	const seen = new Set<string>();
	for (const start of linked.keys()) {
		if (seen.has(start)) continue;
		const chain: string[] = [];
		const todo = [start];
		while (todo.length) {
			const k = todo.pop()!;
			if (seen.has(k)) continue;
			seen.add(k);
			chain.push(k);
			todo.push(...linked.get(k)!);
		}
		const steps: PathStep[][] = [];
		for (const k of chain) {
			const a = byAnchor.get(k);
			if (!a) continue;
			const level = levelOf(a.prerequisite);
			(steps[depthOf(k)] ??= []).push({ name: a.name, anchor: k, level: level ? `${ordinal(level)} level` : undefined });
		}
		const path = steps.filter(Boolean).map((s) => s.sort((x, y) => x.name.localeCompare(y.name, 'en')));
		for (const k of chain) {
			const a = byAnchor.get(k);
			if (a) a.path = path;
		}
	}

	failOnProblems('Awakenings', problems);
	return { groups, races, awakenings };
}

/** The page, with the base path. */
export const awakeningsHref = (hash = '') => withBase(AWAKENINGS_PAGE) + hash;
