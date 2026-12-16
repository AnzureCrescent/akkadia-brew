import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';
import { withBase } from '../url';
import { inlineMarkdown } from './feats';
import { TIER_VALUES } from './forge-fit';

/**
 * Buildings: the structures (src/content/dnd/structures.yaml) and the rooms that go in them
 * (src/content/dnd/rooms.yaml), for the Buildings pages and the Building Planner.
 */

export const ROOMS_PAGE = 'dnd/buildings/rooms/';
export const STRUCTURES_PAGE = 'dnd/buildings/structures/';
export const PLANNER_PAGE = 'dnd/buildings/planner/';
export const FOLLOWERS_PAGE = 'dnd/buildings/followers/';

/** The "What you want" chips on Rooms, in this order. */
export const GIVES = {
	gold: 'Gold',
	materials: 'Materials',
	crafting: 'Crafting',
	learning: 'Learning',
	boon: 'A boon for anyone',
	defense: 'Defense',
	travel: 'Travel and messages',
} as const;
export type Give = keyof typeof GIVES;

/** What each type of material has to be worth, in gp, and the total. Materials of any Tier from 1 up pay for it. */
export interface Bill {
	materials: [string, number][];
	value: number;
}
export interface Boon {
	classes: string[];
	whoHtml: string;
	getsHtml: string;
}
export interface Room {
	name: string;
	anchor: string;
	href: string;
	kind: keyof typeof ROOM_KINDS;
	/** The follower's trade that fits it. */
	trade: string;
	points: number;
	bill: Bill;
	work: number;
	also?: string;
	many: boolean;
	needs?: string;
	gives: Give[];
	home: string[];
	boons: Boon[];
	summaryHtml: string;
	textHtml?: string;
	beforeHtml?: string;
	afterHtml?: string;
}
export interface Structure {
	name: string;
	anchor: string;
	href: string;
	/** Space Points: how many rooms fit in it, its free room included. */
	points: number;
	bill: Bill;
	work: number;
	/** Its free room, 'any', or none. */
	room?: Room | 'any';
	html: string;
}

/**
 * What a structure takes, from its Space Points. The first
 * three sizes are the Small, Medium and Large Shack of Fallout's Settler's Guide Book (40, 50 and 60 Common
 * materials; 4, 6 and 8 days), and there each floor above adds a Medium Shack's 50 and 6 for two more rooms:
 * 25 and 3 for each. Materials are counted in Tier 1.
 */
export const shell = (rooms: number) =>
	rooms <= 3 ? { materials: 30 + 10 * rooms, days: 2 + 2 * rooms } : { materials: 60 + 25 * (rooms - 3), days: 8 + 3 * (rooms - 3) };

/**
 * What each kind of room takes, in Tier 1 materials and days. From the Settler's Guide Book: a plain room is
 * 24 to 28 Common and 5 or 6 days; an equipped one adds a Chemistry Station (14 Common and 14 Uncommon, worth
 * 70 of Tier 1; 2 days); a big one is two of those, the value of a Power Armor Station; a planar one is the
 * Fusion Reactor (2 Common, 67 Uncommon, 20 Rare; 30 days). The docks keep the server's 10,000 gp.
 */
export const ROOM_KINDS = {
	simple: { name: 'Simple', space: 1, materials: 26, days: 6 },
	equipped: { name: 'Equipped', space: 1, materials: 96, days: 8 },
	big: { name: 'Big', space: 2, materials: 192, days: 16 },
	dock: { name: 'Dock', space: 2, materials: 400, days: 24 },
	planar: { name: 'Planar', space: 2, materials: 670, days: 30 },
} as const;

/** "Wood, Stone, or Metal" */
const anyOf = (t: string[]) => {
	const l = t.map((x, i) => (i && x === 'Cooking ingredients' ? 'cooking ingredients' : x));
	return l.length < 3 ? l.join(' or ') : `${l.slice(0, -1).join(', ')}, or ${l.at(-1)}`;
};
const bill = (materials: number, types: string[]): Bill => ({ materials: [[anyOf(types), materials * TIER_VALUES[1]]], value: materials * TIER_VALUES[1] });

/** How many materials of a Tier cover a value: 500 gp is 20 of Tier 1, 5 of Tier 2, 1 of Tier 3 or 4. */
export const inTier = (value: number, tier: number) => Math.ceil(value / TIER_VALUES[tier]);

/** **bold**, *italics* and [links](/dnd/…) in a short line, with the base path on the links. */
export const inline = (s: string) =>
	inlineMarkdown(s.replace(/'/g, '’')).replace(/\[([^\]]+)\]\((\/[^)]+)\)/g, (_, t, h) => `<a href="${withBase(h)}">${t}</a>`);

let cached: Promise<{ structures: Structure[]; rooms: Room[]; classes: { name: string; room: Room; boon: Boon }[] }> | undefined;
export function getBuildings() {
	if (!cached || import.meta.env.DEV) cached = load();
	return cached;
}

async function load() {
	const [s, r] = await Promise.all([getCollection('dndStructures'), getCollection('dndRooms')]);
	const problems = [
		...findDuplicates(s.map((e) => ({ name: e.data.name, where: `structures.yaml (${e.data.name})` })), 'structure', 'Each one gets its own row.'),
		...findDuplicates(r.map((e) => ({ name: e.data.name, where: `rooms.yaml (${e.data.name})` })), 'room', 'Each one gets its own row.'),
	];
	const rooms: Room[] = r
		.map(({ data: d }) => ({
			name: d.name.replace(/'/g, '’'),
			anchor: slugify(d.name),
			href: withBase(`${ROOMS_PAGE}#${slugify(d.name)}`),
			kind: d.kind,
			trade: d.trade,
			points: ROOM_KINDS[d.kind].space,
			bill: bill(ROOM_KINDS[d.kind].materials, d.takes),
			work: ROOM_KINDS[d.kind].days,
			also: d.also?.replace(/'/g, '’'),
			many: d.many ?? false,
			needs: d.needs,
			gives: d.gives,
			home: d.home ?? [],
			boons: (d.boons ?? []).map((b) => ({ classes: b.classes, whoHtml: inline(b.who), getsHtml: inline(b.gets) })),
			summaryHtml: inline(d.summary),
			textHtml: d.html?.text,
			beforeHtml: d.html?.before,
			afterHtml: d.html?.after,
		}))
		.sort((a, b) => a.name.localeCompare(b.name, 'en'));

	const classes: { name: string; room: Room; boon: Boon }[] = [];
	for (const room of rooms) {
		for (const name of room.home) {
			const boon = room.boons.find((b) => b.classes.includes(name));
			if (!boon) problems.push(`rooms.yaml: ${room.name} is the ${name}'s room but has no boon for it.`);
			else classes.push({ name, room, boon });
		}
	}
	problems.push(...findDuplicates(classes.map((c) => ({ name: c.name, where: `rooms.yaml (${c.room.name})` })), 'home class', 'Each class has one room of its own.'));
	for (const e of await getCollection('dndClasses'))
		if (!classes.some((c) => c.name === e.data.name)) problems.push(`rooms.yaml: no room has home: ${e.data.name}.`);

	// In the file's order (cheapest first); the collection hands ids back as 0, 1, 10, 11, 2…
	const structures: Structure[] = [...s].sort((a, b) => Number(a.id) - Number(b.id)).map((e) => {
		const d = e.data;
		const room = d.room === 'any' ? 'any' : rooms.find((x) => x.anchor === slugify(d.room ?? ''));
		if (d.room && !room) problems.push(`structures.yaml: ${d.name}'s free room "${d.room}" isn't in rooms.yaml.`);
		const { materials, days } = shell(d.points);
		return {
			name: d.name,
			anchor: slugify(d.name),
			href: withBase(`${STRUCTURES_PAGE}#${slugify(d.name)}`),
			points: d.points,
			bill: bill(materials, ['Wood', 'Stone', 'Metal']),
			work: days,
			room,
			html: d.html?.text ?? '',
		};
	});
	structures.sort((a, b) => a.points - b.points);
	failOnProblems('src/content/dnd/structures.yaml and rooms.yaml', problems);
	classes.sort((a, b) => a.name.localeCompare(b.name));
	return { structures, rooms, classes };
}
