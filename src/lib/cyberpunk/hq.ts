import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';
import { withBase } from '../url';

/**
 * Headquarters: the improvements (src/content/cyberpunk/hq-improvements.yaml), the Real Estate table
 * and the gang upgrades (src/content/cyberpunk/gang-upgrades.yaml). Everything costs personal IP;
 * there is no HQ IP.
 */

export const HQ_PAGE = 'cyberpunk/headquarters/';
export const IMPROVEMENTS_PAGE = 'cyberpunk/headquarters/improvements/';
export const PLANNER_PAGE = 'cyberpunk/headquarters/planner/';

/** The filter's options: what an improvement's helps: can name, in the order they show. */
export const HELPS: { key: string; label: string }[] = [
	{ key: 'crew', label: 'Whole crew' },
	{ key: 'champion', label: 'Champion' },
	{ key: 'courier', label: 'Courier' },
	{ key: 'cyberpets', label: 'Cyberpets' },
	{ key: 'exec', label: 'Exec' },
	{ key: 'fixer', label: 'Fixer' },
	{ key: 'lawman', label: 'Lawman' },
	{ key: 'media', label: 'Media' },
	{ key: 'medtech', label: 'Medtech' },
	{ key: 'netrunner', label: 'Netrunner' },
	{ key: 'nomad', label: 'Nomad' },
	{ key: 'roboticist', label: 'Roboticist' },
	{ key: 'rockerboy', label: 'Rockerboy' },
	{ key: 'solo', label: 'Solo' },
	{ key: 'tech', label: 'Tech' },
	{ key: 'trooper', label: 'Trooper' },
];

/**
 * The Real Estate table, from the catalog's Lifestyle & Housing. /cyberpunk/lifestyle/housing/ shows all of
 * it, and /cyberpunk/headquarters/ only the columns a Headquarters needs. rent is null where a Corp gives
 * you the home.
 */
export interface Home {
	id: string;
	name: string;
	rent: number | null;
	bedrooms: number;
	/** null where the table says N/A. */
	inhabitants: number | null;
	parking: number | null;
	/** The Slots for houseware (src/content/cyberpunk/houseware.yaml). */
	slots: number;
	hqSlots: number;
	/** What living there does to your Humanity, as the table writes it: HL is a loss and HG a gain. null where it says N/A. */
	humanity: string | null;
	corp: boolean;
}
const home = (name: string, rent: number | null, bedrooms: number, inhabitants: number | null, parking: number | null, slots: number, hqSlots: number, humanity: string | null, corp = false): Home => ({
	id: slugify(name),
	name,
	rent,
	bedrooms,
	inhabitants,
	parking,
	slots,
	hqSlots,
	humanity,
	corp,
});
export const REAL_ESTATE: Home[] = [
	home('Living Homeless on the Streets', 0, 0, null, null, 0, 0, '1d6 HL'),
	home('Cube Hotel', 500, 1, 1, 0, 0, 0, '1d6 HL'),
	home('Cargo Container', 1000, 1, 1, 1, 1, 0, '1d6/2 HL'),
	home('Studio Apartment', 1500, 1, 1, 3, 3, 2, null),
	home('Two Bedroom Apartment', 2500, 2, 2, 4, 4, 3, null),
	home('Upscale Conapt', 7500, 3, 3, 5, 5, 4, '2d6 HG'),
	home('Luxury Penthouse', 15000, 4, 4, 6, 6, 6, '3d6 HG'),
	home('Corporate Conapt', null, 2, 2, 1, 0, 0, '2d6 HG', true),
	home('Corporate Beaverville', null, 4, 4, 2, 2, 2, '2d6 HG', true),
	home('Beaverville Mansion', null, 5, 5, 4, 4, 4, '3d6 HG', true),
];

/** The rent with Rent Reduction: one row lower, skipping the Corp homes, and 100eb for a Cube Hotel. null if it can't apply. */
export function reducedRent(h: Home): number | null {
	if (!h.rent) return null;
	if (h.id === 'cube-hotel') return 100;
	const rented = REAL_ESTATE.filter((x) => !x.corp);
	return rented[rented.findIndex((x) => x.id === h.id) - 1].rent;
}

export const eb = (n: number) => `${n.toLocaleString('en-US')}eb`;

export interface Improvement {
	name: string;
	anchor: string;
	href: string;
	helps: string[];
	cost: number;
	upgradeCost?: number;
	/** How many times it can be Upgraded: a number, 'beds' or 'many'. 0 if it has no Upgrade. */
	upgrades: number | 'beds' | 'many';
	/** It takes an HQ slot unless the HQ has this improvement too. */
	slot?: string;
	upgradeSlot: boolean;
	excludes?: string;
	summary: string;
	html: string;
	upgradeHtml: string;
	/** Upgrades for one Role, bought apart from the other one and in any order. */
	roleUpgrades: { role: string; cost: number; html: string }[];
	/** Everything in it as plain lower-case text, for the search. */
	search: string;
}

/** Lower case, with no tags or accents. */
export const plain = (s: string) =>
	s
		.replace(/<[^>]+>/g, ' ')
		.replace(/&[a-z#0-9]+;/gi, ' ')
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/[’‘]/g, "'")
		.replace(/\s+/g, ' ')
		.toLowerCase();

/** "100 IP", or with its Upgrade: how the table and the open row show the price. */
export function upgradeNote(i: Pick<Improvement, 'upgrades'>): string {
	if (i.upgrades === 10) return 'up to 10 times';
	if (i.upgrades === 'beds') return 'once per bed';
	if (i.upgrades === 'many') return 'any number of times';
	return '';
}

export async function getImprovements(): Promise<Improvement[]> {
	const where = 'src/content/cyberpunk/hq-improvements.yaml';
	const entries = (await getCollection('cpHqImprovements')).sort((a, b) => Number(a.id) - Number(b.id));
	const problems = findDuplicates(
		entries.map((e) => ({ name: e.data.name, where: `${where} (${e.data.name})` })),
		'HQ improvement',
		'Each improvement gets its own row, found by its name.',
	);
	const names = new Set(entries.map((e) => e.data.name));
	const known = new Set(HELPS.map((h) => h.key));
	const keyOf = new Map(HELPS.map((h) => [h.label, h.key]));
	for (const { data: d } of entries) {
		for (const h of d.helps) if (!known.has(h)) problems.push(`${d.name}: helps: names "${h}", which isn't in HELPS in src/lib/cyberpunk/hq.ts.`);
		for (const [field, other] of [['slot', d.slot], ['excludes', d.excludes]] as const)
			if (other && !names.has(other)) problems.push(`${d.name}: ${field}: names "${other}", which isn't an improvement.`);
		if ((d.upgrade == null) !== (d.upgrade_cost == null)) problems.push(`${d.name}: give it both upgrade_cost: and upgrade:, or neither.`);
		if (d.upgrades != null && d.upgrade == null) problems.push(`${d.name}: upgrades: is set but it has no upgrade:.`);
		for (const r of d.role_upgrades ?? [])
			if (!d.helps.includes(keyOf.get(r.name) ?? '')) problems.push(`${d.name}: role_upgrades: has one for "${r.name}", so that Role has to be in helps: too, and in HELPS in src/lib/cyberpunk/hq.ts.`);
	}
	failOnProblems(where, problems);

	return entries.map((e) => {
		const d = e.data;
		const html = e.rendered?.html ?? '';
		const upgradeHtml = d.html?.upgrade ?? '';
		const roleUpgrades = (d.role_upgrades ?? []).map((r) => ({ role: r.name, cost: r.cost, html: r.html.text }));
		const anchor = slugify(d.name);
		return {
			name: d.name,
			anchor,
			href: withBase(`${IMPROVEMENTS_PAGE}#${anchor}`),
			helps: d.helps,
			cost: d.cost,
			upgradeCost: d.upgrade_cost,
			upgrades: d.upgrade == null ? 0 : (d.upgrades ?? 1),
			slot: d.slot,
			upgradeSlot: d.upgrade_slot ?? false,
			excludes: d.excludes,
			summary: d.summary,
			html,
			upgradeHtml,
			roleUpgrades,
			search: plain([d.name, d.summary, html, upgradeHtml, ...roleUpgrades.map((r) => `${r.role} ${r.html}`)].join(' ')),
		};
	});
}

export interface GangUpgrade {
	name: string;
	anchor: string;
	cost: number;
	rank?: number;
	times: string;
	summary: string;
	html: string;
}

export async function getGangUpgrades(): Promise<GangUpgrade[]> {
	const where = 'src/content/cyberpunk/gang-upgrades.yaml';
	const entries = (await getCollection('cpGangUpgrades')).sort((a, b) => Number(a.id) - Number(b.id));
	failOnProblems(
		where,
		findDuplicates(
			entries.map((e) => ({ name: e.data.name, where: `${where} (${e.data.name})` })),
			'gang upgrade',
			'Each upgrade gets its own row, found by its name.',
		),
	);
	return entries.map((e) => ({
		name: e.data.name,
		anchor: slugify(e.data.name),
		cost: e.data.cost,
		rank: e.data.rank,
		times: e.data.times,
		summary: e.data.summary,
		html: e.rendered?.html ?? '',
	}));
}
