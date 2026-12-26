import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';

/** The ACPA pages (/cyberpunk/acpa/): the frames, what goes in an arm, the injury tables, and the upgrades. */

export interface Frame {
	id: 'light' | 'medium' | 'heavy';
	name: string;
	encumbrance: number;
	/** Added to the Pilot's own MOVE. */
	move: number;
	body: number;
	sdp: number;
	sp: number;
	/** Option Slots in a single arm. */
	arm: number;
	weight: string;
	cost: number;
	plugs: number;
	/** Brawling dice (d6). */
	brawling: number;
}

export const FRAMES: Frame[] = [
	{ id: 'light', name: 'Light', encumbrance: 2, move: 0, body: 12, sdp: 60, sp: 13, arm: 3, weight: '400–600 kg', cost: 30000, plugs: 1, brawling: 4 },
	{ id: 'medium', name: 'Medium', encumbrance: 3, move: 2, body: 16, sdp: 70, sp: 16, arm: 4, weight: '600–1,000 kg', cost: 50000, plugs: 2, brawling: 5 },
	{ id: 'heavy', name: 'Heavy', encumbrance: 4, move: 4, body: 20, sdp: 80, sp: 19, arm: 5, weight: 'Over 1,000 kg', cost: 100000, plugs: 3, brawling: 6 },
];

/** What can go inside an arm, with its Option Slots and the Basic Tech Check to install it. */
export const INTERNAL_WEAPONS: { group: string; dv: number; time: string; items: { name: string; slots: number; heavyArms?: boolean }[] }[] = [
	{
		group: 'Melee Weapons',
		dv: 13,
		time: '2 hours',
		items: [
			{ name: 'Light Melee Weapon', slots: 1 },
			{ name: 'Medium Melee Weapon', slots: 2 },
			{ name: 'Heavy Melee Weapon', slots: 3 },
			{ name: 'Very Heavy Melee Weapon', slots: 4 },
		],
	},
	{
		group: 'Ranged Weapons',
		dv: 15,
		time: '4 hours',
		items: [
			{ name: 'Medium Pistol', slots: 1 },
			{ name: 'Heavy Pistol', slots: 1 },
			{ name: 'SMG', slots: 1 },
			{ name: 'Very Heavy Pistol', slots: 2 },
			{ name: 'Heavy SMG', slots: 2 },
			{ name: 'Shotgun', slots: 3 },
			{ name: 'Assault Rifle', slots: 3 },
			{ name: 'Sniper Rifle', slots: 3 },
			{ name: 'Bow', slots: 3 },
			{ name: 'Crossbow', slots: 3 },
			{ name: 'Flamethrower', slots: 3 },
		],
	},
	{
		group: 'Shields',
		dv: 15,
		time: '4 hours',
		items: [
			{ name: 'Thin shield (15 HP)', slots: 3 },
			{ name: 'Thick shield (30 HP)', slots: 5 },
		],
	},
	{
		group: 'Explosive Weapons',
		dv: 17,
		time: '8 hours',
		items: [
			{ name: 'Grenade Launcher', slots: 3 },
			{ name: 'Rocket Launcher', slots: 4 },
		],
	},
	{
		group: 'Borg Weapons',
		dv: 21,
		time: '1 day',
		items: [
			{ name: 'Two-handed weapon, BODY 11', slots: 5 },
			{ name: 'Two-handed weapon, BODY 12 or 13', slots: 6, heavyArms: true },
		],
	},
];

export interface Injury {
	roll: number;
	name: string;
	effect: string;
	/** null is N/A. */
	fix: string | null;
	repair: string | null;
}
const KEEPS = 'The Quick Fix removes the effect permanently';

export const INJURIES: Record<'body' | 'head', Injury[]> = {
	body: [
		{ roll: 2, name: 'Destroyed Arm', effect: 'The ACPA’s arm is gone. It drops any items held at the time. The Pilot cannot access any Options in this arm.', fix: null, repair: 'ACPA Tech DV17' },
		{ roll: 3, name: 'Destroyed Hand', effect: 'The ACPA’s hand is gone. It drops any items held at the time.', fix: null, repair: 'ACPA Tech DV17' },
		{ roll: 4, name: 'Destroyed Feet', effect: 'The ACPA’s feet are gone. The suit suffers -2 to MOVE (minimum 1).', fix: 'Basic Tech DV15', repair: 'ACPA Tech DV15' },
		{ roll: 5, name: 'Jammed Popup', effect: 'An Internal Weapon’s popup mechanism is damaged. The Pilot cannot access a single Internal Weapon of the GM’s choice.', fix: 'Basic Tech DV13', repair: KEEPS },
		{ roll: 6, name: 'Armour Broken', effect: 'The ACPA instantly loses 2 Stopping Power (SP).', fix: 'Basic Tech DV13', repair: 'ACPA Tech DV13' },
		{ roll: 7, name: 'Shrapnel', effect: 'The Pilot is struck with internal shrapnel. This causes 4d6 damage to the Pilot, and their own Armour works against it.', fix: null, repair: null },
		{ roll: 8, name: 'Disabled Leg', effect: 'The ACPA’s leg is severely damaged. The suit suffers -4 to MOVE (minimum 1).', fix: 'Basic Tech DV13', repair: 'ACPA Tech DV13' },
		{ roll: 9, name: 'Battery on Fire', effect: 'The battery circuitry is damaged, catching fire. The ACPA is immediately set on Mild Fire, and takes 2 damage directly to its SDP every round, until the fire is extinguished.', fix: 'Basic Tech DV13', repair: KEEPS },
		{ roll: 10, name: 'Damaged Battery', effect: 'The battery is unable to power up the suit for a single Round. Unless there’s a second battery, the ACPA cannot take an Action next Turn.', fix: 'Basic Tech DV15', repair: 'ACPA Tech DV15' },
		{ roll: 11, name: 'Disabled Arm', effect: 'The ACPA’s arm is severely damaged. The arm can still be used, at a -4 Penalty to every Action done by that arm.', fix: 'Basic Tech DV13', repair: 'ACPA Tech DV15' },
		{ roll: 12, name: 'Destroyed Leg', effect: 'The ACPA’s leg is gone. The suit suffers -4 to MOVE (minimum 1).', fix: null, repair: 'ACPA Tech DV17' },
	],
	head: [
		{ roll: 2, name: 'Destroyed Sensory Suite', effect: 'The Sensory Suite has been destroyed, and cannot be used. The Pilot must now use the backup viewport, which causes a -4 penalty to any Ranged Attacks, and Perception Checks that involve vision.', fix: null, repair: 'ACPA Tech DV17' },
		{ roll: 3, name: 'Destroyed Mainframe', effect: 'The ACPA’s on-board computer has been destroyed. All systems go offline, and the suit instantly becomes inoperable.', fix: null, repair: 'ACPA Tech DV17' },
		{ roll: 4, name: 'Damaged Sensory Suite', effect: 'The Sensory Suite has been hit. 1d6 Options (Audio or Visual) of the GM’s choice are disabled.', fix: 'Basic Tech DV15', repair: 'ACPA Tech DV13' },
		{ roll: 5, name: 'Damaged Mainframe', effect: 'The ACPA’s on-board computer has been hit. Any further Quick Fixes or repairs are done at a -4 penalty until the mainframe is repaired.', fix: 'Basic Tech DV13', repair: KEEPS },
		{ roll: 6, name: 'Neural Link Overloaded', effect: 'The Neural Link transfers an unusual power surge directly to the Pilot’s brain. The Pilot suffers 6d6 damage that ignores Armour. If the Pilot would die from such damage, they instead lose consciousness at 1 HP.', fix: null, repair: null },
		{ roll: 7, name: 'Shrapnel', effect: 'The Pilot is struck with internal shrapnel. This causes 5d6 damage to the Pilot, and their own Armour works against it.', fix: null, repair: null },
		{ roll: 8, name: 'Deep Impact', effect: 'The hit wrenched the Pilot directly. The Pilot immediately suffers the Whiplash Critical Injury.', fix: null, repair: null },
		{ roll: 9, name: 'Cracked Chassis', effect: 'Aimed Shots to your head or weak points multiply the damage that gets through your SP by 3 instead of 2.', fix: 'Basic Tech DV15', repair: 'ACPA Tech DV15' },
		{ roll: 10, name: 'Damaged Motion Servos', effect: 'The Motion Servos have been hit. The suit suffers -2 to REF and DEX (minimum 1).', fix: 'Basic Tech DV13', repair: 'ACPA Tech DV13' },
		{ roll: 11, name: 'Destroyed Voice Module', effect: 'The Pilot cannot communicate verbally through the suit.', fix: null, repair: 'ACPA Tech DV15' },
		{ roll: 12, name: 'Destroyed Motion Servos', effect: 'The Motion Servos have been destroyed, and cannot mimic the Pilot’s movement. The suit suffers -4 to REF and DEX (minimum 1).', fix: null, repair: 'ACPA Tech DV17' },
	],
};

/** The upgrade groups, in the order they show. */
const GROUPS = {
	core: 'Core Systems',
	armour: 'Armour Upgrades',
	kit: 'Mobility Kits (one per suit)',
	protection: 'Protection and recovery',
	movement: 'Movement',
	combat: 'Combat',
	systems: 'Systems',
} as const;

const plain = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘]/g, "'").replace(/[*_]/g, '').replace(/\]\([^)]*\)/g, ']').toLowerCase();

export async function getAcpaUpgradeGroups() {
	const where = 'src/content/cyberpunk/acpa-upgrades.yaml';
	const entries = (await getCollection('cpAcpaUpgrades')).sort((a, b) => Number(a.id) - Number(b.id));
	const names = new Set(entries.map((e) => e.data.name));
	failOnProblems(where, [
		...findDuplicates(
			entries.map((e) => ({ name: e.data.name, where: `${where} (${e.data.name})` })),
			'ACPA upgrade',
			'Each one gets its own row, found by its name.',
		),
		...entries.flatMap((e) => e.data.requires.filter((r) => !names.has(r)).map((r) => `${e.data.name} requires "${r}", and there is no upgrade with that name.`)),
	]);
	const rows = entries.map(({ data, rendered }) => ({
		...data,
		anchor: slugify(data.name),
		html: rendered?.html ?? '',
		search: plain(`${data.name} ${GROUPS[data.group]} ${data.needs ?? ''} ${data.summary} ${data.text}`),
	}));
	return (Object.keys(GROUPS) as (keyof typeof GROUPS)[]).map((key) => ({ key, label: GROUPS[key], rows: rows.filter((r) => r.group === key) }));
}
