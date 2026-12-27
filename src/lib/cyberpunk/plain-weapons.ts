/**
 * The plain ranged weapons (RangedTypes.astro and the Clip Chart), and the groups and filter names of the weapon
 * attachments and the ammunition (attachments.yaml and ammunition.yaml in src/content/cyberpunk). Nothing here imports Astro, so content.config.ts can use it.
 */
export const RANGED_TYPES = [
	{ name: 'Medium Pistol', skill: 'Handgun', damage: '2d6', shots: 12, ammo: 'M Pistol', rof: 2, hands: 1, conceal: true, cost: 50, rarity: 'Costly', features: 'None', extended: 18, drum: 36 },
	{ name: 'Heavy Pistol', skill: 'Handgun', damage: '3d6', shots: 8, ammo: 'H Pistol', rof: 2, hands: 1, conceal: true, cost: 100, rarity: 'Premium', features: 'None', extended: 14, drum: 28 },
	{ name: 'Very Heavy Pistol', skill: 'Handgun', damage: '4d6', shots: 8, ammo: 'VH Pistol', rof: 1, hands: 1, conceal: false, cost: 100, rarity: 'Premium', features: 'None', extended: 14, drum: 28 },
	{ name: 'SMG', skill: 'Handgun', damage: '2d6', shots: 30, ammo: 'M Pistol', rof: 1, hands: 1, conceal: true, cost: 100, rarity: 'Premium', features: 'Autofire (3) * Suppressive Fire', extended: 40, drum: 50 },
	{ name: 'Heavy SMG', skill: 'Handgun', damage: '3d6', shots: 40, ammo: 'H Pistol', rof: 1, hands: 1, conceal: false, cost: 100, rarity: 'Premium', features: 'Autofire (3) * Suppressive Fire', extended: 50, drum: 60 },
	{ name: 'Shotgun', skill: 'Shoulder Arms', damage: '5d6', shots: 4, ammo: 'Slug', rof: 1, hands: 2, conceal: false, cost: 500, rarity: 'Expensive', features: 'Shotgun Shell', extended: 8, drum: 16 },
	{ name: 'Assault Rifle', skill: 'Shoulder Arms', damage: '5d6', shots: 25, ammo: 'Rifle', rof: 1, hands: 2, conceal: false, cost: 500, rarity: 'Expensive', features: 'Autofire (4) * Suppressive Fire', extended: 35, drum: 45 },
	{ name: 'Sniper Rifle', skill: 'Shoulder Arms', damage: '5d6', shots: 4, ammo: 'Rifle', rof: 1, hands: 2, conceal: false, cost: 500, rarity: 'Expensive', features: 'None', extended: 8, drum: 12 },
	{ name: 'Bows & Crossbows', skill: 'Archery', damage: '4d6', shots: null, ammo: 'Arrow', rof: 1, hands: 2, conceal: false, cost: 100, rarity: 'Premium', features: 'Arrows', extended: null, drum: null },
	{ name: 'Grenade Launcher', skill: 'Heavy Weapons', damage: '6d6', shots: 2, ammo: 'Grenade', rof: 1, hands: 2, conceal: false, cost: 500, rarity: 'Expensive', features: 'Explosive', extended: 4, drum: 6 },
	{ name: 'Rocket Launcher', skill: 'Heavy Weapons', damage: '8d6', shots: 1, ammo: 'Rocket', rof: 1, hands: 2, conceal: false, cost: 500, rarity: 'Expensive', features: 'Explosive', extended: 2, drum: 3 },
	{ name: 'Light Machine Gun', skill: 'Heavy Weapons', damage: '5d6', shots: 100, ammo: 'Rifle', rof: 1, hands: 2, conceal: false, cost: 1000, rarity: 'Expensive', features: 'Autofire (5) * Suppressive Fire', extended: null, drum: null },
] as const;

const named = (fits: (w: (typeof RANGED_TYPES)[number]) => boolean): string[] => RANGED_TYPES.filter(fits).map((w) => w.name);

/** The choices of the attachments' "For any weapon" filter. */
export const GOES_CHOICES: string[] = [...named(() => true), 'Melee Weapons', 'Exotic Ranged Weapons'];

/** What an attachment's goes: can say: any of those choices, or one of these groups of them. */
export const GOES_ON: Record<string, string[]> = {
	...Object.fromEntries(GOES_CHOICES.map((name) => [name, [name]])),
	'Ranged Weapons': named(() => true),
	Handguns: named((w) => w.skill === 'Handgun'),
	Pistols: named((w) => w.name.endsWith('Pistol')),
	SMGs: named((w) => w.name.endsWith('SMG')),
	'Shoulder Arms': named((w) => w.skill === 'Shoulder Arms'),
	Launchers: named((w) => w.name.endsWith('Launcher')),
	'Two-Handed Ranged Weapons': named((w) => w.hands === 2),
	'Autofire Weapons': named((w) => w.features.startsWith('Autofire')),
};

/** The groups of attachments, as the anchors of their headings in attachments.mdx. */
export const ATTACHMENT_GROUPS = [
	'rebuilds',
	'sights-and-scopes',
	'links-and-targeting',
	'muzzle',
	'magazines',
	'underbarrel-and-bayonets',
	'handling-and-carrying',
	'melee-weapons',
] as const;
export type AttachmentGroup = (typeof ATTACHMENT_GROUPS)[number];

/** The ammo types, as the buttons over the ammunition. */
export const AMMO_TYPES = ['Bullets', 'Slugs', 'Shotgun Shells', 'Arrows', 'Grenades', 'Rockets', 'Batteries'] as const;

/** The groups of ammunition, as the anchors of their headings in ammunition.mdx. */
export const AMMO_GROUPS = [
	'plain-rounds',
	'against-armor',
	'wounds-and-fire',
	'smart-and-tracer',
	'explosives',
	'toxins-and-gas',
	'rubber-nets-and-flashbangs',
	'smoke-acid-and-emp',
	'casings-and-batteries',
] as const;
export type AmmoGroup = (typeof AMMO_GROUPS)[number];
