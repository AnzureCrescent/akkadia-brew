import type { ImageMetadata } from 'astro';
import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';
import { FRAMES, SHELLS, withShell } from './acpa-frames';
import type { Sheet, SheetWeapon } from './acpa-sheet';

export { FRAMES, SHELLS, withShell } from './acpa-frames';

/** The ACPA pages (/cyberpunk/acpa/): what goes in an arm, the injury tables, and the upgrades. The frames and shells are in acpa-frames.ts. */

/** The arm Options made for a suit, next to the Cyberarm ones. Their rules are on the Building page. */
export const SUIT_OPTIONS = [
	{ name: 'Chemical Analyzer', slots: 1, cost: 500 },
	{ name: 'Sensor Extension', slots: 1, cost: 500 },
];

/** What can go inside an arm, with its Option Slots and the Basic Tech Check to install it. */
export const INTERNAL_WEAPONS: { group: string; dv: number; time: string; items: { name: string; slots: number; heavyArms?: boolean; superheavy?: boolean }[] }[] = [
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
			{ name: 'Light Machine Gun', slots: 4 },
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
			{ name: 'Two-handed weapon, BODY 12 to 15', slots: 6, heavyArms: true },
			{ name: 'Two-handed weapon, BODY 16 to 19', slots: 7, superheavy: true },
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
		{ roll: 2, name: 'Destroyed Arm', effect: 'The ACPA’s arm is gone. It drops any items held at the time. The Pilot cannot access any Options in this arm. If the Pilot’s own arm was inside, they suffer the Dismembered Arm Critical Injury.', fix: null, repair: 'ACPA Tech DV17' },
		{ roll: 3, name: 'Destroyed Hand', effect: 'The ACPA’s hand is gone. It drops any items held at the time. If the Pilot’s own hand was inside, they suffer the Dismembered Hand Critical Injury.', fix: null, repair: 'ACPA Tech DV17' },
		{ roll: 4, name: 'Destroyed Feet', effect: 'The ACPA’s feet are gone. The suit suffers -2 to MOVE (minimum 1).', fix: 'Basic Tech DV15', repair: 'ACPA Tech DV15' },
		{ roll: 5, name: 'Jammed Popup', effect: 'An Internal Weapon’s popup mechanism is damaged. The Pilot cannot access a single Internal Weapon of the GM’s choice.', fix: 'Basic Tech DV13', repair: KEEPS },
		{ roll: 6, name: 'Armour Broken', effect: 'The ACPA instantly loses 2 Stopping Power (SP).', fix: 'Basic Tech DV13', repair: 'ACPA Tech DV13' },
		{ roll: 7, name: 'Shrapnel', effect: 'The Pilot is struck with internal shrapnel. This causes 4d6 damage to the Pilot, and their own Armour works against it.', fix: null, repair: null },
		{ roll: 8, name: 'Disabled Leg', effect: 'The ACPA’s leg is severely damaged. The suit suffers -4 to MOVE (minimum 1).', fix: 'Basic Tech DV13', repair: 'ACPA Tech DV13' },
		{ roll: 9, name: 'Battery on Fire', effect: 'The battery circuitry is damaged, catching fire. The ACPA is immediately set on Mild Fire, and takes 2 damage directly to its SDP every round, until the fire is extinguished.', fix: 'Basic Tech DV13', repair: KEEPS },
		{ roll: 10, name: 'Damaged Battery', effect: 'The battery is unable to power up the suit for a single Round. Unless there’s a second battery, the ACPA cannot take an Action next Turn.', fix: 'Basic Tech DV15', repair: 'ACPA Tech DV15' },
		{ roll: 11, name: 'Disabled Arm', effect: 'The ACPA’s arm is severely damaged. The arm can still be used, at a -4 Penalty to every Action done by that arm.', fix: 'Basic Tech DV13', repair: 'ACPA Tech DV15' },
		{ roll: 12, name: 'Destroyed Leg', effect: 'The ACPA’s leg is gone. The suit suffers -4 to MOVE (minimum 1). If the Pilot’s own leg was inside, they suffer the Dismembered Leg Critical Injury.', fix: null, repair: 'ACPA Tech DV17' },
	],
	head: [
		{ roll: 2, name: 'Destroyed Sensory Suite', effect: 'The Sensory Suite has been destroyed, and cannot be used. The Pilot must now use the backup viewport, which causes a -4 penalty to any Ranged Attacks, and Perception Checks that involve vision.', fix: null, repair: 'ACPA Tech DV17' },
		{ roll: 3, name: 'Destroyed Mainframe', effect: 'The ACPA’s on-board computer has been destroyed. All systems go offline, and the suit instantly becomes inoperable.', fix: null, repair: 'ACPA Tech DV17' },
		{ roll: 4, name: 'Damaged Sensory Suite', effect: 'The Sensory Suite has been hit. 1d6 Options (Audio or Visual) of the GM’s choice are disabled.', fix: 'Basic Tech DV15', repair: 'ACPA Tech DV13' },
		{ roll: 5, name: 'Damaged Mainframe', effect: 'The ACPA’s on-board computer has been hit. Any further Quick Fixes or repairs are done at a -4 penalty until the mainframe is repaired.', fix: 'Basic Tech DV13', repair: KEEPS },
		{ roll: 6, name: 'Neural Link Overloaded', effect: 'The Neural Link transfers an unusual power surge directly to the Pilot’s brain. The Pilot suffers 6d6 damage that ignores Armour. If the Pilot would die from such damage, they instead lose consciousness at 1 HP.', fix: null, repair: null },
		{ roll: 7, name: 'Damaged Subsystem', effect: 'One of the ACPA’s upgrades, chosen by the GM, stops working until this is fixed.', fix: 'Basic Tech DV13', repair: KEEPS },
		{ roll: 8, name: 'Deep Impact', effect: 'The hit wrenched the Pilot directly. The Pilot immediately suffers the Whiplash Critical Injury.', fix: null, repair: null },
		{ roll: 9, name: 'Cracked Chassis', effect: 'Aimed Shots to your battery multiply the damage that gets through your SP by 3 instead of 2.', fix: 'Basic Tech DV15', repair: 'ACPA Tech DV15' },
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

/** Hours a battery lasts, and the hours of life support in an Environmental Seal. */
export const BATTERY = 12;
export const LIFE_SUPPORT = 36;

const pictures = import.meta.glob<{ default: ImageMetadata }>('../../assets/acpa/*.webp', { eager: true });

/** The ready-made suits (src/content/cyberpunk/acpas.yaml), in the file's order, with their sheets worked out. */
export async function getAcpas() {
	const where = 'src/content/cyberpunk/acpas.yaml';
	const entries = (await getCollection('cpAcpas')).sort((a, b) => Number(a.id) - Number(b.id));
	const ups = new Map((await getAcpaUpgradeGroups()).flatMap((g) => g.rows).map((u) => [u.name, u]));
	const problems: string[] = findDuplicates(
		entries.map((e) => ({ name: e.data.name, where: `${where} (${e.data.name})` })),
		'ACPA',
		'Each one gets its own row, found by its name.',
	);
	const suits = entries.map(({ data: d, rendered }) => {
		const f = FRAMES.find((x) => x.id === d.frame)!;
		const worn = d.shell ? SHELLS.findIndex((x) => x.name === d.shell) : f.shell;
		if (worn > f.shell) problems.push(`${d.name}: a ${f.name} Frame can't wear ${d.shell}.`);
		const base = withShell(f, worn);
		const list = d.upgrades.flatMap((u) => {
			const up = ups.get(u.name);
			if (!up) problems.push(`${d.name} has the upgrade "${u.name}", and there is none with that name on the Upgrades page.`);
			if (up?.frames.length && !up.frames.includes(d.frame)) problems.push(`${d.name} has ${u.name}, and a ${f.name} Frame can't have it.`);
			if (up?.group === 'kit' && f.fly) problems.push(`${d.name} has ${u.name}, and an ${f.name} Frame already has its own Mobility Kit.`);
			if (up && u.count > 1 && !up.many) problems.push(`${d.name} has ${u.count} of "${u.name}", and a suit can only have one.`);
			/* Tech Upgraded numbers go over the upgrade's own. */
			return up ? [{ ...u, up, adds: { ...up.adds, ...u.tech } }] : [];
		});
		const sum = (k: 'encumbrance' | 'move' | 'body' | 'sp' | 'brawling' | 'armSlots') => list.reduce((t, u) => t + (u.adds[k] ?? 0), 0);
		const encumbrance = Math.max(0, base.encumbrance + sum('encumbrance'));
		const sdp = base.sdp + list.reduce((t, u) => { const s = u.adds.sdp ?? 0; return t + (Array.isArray(s) ? s[FRAMES.indexOf(f)] : s); }, 0);
		const has = (n: string) => list.some((u) => u.name === n);
		const reserves = list.find((u) => u.name === 'Energy Reserves');
		const move = base.move + sum('move');
		const slots = f.arm + sum('armSlots');
		const suite = Math.max(5, ...list.map((u) => u.up.adds.sensorySlots ?? 0));
		const options = [...d.eyes, ...d.ears];
		const seen = options.reduce((t, o) => t + (typeof o === 'string' ? 1 : o.slots), 0);
		const named = (list: typeof options) => list.map((o) => (typeof o === 'string' ? o : `${o.name} (${o.slots})`));
		if (seen > suite) problems.push(`${d.name}: its Sensory Suite holds ${suite} Options, and it has ${seen}.`);
		const image = d.picture && pictures[`../../assets/acpa/${d.picture}`]?.default;
		if (d.picture && !image) problems.push(`${d.name}: there is no picture ${d.picture} in src/assets/acpa/.`);
		const arms = (['left', 'right'] as const).map((side) => {
			const items = d.arms[side];
			const used = items.reduce((t, i) => t + i.slots, 0);
			if (used > slots) problems.push(`${d.name}: its ${side} arm has ${slots} Option Slots, and what's in it takes ${used}.`);
			return { side: side === 'left' ? 'Left arm' : 'Right arm', items, used };
		});
		const brawling = `${f.brawling + sum('brawling')}d6${has('Climbers') ? ' +3' : ''}`;
		const tech = list.reduce((t, u) => t + (u.tech ? u.up.cost : 0), 0);
		const costs = [
			{ what: `${f.name} Frame`, cost: f.cost },
			{ what: base.shell.name, cost: base.shell.cost },
			...[1000, 5000, 10000].flatMap((c) => {
				const n = list.reduce((t, u) => t + (u.up.cost === c ? u.count : 0), 0);
				return n ? [{ what: `${n} upgrade${n > 1 ? 's' : ''} at ${c.toLocaleString('en-US')}eb`, cost: n * c }] : [];
			}),
			/* Tech Upgrading an upgrade costs as much as the upgrade. */
			...(tech ? [{ what: 'Tech Upgrades', cost: tech }] : []),
			...d.costs,
		];
		const total = costs.reduce((t, c) => t + c.cost, 0);
		if (total !== d.total) problems.push(`${d.name}: total: says ${d.total}, and its parts add up to ${total}.`);
		const weapons: SheetWeapon[] = [
			...arms.flatMap((a) => a.items.filter((i) => i.damage).map((i) => ({ name: i.name, where: a.side, skill: i.skill ?? '', damage: i.damage!, rof: i.rof ?? '', ammo: i.ammo ?? '—', quality: i.quality ?? 'Standard' }))),
			...d.held.map((w) => ({ ...w, where: d.choose ? 'Held, choose one' : 'Held' })),
			{ name: has('Climbers') ? 'Brawling with Climbers' : 'Brawling', where: '—', skill: 'Brawling', damage: brawling, rof: 2, ammo: '—', quality: '—' },
		];
		const sheet: Sheet = {
			name: d.name,
			frame: f.name,
			shell: base.shell.name,
			encumbrance: encumbrance ? `-${encumbrance}` : 'None',
			move: move ? `Yours ${move > 0 ? '+' : ''}${move}` : 'Yours',
			body: f.body + sum('body'),
			brawling,
			sdp,
			sp: base.sp + sum('sp'),
			battery: BATTERY * (1 + (reserves ? (reserves.tech?.batteries ?? 2) : 0)),
			support: d.support ?? (has('Environmental Seal') ? LIFE_SUPPORT : 0),
			height: d.height && `${d.height.toFixed(1)} m`,
			weight: d.weight && `${d.weight.toLocaleString('en-US')} kg`,
			plugs: f.plugs,
			sensory: { eyes: named(d.eyes), ears: named(d.ears), used: seen, slots: suite },
			arms: arms.map((a) => ({ name: a.side, used: a.used, slots, items: a.items.filter((i) => i.slots).map((i) => `${i.name} (${i.slots})`) })),
			upgrades: list.map((u) => ({ name: u.count > 1 ? `${u.name} (x${u.count})` : u.name, text: u.text })),
			weapons,
		};
		return { ...d, anchor: slugify(d.name), html: rendered?.html ?? '', frameName: f.name, shellName: base.shell.name, image: image || undefined, costs, sheet };
	});
	failOnProblems(where, problems);
	return suits;
}
