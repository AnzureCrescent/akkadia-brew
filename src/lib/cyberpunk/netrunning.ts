import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';
import type { NetGearGroup } from './net-gear-groups';
import { QUICKHACK_KINDS } from './quickhack-kinds';

/**
 * The Interface Abilities and the NET Actions that come from them, on /cyberpunk/netrunning/interface-abilities/
 * (src/content/cyberpunk/net-actions.yaml), in the file's order. One with no `parent:` is an Interface Ability.
 */
export async function getNetActions() {
	const where = 'src/content/cyberpunk/net-actions.yaml';
	const entries = (await getCollection('cpNetActions')).sort((a, b) => Number(a.id) - Number(b.id));
	const all = entries.map((e) => ({ ...e.data, anchor: slugify(e.data.name), html: e.rendered?.html ?? '' }));
	const abilities = all.filter((a) => !a.parent);
	failOnProblems(where, [
		...findDuplicates(
			all.map((a) => ({ name: a.name, where: `${where} (${a.name})` })),
			'NET Action',
			'Each one gets its own row, found by its name.',
		),
		...all
			.filter((a) => a.parent && !abilities.some((b) => b.name === a.parent))
			.map((a) => `${a.name} comes from "${a.parent}", which isn't one of the Interface Abilities in the file.`),
	]);
	return { abilities, others: all.filter((a) => a.parent) };
}

/** One group of the Cyberdecks, their Hardware and the Programs, on /cyberpunk/netrunning/cyberdecks/ (src/content/cyberpunk/net-gear.yaml), in the file's order. */
export async function getNetGear(group: NetGearGroup) {
	const where = 'src/content/cyberpunk/net-gear.yaml';
	const entries = (await getCollection('cpNetGear')).sort((a, b) => Number(a.id) - Number(b.id));
	failOnProblems(
		where,
		findDuplicates(
			entries.map((e) => ({ name: e.data.name, where: `${where} (${e.data.name})` })),
			'item',
			'Each one gets its own row, found by its name.',
		),
	);
	return entries.filter((e) => e.data.group === group).map((e) => ({ ...e.data, anchor: slugify(e.data.name), html: e.rendered?.html ?? '' }));
}

/** The Quickhacks, on /cyberpunk/netrunning/quickhacks/ (src/content/cyberpunk/quickhacks.yaml), in the file's order, each with the DV of its kind unless it has its own. */
export async function getQuickhacks() {
	const where = 'src/content/cyberpunk/quickhacks.yaml';
	const entries = (await getCollection('cpQuickhacks')).sort((a, b) => Number(a.id) - Number(b.id));
	failOnProblems(
		where,
		findDuplicates(
			entries.map((e) => ({ name: e.data.name, where: `${where} (${e.data.name})` })),
			'Quickhack',
			'Each one gets its own row, found by its name.',
		),
	);
	return entries.map((e) => {
		const kind = QUICKHACK_KINDS[e.data.kind];
		return { ...e.data, kind, dv: e.data.dv ?? kind.dv, anchor: slugify(e.data.name), html: e.rendered?.html ?? '' };
	});
}
