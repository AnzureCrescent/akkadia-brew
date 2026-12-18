/**
 * The parts of the Adventuring Gear and Tools tables, and the addresses of the equipment pages. On its own, with
 * no Astro imports, because src/content.config.ts reads the lists too.
 */

export const GEAR_PAGE = 'dnd/adventuring-gear/';
export const WHETBLADES_PAGE = 'dnd/adventuring-gear/whetblades/';
export const TOOLS_PAGE = 'dnd/tools/';
export const MOUNTS_PAGE = 'dnd/mounts-and-vehicles/';
export const TRADE_PAGE = 'dnd/trade-goods/';

/**
 * The parts of the table on /dnd/adventuring-gear/, in order. The book's gear (gear.yaml) and the server's own
 * items (items/) name theirs in `section`. The whetblades come last, from whetblades.yaml.
 */
export const SECTIONS = [
	'Light and Fire',
	'Camp and Healing',
	'Containers',
	'Ropes and Hardware',
	'Traps and Signals',
	'Spellcasting and Faith',
	'Clothes',
	'Writing and Study',
	'Equipment Packs',
	'Inks',
	'Alchemical Concoctions',
	'Resins',
	'Poisons',
	'Alchemical Devices',
	'Trickware',
] as const;

/** The tables on /dnd/tools/ (tools.yaml). An item in items/ can be in one of these too, like the morbid makeup. */
export const TOOL_SECTIONS = ["Artisan's Tools", 'Kits', 'Gaming Sets', 'Musical Instruments'] as const;

export type Section = (typeof SECTIONS)[number] | (typeof TOOL_SECTIONS)[number];

/** An item's row: "dnd/adventuring-gear/#basic-poison", or on the Tools page. Needs withBase(). */
export const itemHref = (i: { section: string; anchor: string }) =>
	`${(TOOL_SECTIONS as readonly string[]).includes(i.section) ? TOOLS_PAGE : GEAR_PAGE}#${i.anchor}`;
