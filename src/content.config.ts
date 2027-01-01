import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { file as astroFile, glob } from 'astro/loaders';
import { docsLoader, i18nLoader } from '@astrojs/starlight/loaders';
import { docsSchema, i18nSchema } from '@astrojs/starlight/schema';
import { parse } from 'yaml';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { Loader } from 'astro/loaders';
import { FRAME_IDS, SHELL_NAMES } from './lib/cyberpunk/acpa-frames';
import { AMMO_GROUPS, AMMO_TYPES, ATTACHMENT_GROUPS } from './lib/cyberpunk/plain-weapons';
import { APP_FONTS, APP_GROUPS, type AppFont } from './lib/cyberpunk/app-groups';
import { GEAR_GROUPS, HOME_GROUPS, BENCH_GROUPS } from './lib/cyberpunk/gear-groups';
import { NET_GEAR_GROUPS } from './lib/cyberpunk/net-gear-groups';
import { QUICKHACK_KIND_KEYS } from './lib/cyberpunk/quickhack-kinds';
import { INSTALL_TIMES, TECH_UPGRADE_GROUPS } from './lib/cyberpunk/tech-upgrade-groups';
import { ARMOR_GROUPS, ARMOR_PLACES } from './lib/cyberpunk/armor-groups';
import { FASHION_ITEMS } from './lib/cyberpunk/fashion-items';
import { UPGRADE_FITS, UPGRADE_GROUPS, VEHICLE_KINDS } from './lib/cyberpunk/vehicle-groups';
import { SECTIONS, TOOL_SECTIONS } from './lib/dnd/gear-sections';

/**
 * Astro's file() loader, for a YAML list. Astro's own only logs a file it can't read, and the site gets
 * published with that list empty. This one reads it first and stops the build, saying which file and line.
 */
function file(path: string, options?: { parser: (raw: string) => Record<string, unknown>[] }): Loader {
	const inner = options ? astroFile(path, options) : astroFile(path);
	return {
		...inner,
		load: async (context) => {
			try {
				const list = (options?.parser ?? parse)(await readFile(new URL(path, context.config.root), 'utf-8'));
				if (!Array.isArray(list)) throw new Error('it should be a list, with a - before each entry.');
			} catch (error) {
				throw new Error(`${path} can't be read: ${error instanceof Error ? error.message : error}`);
			}
			await inner.load(context);
		},
	};
}

const text = z.string().trim().min(1);
// A cell can be written as a dash (—) to mean "none", just like in the brew.
const cell = z.union([z.string(), z.number()]).transform((v) => String(v).trim());

/** The lists behind the Night City map (see the header of each file in src/content/cyberpunk/night-city/). */
const spot = z.tuple([z.number(), z.number()]);
const border = z.array(spot).min(3);
const cityList = (name: string) =>
	file(`./src/content/cyberpunk/night-city/${name}.yaml`, {
		parser: (raw) => (parse(raw) ?? []).map((entry: Record<string, unknown>, i: number) => ({ ...entry, id: String(i) })),
	});
const cityArea = { name: text, at: spot, short: text.optional() };
const cityPin = { name: text, kind: text, in: text.optional(), gang: text.optional(), short: text.optional() };

/** One weapon row. Unknown field names are an error, so typos get caught. */
const weapon = z.strictObject({
	name: text,
	title: text.optional(),
	cost: cell,
	damage: cell.optional(),
	weight: cell,
	range: cell.optional(),
	properties: cell.optional(),
	form_1: text.optional(),
	form_2: text.optional(),
});

/** One file in src/content/dnd/weapons/: a weapon group such as Axes. */
const weaponGroup = z.strictObject({
	name: text,
	type: z.enum(['Melee', 'Ranged', 'Switch']),
	order: z.number(),
	grants: text.optional(),
	tables: z
		.array(
			z.strictObject({
				heading: text,
				tier: z.enum(['Simple', 'Martial', 'Exotic']).optional(),
				grants: text.optional(),
				weapons: z.array(weapon).min(1),
			}),
		)
		.min(1),
});

/** One armor piece, a row of an armor table. Unknown field names are an error. */
const armorPiece = z.strictObject({
	name: text,
	structure: z.enum(['Light', 'Medium', 'Heavy']),
	cost: cell,
	/** "+1", or — for none. */
	ac: cell,
	/** A number, or — for none. */
	strength: cell,
	weight: cell,
	properties: cell.optional(),
});

/** One line of gear.yaml, tools.yaml, mounts-and-vehicles.yaml or trade-goods.yaml. Unknown field names are an error. */
const gear = z.strictObject({
	name: text,
	section: text,
	per: text.optional(),
	amount: text.optional(),
	cost: text,
	weight: text.optional(),
	speed: text.optional(),
	carries: text.optional(),
	opens: z.literal(true).optional(),
	summary: text.optional(),
	text: text.optional(),
});

/** Reads a YAML list file and gives each entry an id, for the file() loader. */
const listParser = (raw: string) =>
	(parse(raw) ?? []).map((entry: Record<string, unknown>, i: number) => ({ id: String(i), ...entry }));

/** One subrace card in the "choose one" row on a race page. */
const subrace = z.strictObject({
	/** Must match the subrace's heading on the page, so the card can jump to it. */
	name: text,
	/** The ability score line on the card, e.g. "Intelligence +1". Leave it out if the subrace gives none. */
	ability: text.optional(),
	/** One line on what the subrace gives you. */
	feature: text,
	/** For subraces of an official race written for one book's version: cards are grouped by it. */
	book: text.optional(),
});

/**
 * Extra frontmatter for pages in src/content/docs/: the race pages in dnd/races/, the feat
 * group pages in dnd/feats/ and the spell level pages in dnd/spells/. A misspelled field name stops the build, the same as in the other data files.
 */
const pageFields = z.object({
	/** true on a page with System Reference Document 5.1 material (stat blocks, a spell in brief…): the footer shows its attribution. */
	srd: z.literal(true).optional(),
	/**
	 * Marks a feat group page (dnd/feats/technique.mdx...). Its feats are the files in the folder of
	 * the same name in src/content/dnd/feats/. The page's description is the line shown under its title.
	 *   order: alphabetical   by name
	 *   order: by level       feats with no level first, then 4th, 8th...; by name within a level
	 */
	feats: z.strictObject({ order: z.enum(['alphabetical', 'by level']) }).optional(),
	/** A new race: its at-a-glance strip, and its card on /dnd/races/. */
	race: z
		.strictObject({
			/** One line for its card on /dnd/races/. */
			summary: text,
			ability: text,
			type: text,
			size: text,
			speed: text,
			languages: text,
			/** Extra boxes for the strip, e.g. - { label: Darkvision, value: 60 ft. } */
			more: z.array(z.strictObject({ label: text, value: text })).optional(),
			/**
			 * For an official race written out here (the Simic Hybrid): its book. The race goes under
			 * "Official Races" on /dnd/races/ instead of "New Races", and the strip shows the book.
			 */
			book: text.optional(),
		})
		.optional(),
	/** New subraces for an official race, like the Aasimar Subraces page: its card on /dnd/races/. */
	subraces_for: z.strictObject({ race: text, summary: text }).optional(),
	/** The subrace cards on the page. */
	subraces: z.array(subrace).optional(),
	/**
	 * Marks a spell level page (dnd/spells/cantrips.mdx, dnd/spells/1st-level.mdx...). Its spells are
	 * the files in the folder of the same name in src/content/dnd/spells/. level: 0 is cantrips.
	 */
	spells: z.strictObject({ level: z.number().int().min(0).max(9) }).optional(),
	/**
	 * Marks a class's spell list page (dnd/classes/voyager/spell-list.mdx...): <ClassSpellList />
	 * shows src/content/dnd/class-spells/<class>.yaml and the compendium spells the class gets.
	 */
	classSpells: z.strictObject({ class: z.string().trim().min(1) }).optional(),
	/**
	 * Marks an Echoes of Battle tier page (dnd/echoes/tier-1.mdx...). Its echoes are
	 * src/content/dnd/echoes/<this page's file name>.yaml.
	 */
	echoes: z.strictObject({ tier: z.number().int().min(1).max(4) }).optional(),
	/**
	 * Marks a subclass page (dnd/classes/artificer/bombardier.mdx...): its card and column on its
	 * class's overview. Its features are its ## headings followed by a line like
	 * *3rd-level Bombardier feature*.
	 * also: a feature that gives more at a level with no heading of its own, shown in Features by Level
	 * (the Seven Beasts' Animal Styles at 6th and 11th): { feature, level, label?, alt? }.
	 * variants: for a page that holds several subclasses of the same kind, each in its own
	 * <div class="ab-knight" data-element="..."> (the Elemental Knights' Air, Earth, Fire and Water
	 * Knight): { key, name, summary }. key is the div's data-element and the start of its headings'
	 * anchors (#air-elemental-secrets); name is what its feature lines say (*3rd-level Air Knight
	 * feature*); summary is its line on the page's chooser cards (<ElementPicker />).
	 */
	/**
	 * The buttons at the top of the warlock's Pact Boons page (dnd/classes/warlock/pact-boons.mdx), in
	 * order: pact is the pact's key in PACTS (src/lib/dnd/invocations.ts), which picks its colour and
	 * animation and the <div class="ab-pact-panel" data-pact="..."> it shows; summary is its line.
	 */
	pactBoons: z
		.array(
			z.strictObject({
				pact: text,
				summary: text,
			}),
		)
		.optional(),
	subclass: z
		.strictObject({
			class: text,
			summary: text,
			also: z
				.array(
					z.strictObject({
						/** One of the page's features, by its heading. */
						feature: text,
						level: z.number().int().min(1).max(20),
						/** What the table shows, if not the feature's name: "Animal Styles (two more)". */
						label: text.optional(),
						alt: z.strictObject({ level: z.number().int().min(1).max(20), who: text }).optional(),
					}),
				)
				.optional(),
			variants: z
				.array(
					z.strictObject({
						key: z.string().regex(/^[a-z]+$/, 'A short lowercase word: air, earth, fire…'),
						name: text,
						summary: text,
					}),
				)
				.min(2)
				.optional(),
		})
		.optional(),
});

/** The schools of magic a spell can belong to. */
const SCHOOLS = [
	'Abjuration',
	'Conjuration',
	'Divination',
	'Enchantment',
	'Evocation',
	'Illusion',
	'Necromancy',
	'Transmutation',
] as const;

/**
 * A spell on a class's own list (src/content/dnd/class-spells/). One with a card on this site
 * (same name, or the card: it names) takes its school and book from the card; the others need both.
 */
const classSpell = z.strictObject({
	name: text,
	level: z.number().int().min(0).max(9),
	/** The site's card it uses, when the name differs: an ALT version, e.g. Control Flame. */
	card: text.optional(),
	school: z.enum(SCHOOLS).optional(),
	/** A tag from the file's books:. */
	source: text.optional(),
});

/** What a spell can have, homebrew or from a book. Unknown field names are an error. */
const spellFields = z.strictObject({
	name: text,
	/** Abjuration, Conjuration... Leave it out until it's known. */
	school: z.enum(SCHOOLS).optional(),
	/** A restricted tradition: chronomancy, glintstone, graviturgy, hemomancy or Renaissance. */
	tradition: z.enum(['chronomancy', 'glintstone', 'graviturgy', 'hemomancy', 'Renaissance']).optional(),
	/**
	 * Hemomancy spells only: "blood price" if its text asks you to spend hit points, "tagged" if it
	 * doesn't (the server added the tag). Leave it out until it's checked against the book.
	 */
	hemomancy: z.enum(['blood price', 'tagged']).optional(),
	/** A blood price cantrip's own cost, as its text says, e.g. "1 hit point". */
	blood_cost: text.optional(),
	/** true for an ALT spell: an alternate version of a spell that already exists. */
	alt: z.boolean().optional(),
	/** The page in its book. */
	page: cell.optional(),
	casting_time: text.optional(),
	range: text.optional(),
	components: text.optional(),
	/** Write "Concentration, up to 1 minute" and the spell counts as concentration. */
	duration: text.optional(),
	/** true if it can be cast as a ritual. */
	ritual: z.boolean().optional(),
	/** The classes whose spell lists it's on, e.g. [Druid, Ranger]. */
	classes: z.array(text).optional(),
	/** Plain text from the spell's rules at its base level, e.g. "CON save" or "Melee spell attack". */
	attack_save: text.optional(),
	/** Plain text from the spell's rules at its base level, e.g. "2d6 fire, prone" or "Teleportation". */
	damage_effect: text.optional(),
	/** One line for the finder table, in our own words. *Italics* work. */
	summary: text.optional(),
});

/**
 * One requirement of a weapon or armor modification, for the "Fits your weapon" filter and the Forge
 * Planner (src/lib/dnd/forge-fit.ts). A modification's fits: is a list of these, and the item has
 * to meet every field of at least one of them. Property names are written as on the weapons
 * ("two-handed", "loading"); "ammunition" means a weapon that fires ammunition.
 */
const modCondition = z.strictObject({
	/** Weapons: its tier is one of these (firearms count as Exotic). */
	tier: z.array(z.enum(['Simple', 'Martial', 'Exotic'])).optional(),
	/** Weapons: a melee or a ranged weapon. */
	type: z.enum(['Melee', 'Ranged']).optional(),
	/** Weapons: it has every one of these properties... */
	all: z.array(text).optional(),
	/** ...at least one of these... */
	any: z.array(text).optional(),
	/** ...and none of these. */
	none: z.array(text).optional(),
	/** Weapons: it deals this damage type. */
	damage: z.enum(['bludgeoning', 'piercing', 'slashing']).optional(),
	/** Weapons: true for firearms only, false for anything but a firearm. */
	firearm: z.boolean().optional(),
	/** true: it has to be masterwork first (the Masterwork modification); false: it mustn't be. */
	masterwork: z.boolean().optional(),
	/** Armor: its structure is one of these. */
	structure: z.array(z.enum(['Light', 'Medium', 'Heavy'])).optional(),
	/** Armor: true if it has to be exotic, false if it mustn't be. */
	exotic: z.boolean().optional(),
});

/** What a modification changes that another modification's requirement can look at (Forge Planner). */
const modGives = z.strictObject({
	/** Weapons: its new tier (Martial, Exotic). */
	tier: z.enum(['Martial', 'Exotic']).optional(),
	add: z.array(text).optional(),
	remove: z.array(text).optional(),
	masterwork: z.boolean().optional(),
	/** Armor: it becomes exotic. */
	exotic: z.boolean().optional(),
	/** Weapons: damage of these types becomes this type (Spiked, Explosive). */
	damage: z.strictObject({ from: z.array(text), to: text }).optional(),
	/** Weapons: Weighted (Dwarven): it loses light, or gains heavy if it wasn't light. */
	weighted: z.boolean().optional(),
});

/** One weapon or armor modification. See the header of src/content/dnd/weapon-modifications.yaml. */
const modification = z.strictObject({
	name: text,
	rank: z.enum(['Basic', 'Apprentice', 'Journeyman', 'Master', 'Legendary']),
	/** The brew's Componente line; leave it out when it's "–". */
	requires: text.optional(),
	/** Its cost in gp, paid in materials. Leave it out when it has none. */
	cost: z.number().optional(),
	/** Shown instead of "<cost> gp" when the brew names what it's paid in. */
	cost_text: text.optional(),
	/** The material its cost is paid in, when it isn't the item's own: "silver" (Forge Planner). */
	paid_in: text.optional(),
	/** Its difficulty modifier: added to the crafting DC. */
	dc: z.number().int(),
	fits: z.array(modCondition).optional(),
	gives: modGives.optional(),
	/** Short line that goes in the table. *Italics* work here. */
	summary: text,
	/** The rules, in Markdown. */
	text: text,
});

/**
 * One version of a magic item that comes in several (each level of spell scroll): its own row in the
 * lists, with its own Tier and price, and a row in the table on the item's page.
 */
const magicItemVariant = z.strictObject({
	/** Its cell in the table's first column: "Cantrip", "1st". */
	name: text,
	/** Its name in the lists and the Loadout Planner: "Spell Scroll (1st Level)". */
	full: text,
	tier: z.number().int().min(0).max(4),
	/** In PdA (Soul Stones). Without one, it isn't in the Magic Shop yet. */
	price: z.number().int().min(0).optional(),
	/** Added after the price: "or 25 gp". */
	price_note: text.optional(),
	/** One line for the lists. */
	summary: text,
	/** The table's other columns, in order: { Save DC: 13, Attack Bonus: '+5' }. */
	table: z.record(z.string(), z.union([text, z.number()])).optional(),
	/** For an item whose rules change with its Tier: this version's rules, in Markdown. All of its variants have one, or none. */
	text: text.optional(),
	/** When it differs from the item's. */
	attunement: z.union([z.literal(true), text]).optional(),
	/** This version's stat block, in Markdown with HTML. */
	extra: text.optional(),
	/** This version's "On the Torre de Akkadia" box, in Markdown. */
	server: text.optional(),
	/** Filled in by the loader: the Markdown fields above rendered as HTML. */
	html: z.record(z.string(), z.string()).optional(),
});

/** A magic item in one of the kind files (src/content/dnd/consumables.yaml, scrolls.yaml); see their headers. */
const magicItem = z.strictObject({
	name: text,
	/** Not for an item with variants: each variant has its own. */
	tier: z.number().int().min(0).max(4).optional(),
	/** In PdA (Soul Stones). Not for an item with variants. An item without a price isn't in the Magic Shop yet. */
	price: z.number().int().min(0).optional(),
	/** Added after the price: "for 20 arrows". */
	price_note: text.optional(),
	/** The heading of the variants table's first column: "Spell Level". */
	variant_label: text.optional(),
	variants: z.array(magicItemVariant).optional(),
	/** true when the page has System Reference Document 5.1 material: the footer shows its attribution. */
	srd: z.literal(true).optional(),
	/** Tags: permanent parts of the item, as in the shop's Tag column (Mechanical, Cute, Stackable…). */
	tags: z.array(text).optional(),
	/** The type line without rarity: "Wondrous item", "Potion". */
	type: text,
	/** true, how the book finishes "requires attunement" ("by a spellcaster"), or "optional". */
	attunement: z.union([z.literal(true), text]).optional(),
	/** HB or a key of BOOKS in src/lib/dnd/magic-items.ts (checked there). */
	book: text,
	/** One line for the tables. */
	summary: text,
	/** The rules, in Markdown. Can be left out when every variant has its own text. */
	text: text.optional(),
	/** What the server adds, in Markdown. */
	server: text.optional(),
	/** Extras after the rules, in Markdown with HTML: stat blocks, an "in brief" box. */
	extra: text.optional(),
	/** Filled in by the loader: the fields above rendered as HTML. */
	html: z.record(z.string(), z.string()).optional(),
});

/**
 * Loads a YAML list whose entries each have a Markdown `text:` (src/content/dnd/invocations.yaml and
 * src/content/dnd/infusions.yaml), and renders each text with the site's Markdown processor, so it
 * gets the same condition links, base-path links and HTML as a Markdown page. Each entry's id is its
 * position in the list.
 *
 * With `fields`, those fields are rendered the same way too (each one that an entry has) and handed
 * to the entry as html: { <field>: '<p>…</p>' }. src/content/dnd/materials.yaml uses this for a
 * material's lore and its weapon and armor effects. An entry's variants (a magic item's Tiers) or options
 * (a room modification's traps) that have a text: of their own get html: { text, extra, server } the same way.
 */
function markdownListLoader(path: string, fields: string[] = []): Loader {
	return {
		name: 'akkadia-markdown-list',
		load: async ({ store, parseData, renderMarkdown, generateDigest, watcher, config }) => {
			const url = new URL(path, config.root);
			const sync = async () => {
				const raw = await readFile(url, 'utf-8');
				const list: Record<string, unknown>[] = parse(raw) ?? [];
				store.clear();
				for (const [i, entry] of list.entries()) {
					const id = String(i);
					const name = encodeURIComponent(String(entry.name));
					const html: Record<string, string> = {};
					for (const field of fields) {
						if (entry[field] == null) continue;
						const fileURL = new URL(`#${name}-${field}`, url);
						html[field] = (await renderMarkdown(String(entry[field]), { fileURL })).html;
					}
					const versions = (entry.variants ?? entry.options ?? entry.moves ?? entry.role_upgrades) as Record<string, unknown>[] | undefined;
					if (versions?.some((v) => v.text != null)) {
						for (const v of versions) {
							const rendered: Record<string, string> = {};
							for (const field of ['text', 'extra', 'server']) {
								if (v[field] == null) continue;
								const fileURL = new URL(`#${name}-${encodeURIComponent(String(v.name))}-${field}`, url);
								rendered[field] = (await renderMarkdown(String(v[field]), { fileURL })).html;
							}
							v.html = rendered;
						}
					}
					const data = await parseData({ id, data: fields.length ? { ...entry, html } : entry });
					const body = String(entry.text ?? '');
					// The #name keeps each entry its own document for the condition links (first mention each).
					const rendered = await renderMarkdown(body, { fileURL: new URL(`#${name}`, url) });
					store.set({ id, data, body, rendered, digest: generateDigest({ entry, i }) });
				}
			};
			await sync();
			const file = fileURLToPath(url);
			watcher?.add(file);
			watcher?.on('change', (changed) => {
				if (changed === file) void sync();
			});
		},
	};
}

/** The types of material a room can be built with. */
const buildingType = z.enum(['Wood', 'Stone', 'Metal', 'Cloth', 'Gems', 'Essences', 'Catalysts', 'Cooking ingredients']);

/** A number on a cyberpet's sheet, or one for each of its two versions. */
const petNumber = z.union([z.number().int().positive(), z.tuple([z.number().int().positive(), z.number().int().positive()])]);

/** How hard a Cyberpunk item is to get: always written in its data, never worked out from its price. */
const RARITIES = ['Cheap', 'Everyday', 'Costly', 'Premium', 'Expensive', 'V. Expensive', 'Luxury', 'Super Luxury'] as const;
export const collections = {
	/** src/content/i18n/es.json: Starlight's own words in Spanish, where ours differ. */
	i18n: defineCollection({ loader: i18nLoader(), schema: i18nSchema() }),

	/** The Spanish words of the combat options and conditions. Everything else comes from the English file of the same name. */
	dndCombatOptionsEs: defineCollection({
		loader: glob({ pattern: '*.md', base: './src/content/es/dnd/combat-options' }),
		schema: z.strictObject({ name: text, summary: text }),
	}),
	dndConditionsEs: defineCollection({
		loader: glob({ pattern: '*.md', base: './src/content/es/dnd/conditions' }),
		schema: z.strictObject({ name: text }),
	}),

	docs: defineCollection({ loader: docsLoader(), schema: docsSchema({ extend: pageFields }) }),

	dndWeapons: defineCollection({
		loader: glob({ pattern: '*.{yaml,yml}', base: './src/content/dnd/weapons' }),
		schema: weaponGroup,
	}),

	dndProperties: defineCollection({
		loader: glob({ pattern: '*.md', base: './src/content/dnd/properties' }),
		schema: z.strictObject({
			name: text,
			/** For "(Special, Attack Action)" properties: what using it costs. */
			special: text.optional(),
			/** Extra names this entry answers to, e.g. Two-handed and Versatile. */
			covers: z.array(text).optional(),
			/** Entries to show right after this one on weapon pages. */
			related: z.array(text).optional(),
			/** Shield-only properties (no weapon uses them yet). */
			shield: z.boolean().optional(),
		}),
	}),

	dndBombs: defineCollection({
		loader: glob({ pattern: '*.md', base: './src/content/dnd/bombs' }),
		schema: z.strictObject({ name: text, cost: cell, damage: cell, save: cell }),
	}),

	/** src/content/dnd/armor/<slot>.yaml: one file per armor slot (Underlay, Mesolay...), shown on /dnd/armor/tables/. */
	dndArmor: defineCollection({
		loader: glob({ pattern: '*.{yaml,yml}', base: './src/content/dnd/armor' }),
		schema: z.strictObject({
			/** The table's heading: "Underlay", "Cloaks". */
			name: text,
			/** The name for one piece, when it differs from the heading: "Cloak". */
			slot: text.optional(),
			/** Its place in the set builder and on the tables page: 1 is first. */
			order: z.number(),
			pieces: z.array(armorPiece).min(1),
		}),
	}),

	/** src/content/dnd/armor-properties/*.md: one file per armor property, shown on /dnd/armor/properties/. */
	dndArmorProperties: defineCollection({
		loader: glob({ pattern: '*.md', base: './src/content/dnd/armor-properties' }),
		schema: z.strictObject({
			name: text,
			/** For "(Special, Attack Action)" properties: what using it costs. */
			special: text.optional(),
		}),
	}),

	/** src/content/dnd/armor-layers.yaml: the Armor Layers paragraphs (see its header). */
	dndArmorLayers: defineCollection({
		loader: file('./src/content/dnd/armor-layers.yaml', { parser: listParser }),
		schema: z.strictObject({
			id: z.string(),
			name: text,
			slots: z.array(text).min(1),
			text: text,
			magic: text.optional(),
		}),
	}),

	/** src/content/dnd/armor-structures.yaml: the Armor Structures table and paragraphs (see its header). */
	dndArmorStructures: defineCollection({
		loader: file('./src/content/dnd/armor-structures.yaml', { parser: listParser }),
		schema: z.strictObject({
			id: z.string(),
			name: z.enum(['Light', 'Medium', 'Heavy']),
			frame: text,
			proficiency: text,
			dex: text,
			text: text,
		}),
	}),

	/** src/content/dnd/combat-options/*.md: one file per combat option, shown on /dnd/combat-options/. */
	dndCombatOptions: defineCollection({
		loader: glob({ pattern: '*.md', base: './src/content/dnd/combat-options' }),
		schema: z.strictObject({
			name: text,
			/** Which group it's listed under on the page. */
			category: z.enum([
				'Melee Strikes',
				'Ranged Actions',
				'Special Actions',
				'Movement Actions',
				'Stealth Actions',
				'Melee Reactions',
			]),
			/** Its place inside the group: 1 is first. */
			order: z.number(),
			/** The line under the name, as in the brew: "Attack · Not Finesse · Superiority". */
			uses: text,
			/** One line for the finder table and weapon pages. */
			summary: text,
			/** Properties that let a weapon use the option even if it doesn't meet the requirement. */
			unlocked_by: z.array(text).optional(),
		}),
	}),

	/**
	 * src/content/dnd/feats/<group>/*.md: one file per feat. The folder is its group, and must match a
	 * group page in src/content/docs/dnd/feats/ (technique/ -> technique.mdx).
	 */
	dndFeats: defineCollection({
		loader: glob({ pattern: '**/*.md', base: './src/content/dnd/feats' }),
		schema: z.strictObject({
			name: text,
			/** As written under the feat's name, without "Prerequisite:". Leave it out if there is none. */
			prerequisite: text.optional(),
			/** A shorter version for the finder table, as in the brew's at-a-glance tables. */
			short_prerequisite: text.optional(),
			/** The +1 column: the ability score the feat increases, e.g. Str/Dex/Con, or Any. */
			asi: text.optional(),
			/** One line for the finder table. *Italics* work. */
			summary: text,
			/**
			 * Feats named in the prerequisite, linked there and drawn in the group's prerequisite tree.
			 * With more than one, any of them is enough ("Battlechef or Culinarian feat").
			 * A name that isn't a feat on the site must be listed as a core-rules feat in src/lib/dnd/feats.ts.
			 */
			requires: z.array(text).optional(),
		}),
	}),

	/**
	 * src/content/dnd/spells/homebrew/<level>/*.md: one file per homebrew spell, its text below the
	 * frontmatter. The folder is its level, and must match a level page in src/content/docs/dnd/spells/
	 * (1st-level/ -> 1st-level.mdx).
	 */
	dndSpells: defineCollection({
		loader: glob({ pattern: '**/*.md', base: './src/content/dnd/spells/homebrew' }),
		schema: spellFields.extend({
			school: z.enum(SCHOOLS),
			casting_time: text,
			range: text,
			components: text,
			duration: text,
			classes: z.array(text).min(1),
			summary: text,
		}),
	}),

	/**
	 * src/content/dnd/spells/books/<level>.yaml: the spells from the books, one file per level
	 * (1st-level.yaml -> 1st-level.mdx). Fill in each spell's details as its book comes in.
	 */
	dndBookSpells: defineCollection({
		loader: glob({ pattern: '*.{yaml,yml}', base: './src/content/dnd/spells/books' }),
		schema: z.strictObject({
			spells: z.array(
				spellFields.extend({
					/** A tag from src/content/dnd/spell-sources.yaml: VSS, TEaB... */
					source: text,
					/**
					 * Optional: the spell's full text, written as a YAML block (text: |). With it, the card
					 * shows the text the way a homebrew spell's does, instead of "Full text: <book>".
					 */
					text: text.optional(),
				}),
			),
		}),
	}),

	/** src/content/dnd/expanded-access.yaml: classes that get whole groups of spells (see its header). */
	dndExpandedAccess: defineCollection({
		loader: file('./src/content/dnd/expanded-access.yaml', {
			parser: (raw) =>
				(parse(raw) ?? []).map((entry: Record<string, unknown>, i: number) => ({ id: String(i), ...entry })),
		}),
		schema: z.strictObject({
			id: z.string(),
			class: text,
			rule: text,
			lists: z.array(text).optional(),
			schools: z.array(z.enum(SCHOOLS)).optional(),
			name_contains: z.array(text).optional(),
			ritual: z.boolean().optional(),
			max_level: z.number().int().min(0).max(9).optional(),
			except_sources: z.array(text).optional(),
		}),
	}),

	/**
	 * src/content/dnd/class-spells/<class>.yaml: a class's own spell list, for a class whose brew
	 * has one (the Voyager). Shown by <ClassSpellTools /> and <ClassSpellTable /> on the class's
	 * spell list page, together with the compendium spells it gets (see the file's header).
	 */
	dndClassSpells: defineCollection({
		loader: glob({ pattern: '*.{yaml,yml}', base: './src/content/dnd/class-spells' }),
		schema: z.strictObject({
			class: text,
			/** Expanded Access spells from the compendium show up to this level (its highest spell slot). */
			max_level: z.number().int().min(0).max(9),
			/** The books of the spells that have no card on this site: tag and full name. */
			books: z.record(text, text).default({}),
			/** Its own list's spells beyond the compendium's (none yet for the book classes). */
			spells: z.array(classSpell).default([]),
			/** Spells some characters of the class get, with a "pick yours" filter (the voyager's spirits). */
			groups: z
				.strictObject({
					/** The picker's label: "Your spirits". */
					label: text,
					/** The filter chip for all of them: "Spirits". */
					chip: text,
					/** Where the choice is kept on a device (localStorage). */
					storage: text,
					items: z.array(z.strictObject({ name: text, href: text, spells: z.array(classSpell).min(1) })).min(1),
				})
				.optional(),
		}),
	}),

	/** src/content/dnd/spell-sources.yaml: the books the spells come from. */
	dndSpellSources: defineCollection({
		loader: file('./src/content/dnd/spell-sources.yaml', {
			parser: (raw) =>
				(parse(raw) ?? []).map((entry: Record<string, unknown>, i: number) => ({ id: String(i), ...entry })),
		}),
		schema: z.strictObject({ id: z.string(), tag: text, name: text }),
	}),

	/** src/content/dnd/classes.yaml: the class list on /dnd/classes/. */
	dndClasses: defineCollection({
		loader: file('./src/content/dnd/classes.yaml', {
			parser: (raw) =>
				(parse(raw) ?? []).map((entry: Record<string, unknown>, i: number) => ({ id: String(i), ...entry })),
		}),
		// strictObject so a misspelled field name stops the build (id is added by the parser above).
		schema: z.strictObject({
			id: z.string(),
			name: text,
			role: z.enum(['Martial', 'Half Caster', 'Full Caster']),
			summary: text,
			/** The class's own pages on the site, if it has them: /dnd/classes/artificer/. */
			href: text.optional(),
		}),
	}),

	/**
	 * src/content/dnd/items/*.md: one file per mundane item of the server's own (not whetblades), its text
	 * below the frontmatter. Shown on /dnd/adventuring-gear/ in its section, beside the book's gear (gear.yaml).
	 */
	dndItems: defineCollection({
		loader: glob({ pattern: '*.md', base: './src/content/dnd/items' }),
		schema: z.strictObject({
			name: text,
			/** The part of the table it's in: one of SECTIONS, or of TOOL_SECTIONS for the Tools page (src/lib/dnd/gear-sections.ts). */
			section: z.enum([...SECTIONS, ...TOOL_SECTIONS]),
			/** The line under its name, as in the brew: "Alchemical concoction". */
			kind: text,
			/** As in the brew: "200 gp". Leave it out if it has none. */
			cost: cell.optional(),
			/** "15 lb.", when it's known. */
			weight: text.optional(),
			/** For gear the Magic Shop also sells: its price in PdA, its Tier (which sets its loadout slots), and its book. */
			shop: z.strictObject({ pda: z.number().int().min(1), tier: z.number().int().min(0).max(4), book: text }).optional(),
			/** Its place inside the section: 1 is first. */
			order: z.number(),
			/** One line for its row, in our own words. */
			summary: text,
			/** Short tags under its name, in our own words: [Action, Thrown 20 ft.]. */
			quick: z.array(text).optional(),
		}),
	}),

	/**
	 * The book's gear (SRD 5.1), one file per page: gear.yaml → /dnd/adventuring-gear/, tools.yaml → /dnd/tools/,
	 * mounts-and-vehicles.yaml and trade-goods.yaml. gear.yaml's header explains the fields; src/lib/dnd/gear.ts
	 * puts them together with the server's own items and checks them.
	 */
	dndGear: defineCollection({ loader: markdownListLoader('./src/content/dnd/gear.yaml'), schema: gear }),
	dndTools: defineCollection({ loader: markdownListLoader('./src/content/dnd/tools.yaml'), schema: gear }),
	dndMounts: defineCollection({ loader: markdownListLoader('./src/content/dnd/mounts-and-vehicles.yaml'), schema: gear }),
	dndTradeGoods: defineCollection({ loader: markdownListLoader('./src/content/dnd/trade-goods.yaml'), schema: gear }),

	/** src/content/dnd/whetblades.yaml: the whetblades and their affinities (see its header). */
	dndWhetblades: defineCollection({
		loader: file('./src/content/dnd/whetblades.yaml', { parser: listParser }),
		schema: z.strictObject({
			id: z.string(),
			name: text,
			kind: text,
			cost: cell.optional(),
			affinities: z.array(z.strictObject({ name: text, text: text })).min(1),
		}),
	}),

	/**
	 * src/content/dnd/echoes/tier-<n>.yaml: the Echoes of Battle of one tier (see the header of each
	 * file). Every echo gets its own page at /dnd/echoes/tier-<n>/<name>/.
	 */
	dndEchoes: defineCollection({
		loader: glob({ pattern: '*.{yaml,yml}', base: './src/content/dnd/echoes' }),
		schema: z.strictObject({
			tier: z.number().int().min(1).max(4),
			echoes: z
				.array(
					z.strictObject({
						name: text,
						/** The brew's "Applicable to" line. */
						applicable: text,
						/** Which weapons can hold it, for the finder (see the file's header). */
						fits: z.array(text).min(1),
						except: z.array(text).optional(),
						uses: z.enum(['Action', 'Bonus action', 'Reaction', 'With an attack', 'Free', 'Not stated']),
						duration: text.optional(),
						unlimited: z.boolean().optional(),
						/** One line for the tables and the finder, in our own words. *Italics* work. */
						summary: text,
						/** The rules, as in the brew. Paragraphs, "- " lists, *italics* and **bold** work. */
						text: text,
					}),
				)
				.min(1),
		}),
	}),

	/**
	 * src/content/dnd/grafts/tier-<n>.yaml: every graft on sale at one tier (see the header of each
	 * file). The server's own grafts, and book grafts given text, get a page at /dnd/grafts/<name>/,
	 * one page for all its tiers.
	 */
	dndGrafts: defineCollection({
		loader: glob({ pattern: '*.{yaml,yml}', base: './src/content/dnd/grafts' }),
		schema: z.strictObject({
			tier: z.number().int().min(0).max(4),
			grafts: z
				.array(
					z.strictObject({
						name: text,
						/** Where it goes in your body, as in the brew's table: Internal, Head, Torso, limbs... */
						slot: text,
						/** In PdA (Soul Stones). */
						price: z.number().int().min(0),
						/** Another way to pay, shown after the price: "or 100 gp". */
						price_note: text.optional(),
						/** The proficiency the person installing it needs; Itself for a symbiote, which bonds on its own. */
						installer: z.enum(['Medicine', "Tinker's tools", 'Arcana', "Calligrapher's supplies", 'Itself']),
						/** true if you can install it yourself. */
						self: z.boolean().optional(),
						/** HB for the server's own; the others are described in their books. */
						book: z.enum(['HB', 'ERLW', 'TCE', 'VSS', 'XGE']),
						/** For the finder's chips: one to three. */
						tags: z.array(z.enum(['Offense', 'Defense', 'Mobility', 'Stealth', 'Social', 'Utility'])).min(1).max(3),
						/** The table's one line on what it does. "Stackable." at the end: it can be installed more than once. */
						effect: text,
						/** Grafts with a page only: the slot as the graft's own line words it, if different. */
						type: text.optional(),
						/** Grafts with a page only: what a harvested graft must come from (the book's Donor line). */
						donor: text.optional(),
						/** Grafts with a page only: an awakening group it lets you count as (Tier I and up, never cybernetic or symbiote). */
						counts_as: text.optional(),
						/** Grafts with a page only: a graft it requires, by name. */
						needs: text.optional(),
						/** Grafts with a page only: you can choose to attune to it. */
						attunement: z.literal('optional').optional(),
						/** The rules, word for word. Every server graft has it; a book graft that has it gets a page too. */
						text: text.optional(),
					}),
				)
				.min(1),
		}),
	}),

	/**
	 * src/content/dnd/conditions/<name>.md: one condition each, shown on /dnd/conditions/ and in the
	 * popup that opens when a condition's name is tapped anywhere on the site.
	 *   group: Server (the server's own) or Core (the core rules, from the SRD 5.1)
	 *   order: where a Server condition goes on the page (Core ones are A to Z)
	 */
	dndConditions: defineCollection({
		loader: glob({ pattern: '*.md', base: './src/content/dnd/conditions' }),
		schema: z.strictObject({
			name: text,
			group: z.enum(['Server', 'Core']),
			order: z.number().optional(),
		}),
	}),

	/**
	 * src/content/dnd/invocations.yaml: the eldritch invocations for the warlock (see the file's
	 * header). Shown on /dnd/classes/warlock/invocations/ and under each pact on the Pact Boons page.
	 */
	dndInvocations: defineCollection({
		loader: markdownListLoader('./src/content/dnd/invocations.yaml'),
		schema: z.strictObject({
			name: text,
			/** The brew's prerequisite line, without "Prerequisite:". */
			prerequisite: text.optional(),
			/** Short line that goes in the table. */
			summary: text,
			/** For the "Works with" filter: keys of WORKS_WITH in src/lib/dnd/invocations.ts. */
			affects: z.array(text).optional(),
			/** For the "Patron type" filter: keys of PATRON_TYPES in src/lib/dnd/invocations.ts. */
			patrons: z.array(text).optional(),
			/** The rules, in Markdown. */
			text: text,
		}),
	}),

	/**
	 * src/content/dnd/discoveries.yaml: the alchemist's discoveries (see the file's header). Shown on
	 * /dnd/classes/alchemist/discoveries/.
	 */
	dndDiscoveries: defineCollection({
		loader: markdownListLoader('./src/content/dnd/discoveries.yaml'),
		schema: z.strictObject({
			name: text,
			/** The alchemist level it needs, if any. */
			level: z.number().int().min(5).max(20).optional(),
			/** The Field of Study it needs, if any (FIELDS in src/lib/dnd/alchemist.ts). */
			field: z.enum(['Apothecary', 'Dynamo Engineer', 'Mad Bomber', 'Mutagenist', 'Ooze Rancher', 'Venomsmith', 'Xenoalchemist']).optional(),
			/** Short line that goes in the table. *Italics* work here. */
			summary: text,
			/** The rules, in Markdown. */
			text: text,
		}),
	}),

	/**
	 * src/content/dnd/structures.yaml, rooms.yaml and room-modifications.yaml: what you can build (see the files'
	 * headers and src/lib/dnd/buildings.ts). Each entry has its own page under /dnd/buildings/.
	 */
	dndStructures: defineCollection({
		loader: markdownListLoader('./src/content/dnd/structures.yaml', ['text']),
		schema: z.strictObject({
			name: text,
			points: z.number().int().min(0),
			flavor: text,
			room: text.optional(),
			text: text,
			html: z.record(z.string(), z.string()).optional(),
		}),
	}),
	dndRooms: defineCollection({
		loader: markdownListLoader('./src/content/dnd/rooms.yaml', ['text', 'before', 'after']),
		schema: z.strictObject({
			name: text,
			flavor: text,
			kind: z.enum(['simple', 'equipped', 'big', 'dock', 'planar']),
			trade: z.enum(['smith', 'builder', 'merchant', 'host', 'herbalist', 'scholar', 'priest', 'soldier', 'beast keeper', 'sailor', 'occultist']),
			takes: z.array(buildingType).min(1),
			many: z.boolean().optional(),
			needs: text.optional(),
			also: text.optional(),
			gives: z.array(z.enum(['gold', 'materials', 'crafting', 'learning', 'boon', 'defense', 'travel'])),
			home: z.array(text).optional(),
			summary: text,
			text: text.optional(),
			before: text.optional(),
			boons: z.array(z.strictObject({ classes: z.array(text), who: text, gets: text })).optional(),
			after: text.optional(),
			html: z.record(z.string(), z.string()).optional(),
		}),
	}),
	dndRoomMods: defineCollection({
		loader: markdownListLoader('./src/content/dnd/room-modifications.yaml', ['text']),
		schema: z.strictObject({
			name: text,
			flavor: text,
			/** A room in rooms.yaml, or any, or any two. */
			room: text,
			days: z.number().int().min(1),
			needs: text.optional(),
			/** Left out when each option has its own (src/lib/dnd/buildings.ts checks it). */
			materials: z.array(z.strictObject({ type: text, count: z.number().int().min(1), link: text.optional() })).min(1).optional(),
			summary: text.optional(),
			text: text,
			/** It has System Reference Document text, so its page shows the SRD line at the bottom. */
			srd: z.literal(true).optional(),
			/** What one option is called: Trap. */
			option: text.optional(),
			options: z
				.array(
					z.strictObject({
						name: text,
						takes: z.array(buildingType).min(1),
						count: z.number().int().min(1),
						/** When count buys one of several (an unseen servant): what one is, and the most a room can have. */
						each: z.strictObject({ what: text, max: z.number().int().min(2) }).optional(),
						needs: text.optional(),
						summary: text,
						text: text,
						html: z.record(z.string(), z.string()).optional(),
					}),
				)
				.min(2)
				.optional(),
			html: z.record(z.string(), z.string()).optional(),
		}),
	}),

	dndInfusions: defineCollection({
		loader: markdownListLoader('./src/content/dnd/infusions.yaml'),
		schema: z.strictObject({
			name: text,
			/** The artificer level it needs (the brew's "Nth-Level Infusions" heading). */
			level: z.number().int().min(2).max(20),
			/** The brew's Item line, without "Item:". */
			item: text,
			/** For the Item filter: INFUSION_KINDS in src/lib/dnd/infusions.ts. */
			kind: z.enum(['Armor', 'Weapons', 'Worn gear', 'Gadgets']),
			/** One line for the table, as in the brew's tables. *Italics* work. */
			effect: text,
			/** The rules, in Markdown. */
			text: text,
		}),
	}),

	/**
	 * src/content/dnd/materials.yaml: the named materials (see the file's header), one box each on
	 * their type's page under /dnd/crafting/materials/.
	 */
	dndMaterials: defineCollection({
		loader: markdownListLoader('./src/content/dnd/materials.yaml', ['lore', 'weapons', 'armor', 'corruption']),
		schema: z.strictObject({
			name: text,
			/** Its type: MATERIAL_TYPES in src/lib/dnd/materials.ts, each with its own page (TYPE_PAGES). */
			type: z.enum(['Metal', 'Wood', 'Cloth', 'Gems', 'Essences', 'Catalysts']),
			/** A few lines about it, in Markdown, shown in its box. */
			lore: text.optional(),
			/** What it does to a weapon made from it, in Markdown. */
			weapons: text.optional(),
			/** What it does to armor made from it, in Markdown. */
			armor: text.optional(),
			/** Its row on the Material Modifiers table (Weapons and Armor): added to the DC... */
			dc: z.number().int().optional(),
			/** ...and the multipliers for the cost and the time. Leave all three out if it has none. */
			cost: z.number().positive().optional(),
			time: z.number().positive().optional(),
			/** Catalysts: the sin it carries ("Wrath"), its color, a few keywords, and how a creature
			 * that gives in too far starts to look or act (Markdown). Its lore: is how the sin feels. */
			sin: text.optional(),
			color: z.enum(['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'purple', 'white', 'black']).optional(),
			keywords: z.array(text).optional(),
			corruption: text.optional(),
			/** Catalysts used as extra catalysts in alchemy: what the dice are ("fire damage when the potion
			 * breaks (or is consumed)"), and the dice and DC it adds at Tier 1, 2, 3 and 4. */
			alchemy: z
				.strictObject({
					effect: text,
					dice: z.array(text).length(4),
					dc: z.array(z.number().int()).length(4),
				})
				.optional(),
			/** Filled in by the loader: lore, weapons, armor and corruption as HTML. */
			html: z.record(z.string(), z.string()),
		}),
	}),

	/** src/content/dnd/alchemy-modifiers.yaml: the Alchemical Modifiers table (see its header). */
	dndAlchemyModifiers: defineCollection({
		loader: markdownListLoader('./src/content/dnd/alchemy-modifiers.yaml'),
		schema: z.strictObject({
			name: text,
			dc: z.number().int(),
			catalysts: z.number().int().positive().optional(),
			needs: z.strictObject({ catalyst: text, tier: z.number().int().min(1).max(4) }).optional(),
			text: text,
		}),
	}),

	/** src/content/dnd/forging.yaml: the Weapon Creation and Armor Creation tables (see its header). */
	dndForging: defineCollection({
		loader: file('./src/content/dnd/forging.yaml', { parser: listParser }),
		schema: z.strictObject({
			id: z.string(),
			kind: z.enum(['weapon', 'armor']),
			name: text,
			groups: z.array(text).optional(),
			tier: z.enum(['Simple', 'Martial', 'Exotic']).optional(),
			structure: z.enum(['Light', 'Medium', 'Heavy']).optional(),
			hours: z.number().positive(),
			dc: z.number().int(),
		}),
	}),

	/** src/content/dnd/weapon-modifications.yaml (see its header), on /dnd/crafting/weapon-modifications/. */
	dndWeaponMods: defineCollection({
		loader: markdownListLoader('./src/content/dnd/weapon-modifications.yaml'),
		schema: modification,
	}),

	/** src/content/dnd/armor-modifications.yaml (see its header), on /dnd/crafting/armor-modifications/. */
	dndArmorMods: defineCollection({
		loader: markdownListLoader('./src/content/dnd/armor-modifications.yaml'),
		schema: modification,
	}),

	/** src/content/dnd/recipes.yaml: the cooking recipes (see its header), on /dnd/crafting/recipes/. */
	dndRecipes: defineCollection({
		loader: markdownListLoader('./src/content/dnd/recipes.yaml'),
		schema: z.strictObject({
			name: text,
			kind: z.enum(['Feast', 'Ration', 'Snack']),
			tier: z.number().int().min(1).max(4),
			makes: z.number().int().positive().optional(),
			materials: z.array(text).min(1),
			needs: z.array(z.enum(['fresh', 'meat', 'fish', 'catalyst', 'essence', 'ration'])),
			hours: z.number().positive(),
			dc: z.number().int(),
			summary: text,
			text: text,
		}),
	}),

	/** src/content/dnd/awakening-groups.yaml (see its header): the groups races belong to, on /dnd/awakenings/. */
	dndAwakeningGroups: defineCollection({
		loader: file('./src/content/dnd/awakening-groups.yaml', { parser: listParser }),
		schema: z.strictObject({
			id: z.string(),
			name: text,
			/** A group every race is in (General): it has no races list. */
			everyone: z.literal(true).optional(),
			/** "Race" or "Race (Subrace)". */
			races: z.array(text).min(1).optional(),
		}),
	}),

	/** src/content/dnd/awakenings.yaml (see its header): each group's awakenings, on /dnd/awakenings/. */
	dndAwakenings: defineCollection({
		loader: markdownListLoader('./src/content/dnd/awakenings.yaml'),
		schema: z.strictObject({
			name: text,
			/** A group's name from awakening-groups.yaml, or a list of them for one in several groups (any is enough). */
			group: z.union([text, z.array(text).min(2)]),
			/** What it needs besides its group, without "Prerequisite:". */
			prerequisite: text.optional(),
			/** A group's name it lets you count as. */
			counts_as: text.optional(),
			/** The awakenings its prerequisite names, written there the same way. */
			requires: z.array(text).min(1).optional(),
			/** One line for the table. */
			summary: text,
			/** The rules, in Markdown. */
			text: text,
		}),
	}),

	/** src/content/dnd/consumables.yaml (see its header): magic items used up when used, in src/lib/dnd/magic-items.ts. */
	dndConsumables: defineCollection({
		loader: markdownListLoader('./src/content/dnd/consumables.yaml', ['server', 'extra']),
		schema: magicItem,
	}),

	/** src/content/dnd/scrolls.yaml (see its header): spell scrolls and runes, in src/lib/dnd/magic-items.ts. */
	dndScrolls: defineCollection({
		loader: markdownListLoader('./src/content/dnd/scrolls.yaml', ['server', 'extra']),
		schema: magicItem,
	}),

	/** src/content/dnd/permanent.yaml (see its header): permanent magic items, in src/lib/dnd/magic-items.ts. */
	dndPermanent: defineCollection({
		loader: markdownListLoader('./src/content/dnd/permanent.yaml', ['server', 'extra']),
		schema: magicItem,
	}),

	/** src/content/cyberpunk/martial-arts.yaml (see its header): the homebrew martial arts styles, in src/lib/cyberpunk/martial-arts.ts. */
	cpMartialArts: defineCollection({
		loader: markdownListLoader('./src/content/cyberpunk/martial-arts.yaml'),
		schema: z.strictObject({
			name: text,
			art: z.enum(['hand', 'kick', 'combat', 'control', 'weapon', 'borg', 'gun']),
			fights_with: z.array(text).min(1),
			/** One line for the table. */
			summary: text,
			text: text.optional(),
			moves: z
				.array(
					z.strictObject({
						name: text,
						/** The move's flavor, above its requirement. */
						line: text.optional(),
						requirement: text.optional(),
						/** The rules, in Markdown. Leave it out if the requirement says it all. */
						text: text.optional(),
						/** Filled in by the loader. */
						html: z.record(z.string(), z.string()).optional(),
					}),
				)
				.min(1),
		}),
	}),

	/** src/content/ffrpg/advantages.yaml (see its header): FFRPG 3e's Advantages and Disadvantages, in src/lib/ffrpg/traits.ts. */
	ffAdvantages: defineCollection({
		loader: markdownListLoader('./src/content/ffrpg/advantages.yaml'),
		schema: z.strictObject({
			name: text,
			kind: z.enum(['advantage', 'disadvantage']),
			/** The cost line without "Points": "2 to 5", "1, 2, 4, or 5". */
			points: text,
			/** Short line that goes in the table. */
			summary: text,
			/** The rules, in Markdown (the book's words). */
			text: text,
		}),
	}),

	/** src/content/cyberpunk/hq-improvements.yaml (see its header): the Headquarters Improvements, in src/lib/cyberpunk/hq.ts. */
	cpHqImprovements: defineCollection({
		loader: markdownListLoader('./src/content/cyberpunk/hq-improvements.yaml', ['upgrade']),
		schema: z.strictObject({
			name: text,
			helps: z.array(text).min(1),
			cost: z.number().int().positive(),
			upgrade_cost: z.number().int().positive().optional(),
			upgrades: z.union([z.number().int().min(2), z.enum(['beds', 'many'])]).optional(),
			slot: text.optional(),
			upgrade_slot: z.boolean().optional(),
			excludes: text.optional(),
			/** One line for the table. */
			summary: text,
			text,
			upgrade: text.optional(),
			/** Upgrades for one Role, bought apart from the one above. The loader fills in each html. */
			role_upgrades: z.array(z.strictObject({ name: text, cost: z.number().int().positive(), text, html: z.record(z.string(), z.string()) })).min(1).optional(),
			/** Filled in by the loader. */
			html: z.record(z.string(), z.string()).optional(),
		}),
	}),

	cityDistricts: defineCollection({
		loader: cityList('districts'),
		schema: z.object({ ...cityArea, shape: border.optional(), outside: z.boolean().default(false), neighborhoods: z.array(z.strictObject(cityArea)).default([]) }),
	}),
	cityGangs: defineCollection({
		loader: cityList('gangs'),
		schema: z.object({ name: text, color: z.string().regex(/^#[0-9a-f]{6}$/i), in: z.union([text, z.array(text).min(1)]).optional(), turf: z.array(border).min(1).optional(), safehouse: z.boolean().optional(), short: text.optional() }),
	}),
	cityPlaces: defineCollection({
		loader: cityList('places'),
		schema: z
			.object({ ...cityPin, at: spot.optional(), place: text.optional(), stall: text.optional(), group: text.optional(), sub: text.optional() })
			.refine((p) => (p.place ? !p.at : p.at && p.group), 'A place needs its at: and its group:. One inside another place has place: instead of both.'),
	}),
	cityMarkets: defineCollection({ loader: cityList('markets'), schema: z.strictObject({ id: text.optional(), market: text, sells: z.array(text).min(1) }) }),
	/** src/content/cyberpunk/night-city/derby-squads.yaml (see its header), in DerbySquads.astro. */
	cpDerbySquads: defineCollection({
		loader: markdownListLoader('./src/content/cyberpunk/night-city/derby-squads.yaml'),
		schema: z.strictObject({ name: text, colors: text, stripe: z.array(z.string().regex(/^#[0-9a-f]{6}$/i)).min(1), logo: text, home: text, text }),
	}),
	cityPeople: defineCollection({
		loader: cityList('people'),
		schema: z.object({ ...cityPin, at: spot.optional(), place: text.optional(), tags: z.array(text).default([]) }),
	}),
	/** src/content/cyberpunk/rent-a-crew.yaml (see its header): the Hirelings, in src/lib/cyberpunk/rent-a-crew.ts. */
	cpHirelings: defineCollection({
		loader: markdownListLoader('./src/content/cyberpunk/rent-a-crew.yaml', ['green', 'quality', 'seasoned']),
		schema: z.strictObject({
			name: text,
			kind: z.enum(['combat', 'support']),
			skills: text.optional(),
			green: text,
			quality: text,
			seasoned: text,
			text,
			html: z.record(z.string(), z.string()).optional(),
		}),
	}),
	/** src/content/cyberpunk/rent-a-crew-people.yaml (see its header): the people with a profile on it. */
	cpHirelingPeople: defineCollection({
		loader: markdownListLoader('./src/content/cyberpunk/rent-a-crew-people.yaml'),
		schema: z.strictObject({ name: text, job: text, rank: z.enum(['green', 'quality', 'seasoned']), photo: text, text, review: text }),
	}),
	/** src/content/cyberpunk/apps.yaml (see its header): the app store, in src/lib/cyberpunk/apps.ts. */
	cpApps: defineCollection({
		loader: markdownListLoader('./src/content/cyberpunk/apps.yaml'),
		schema: z
			.strictObject({
				name: text,
				group: z.enum(APP_GROUPS.map((g) => g.key)),
				cost: z.number().int().min(0),
				per: z.enum(['month', 'book']).optional(),
				rarity: z.enum(RARITIES).optional(),
				/** What it says instead of the cost. */
				price: text.optional(),
				page: text.optional(),
				/** The font, the tile's color and the letters' color. */
				look: z.tuple([z.enum(Object.keys(APP_FONTS) as [AppFont, ...AppFont[]]), z.string().regex(/^#[0-9a-f]{6}$/i), z.string().regex(/^#[0-9a-f]{6}$/i)]),
				summary: text,
				lore: text.optional(),
				text,
			})
			.refine((a) => (a.cost > 0) === (a.rarity !== undefined), { message: 'an app that costs something needs a rarity:, and a free one has none' }),
	}),
	/** src/content/cyberpunk/gang-upgrades.yaml (see its header): the Gang Upgrades, in src/lib/cyberpunk/hq.ts. */
	cpGangUpgrades: defineCollection({
		loader: markdownListLoader('./src/content/cyberpunk/gang-upgrades.yaml'),
		schema: z.strictObject({
			name: text,
			cost: z.number().int().positive(),
			/** The Gang Rank it needs, if any. */
			rank: z.number().int().min(2).max(4).optional(),
			/** How often it can be taken, in a few words. */
			times: text,
			summary: text,
			text,
		}),
	}),

	/** src/content/cyberpunk/cyberpets.yaml (see its header): the cyberpets and their sheets, in src/lib/cyberpunk/cyberpets.ts. */
	cpCyberpets: defineCollection({
		loader: markdownListLoader('./src/content/cyberpunk/cyberpets.yaml'),
		schema: z.strictObject({
			name: text,
			line: z.enum(['biotechnica', 'akkadia']),
			/** The book its numbers and rules come from. */
			source: text.optional(),
			cost: z.number().int().positive(),
			rarity: z.enum(RARITIES),
			lifestyle: z.enum(['Generic Prepak', 'Good Prepak', 'Fresh Food']),
			lifestyles: z.number().int().min(2).optional(),
			slots: z.number().int().nonnegative(),
			level: z.string().regex(/^(Hardened )?(Mook|Lieutenant|Mini-Boss|Boss)$/),
			role: text.optional(),
			variants: z.tuple([text, text]).optional(),
			hp: petNumber,
			wounded: petNumber,
			death: petNumber,
			stats: z.strictObject({ INT: petNumber, REF: petNumber, DEX: petNumber, TECH: petNumber, COOL: petNumber, WILL: petNumber, MOVE: petNumber, BODY: petNumber, EMP: petNumber }),
			/** The STATs its armor lowers, without the armor's penalty. */
			unarmored: z.strictObject({ REF: z.number().int(), DEX: z.number().int(), MOVE: z.number().int() }).partial().optional(),
			attacks: z
				.array(z.strictObject({ name: text, base: z.number().int().optional(), skill: text.optional(), rof: z.number().int().positive(), dmg: text.optional(), ranged: z.boolean().optional() }))
				.min(1),
			head: z.strictObject({ armor: text, sp: z.number().int().positive() }).optional(),
			body: z.strictObject({ armor: text, sp: z.number().int().positive() }).optional(),
			skills: text,
			gear: z.array(text).optional(),
			cyberware: text.optional(),
			abilities: z.array(z.strictObject({ name: text, only: text.optional(), text })).optional(),
			notes: z.array(text).optional(),
			/** One line for the table. */
			summary: text,
			/** The flavor, in Markdown. */
			text: text.optional(),
		}),
	}),

	/** src/content/cyberpunk/dinosaurs.yaml (see its header): the dinosaurs, in src/lib/cyberpunk/dinosaurs.ts. */
	cpDinosaurs: defineCollection({
		loader: markdownListLoader('./src/content/cyberpunk/dinosaurs.yaml'),
		schema: z.strictObject({
			name: text,
			level: z.string().regex(/^(Hardened )?(Mook|Lieutenant|Mini-Boss|Boss)$/),
			hp: z.number().int().positive(),
			/** Left out if it can't be Seriously Wounded. */
			wounded: z.number().int().positive().optional(),
			death: z.number().int().positive(),
			stats: z.strictObject({ INT: z.number().int(), REF: z.number().int(), DEX: z.number().int(), TECH: z.number().int(), COOL: z.number().int(), WILL: z.number().int(), MOVE: z.number().int(), BODY: z.number().int(), EMP: z.number().int() }),
			attacks: z.array(z.strictObject({ name: text, base: z.number().int(), rof: z.number().int().positive(), dmg: text })).min(1),
			head: z.strictObject({ armor: text, sp: z.number().int().positive() }),
			body: z.strictObject({ armor: text, sp: z.number().int().positive() }),
			skills: text,
			abilities: z.array(z.strictObject({ name: text, text })).optional(),
			/** One line for the table. */
			summary: text,
			/** The flavor, in Markdown. */
			text: text.optional(),
		}),
	}),

	/** src/content/cyberpunk/cyberware.yaml (see its header): the cyberware, in src/lib/cyberpunk/cyberware.ts. */
	cpCyberware: defineCollection({
		loader: markdownListLoader('./src/content/cyberpunk/cyberware.yaml'),
		schema: z.strictObject({
			name: text,
			/** Its group (CYBERWARE_TYPES in src/lib/cyberpunk/cyberware.ts). */
			type: z.enum(['fashionware', 'neuroport', 'neural-foundation', 'neuralware', 'chipware', 'speedware', 'rageware', 'optics-foundation', 'cyberoptics', 'audio-foundation', 'cyberaudio', 'internal', 'external', 'arm-foundation', 'cyberarm', 'cyberfinger', 'leg-foundation', 'cyberleg', 'cyberlimb', 'wing-foundation', 'cyberwing', 'linear-frame']),
			/** A second group, for a piece that shows in two places. */
			also: z.enum(['fashionware', 'neuroport', 'neural-foundation', 'neuralware', 'chipware', 'speedware', 'rageware', 'optics-foundation', 'cyberoptics', 'audio-foundation', 'cyberaudio', 'internal', 'external', 'arm-foundation', 'cyberarm', 'cyberfinger', 'leg-foundation', 'cyberleg', 'cyberlimb', 'wing-foundation', 'cyberwing', 'linear-frame']).optional(),
			/** How a linear frame is worn. For both, install and hl are the internal one's. */
			frame: z.enum(['external', 'internal', 'both']).optional(),
			/** Counts as Borgware: tagged, and takes the enhancements that fit any Borgware. */
			borgware: z.boolean().default(false),
			/** One price, or two for a cheaper and a better version. */
			cost: z.union([z.number().int().positive(), z.tuple([z.number().int().positive(), z.number().int().positive()])]),
			/** How hard it is to get, which is separate from its price. One per price. */
			rarity: z.union([z.enum(RARITIES), z.tuple([z.enum(RARITIES), z.enum(RARITIES)])]),
			/** The Humanity Loss dice. */
			hl: z.union([z.literal(0), z.string().regex(/^(\d+d6|1d6\/2 rounded (down|up))$/)]),
			install: z.enum(['Mall', 'Clinic', 'Hospital', 'N/A']).optional(),
			/** The Option Slots a Cybereye or Cyberaudio Option takes, when it isn't 1. The ACPA planner counts them. */
			slots: z.number().int().min(0).optional(),
			/** One line for the table. */
			summary: text,
			text,
		}),
	}),

	/** src/content/cyberpunk/cyberware-enhancements.yaml (see its header): shown inside the cyberware they fit. */
	cpCyberwareEnhancements: defineCollection({
		loader: markdownListLoader('./src/content/cyberpunk/cyberware-enhancements.yaml'),
		schema: z.strictObject({
			name: text,
			fits: z.union([z.literal('borgware'), z.array(text).min(1)]),
			cost: z.number().int().positive(),
			rarity: z.enum(RARITIES),
			hl: z.union([z.literal(0), z.string().regex(/^\d+d6$/)]).optional(),
			install: z.enum(['Mall', 'Clinic', 'Hospital']).optional(),
			text,
		}),
	}),

	/** src/content/cyberpunk/full-body-conversions.yaml (see its header), in FullBodyConversions.astro. */
	cpFullBodyConversions: defineCollection({
		loader: markdownListLoader('./src/content/cyberpunk/full-body-conversions.yaml', ['free', 'loss', 'decks']),
		schema: z.strictObject({
			name: text,
			cost: z.number().int().positive(),
			rarity: z.enum(RARITIES),
			hl: z.union([z.literal(0), z.string().regex(/^\d+d6$/), z.string().regex(/^\d+d6\/2 rounded up \+ \d+d6$/)]),
			/** The average it shows, when the dice don't give it: the pieces' own averages added up. */
			average: z.number().int().positive().optional(),
			install: text,
			summary: text,
			free: text,
			loss: text.optional(),
			/** The Cyberdecks it comes with, as a list. */
			decks: text.optional(),
			text,
			html: z.record(z.string(), z.string()).optional(),
		}),
	}),

	/** src/content/cyberpunk/bioexotics.yaml (see its header), in Bioexotics.astro. */
	cpBioexotics: defineCollection({
		loader: markdownListLoader('./src/content/cyberpunk/bioexotics.yaml', ['cyberware']),
		schema: z.strictObject({
			name: text,
			group: z.enum(['minor', 'major', 'fantaform']),
			cost: z.number().int().positive(),
			rarity: z.enum(RARITIES),
			hl: z.number().int().positive(),
			summary: text,
			cyberware: text,
			limit: text.optional(),
			text,
			html: z.record(z.string(), z.string()).optional(),
		}),
	}),

	/** src/content/cyberpunk/weapons.yaml (see its header): the weapons, in src/lib/cyberpunk/weapons.ts. */
	cpWeapons: defineCollection({
		loader: markdownListLoader('./src/content/cyberpunk/weapons.yaml'),
		schema: z.strictObject({
			name: text,
			/** Its group (WEAPON_TYPES in src/lib/cyberpunk/weapons.ts). */
			type: z.enum(['gloves-melee', 'thrown-melee', 'light-melee', 'medium-melee', 'heavy-melee', 'very-heavy-melee', 'plasmatic-revolvers', 'long-barreled-pistols', 'medium-pistols', 'heavy-pistols', 'very-heavy-pistols', 'smgs', 'heavy-smgs', 'shotguns', 'assault-rifles', 'sniper-rifles', 'bows', 'crossbows', 'grenade-launchers', 'rocket-launchers', 'heavy-machine-guns', 'light-machine-guns', 'railguns']),
			/** Its manufacturer, when its name doesn't say it. */
			maker: text.optional(),
			/** The same gun under another name. */
			aka: text.optional(),
			/** A file in src/assets/weapons/. */
			picture: text.optional(),
			alt: text.optional(),
			credit: text.optional(),
			/** Its description, in italics under the name. */
			lore: text.optional(),
			/** With two prices, cost and rarity are lists of two. */
			cost: z.union([z.number().int().positive(), z.array(z.number().int().positive()).length(2)]),
			rarity: z.union([z.enum(RARITIES), z.array(z.enum(RARITIES)).length(2)]),
			/** Its quality and what it counts as: Excellent Quality Exotic Shotgun. */
			class: text,
			/** The Weapon Skill it uses. */
			skill: text,
			range: text.optional(),
			/** Its single shot damage: dice, or a word such as EMP. */
			damage: text,
			capacity: z.coerce.string().default('N/A'),
			/** A number, or both of a weapon with two ways to use it, like 2, or 1 revved. */
			rof: z.union([z.number().int().positive(), text]),
			hands: z.union([z.number().int().min(1).max(2), text]),
			/** The BODY it asks for. A number on a ranged weapon says "unless mounted" too; one in quotes, or with more words, is shown as it is. */
			body: z.union([z.number().int().positive(), text]).optional(),
			/** When it isn't one Action. */
			reload: text.optional(),
			/** Alt. Firing Modes. */
			modes: text.default('None'),
			conceal: z.boolean(),
			slots: z.number().int().min(0).optional(),
			attachments: text.default('None'),
			mods: text.default('None'),
			/** The black bar on its row: Alt. Fire Modes & Special Features. */
			features: text,
			/** Its Special Features, in full. */
			text: text.optional(),
		}),
	}),

	/** src/content/cyberpunk/attachments.yaml (see its header): the weapon attachments, in src/lib/cyberpunk/weapons.ts. */
	cpAttachments: defineCollection({
		loader: markdownListLoader('./src/content/cyberpunk/attachments.yaml'),
		schema: z.strictObject({
			name: text,
			group: z.enum(ATTACHMENT_GROUPS),
			/** What it goes on, for the filter: names from GOES_ON in src/lib/cyberpunk/plain-weapons.ts. */
			goes: z.array(text).min(1),
			/** Eurobucks, or in words when it depends on the weapon, and then its rarity is in words too. */
			cost: z.union([z.number().int().positive(), text]),
			rarity: text,
			slots: z.union([z.number().int().nonnegative(), z.string().regex(/^\d/)]).default(1),
			/** The weapons it can go on. */
			fits: text,
			/** The black bar on its row. */
			summary: text,
			lore: text.optional(),
			text,
		}).refine((a) => typeof a.cost === 'string' || RARITIES.some((r) => r === a.rarity), { message: `rarity: must be one of ${RARITIES.join(', ')}` }),
	}),
	/** src/content/cyberpunk/ammunition.yaml (see its header): the ammunition, in src/lib/cyberpunk/weapons.ts. */
	cpAmmunition: defineCollection({
		loader: markdownListLoader('./src/content/cyberpunk/ammunition.yaml'),
		schema: z.strictObject({
			name: text,
			group: z.enum(AMMO_GROUPS),
			/** The ammo types it comes in, for the filter. */
			types: z.array(z.enum(AMMO_TYPES)).min(1),
			/** The same in words, when the list doesn't say it well. */
			fits: text.optional(),
			/** With two prices, cost, rarity and buys are lists of two. */
			cost: z.union([z.number().int().positive(), z.array(z.number().int().positive()).length(2)]),
			rarity: z.union([z.enum(RARITIES), z.array(z.enum(RARITIES)).length(2)]),
			/** How much that buys, when it isn't 10 rounds, or one Grenade or Rocket. */
			buys: z.union([text, z.array(text).length(2)]).optional(),
			/** The black bar on its row. */
			summary: text,
			lore: text.optional(),
			text,
		}).refine((a) => Array.isArray(a.cost) === Array.isArray(a.rarity) && (!Array.isArray(a.cost) || Array.isArray(a.buys)), {
			message: 'with two prices, cost:, rarity: and buys: must all be lists of two',
		}),
	}),

	/** src/content/cyberpunk/gear.yaml (see its header): the gear, in src/lib/cyberpunk/gear.ts. */
	cpGear: defineCollection({
		loader: markdownListLoader('./src/content/cyberpunk/gear.yaml'),
		schema: z.strictObject({
			name: text,
			group: z.enum(GEAR_GROUPS),
			/** Eurobucks, or in words when it depends on something. */
			cost: z.union([z.number().int().positive(), text]),
			rarity: z.enum(RARITIES).optional(),
			/** What sets an Explosive off, and the damage of the explosion. */
			trigger: text.optional(),
			damage: text.optional(),
			/** What an upgrade goes on. */
			fits: text.optional(),
			/** The black bar on its row. */
			summary: text,
			lore: text.optional(),
			text,
		}).refine((g) => typeof g.cost === 'string' || g.rarity !== undefined, { message: 'rarity: is missing' }),
	}),

	/** src/content/cyberpunk/houseware.yaml (see its header): what goes in a home, in src/lib/cyberpunk/gear.ts. */
	cpHouseware: defineCollection({
		loader: markdownListLoader('./src/content/cyberpunk/houseware.yaml'),
		schema: z.strictObject({
			name: text,
			group: z.enum(HOME_GROUPS),
			cost: z.number().int().positive(),
			rarity: z.enum(RARITIES),
			/** How many of the home's Slots it takes. */
			slots: z.number().int().min(0),
			/** The black bar on its row. */
			summary: text,
			lore: text.optional(),
			text,
		}),
	}),

	/** src/content/cyberpunk/workbenches.yaml (see its header): Workbenches, Theatres, options and machines, in src/lib/cyberpunk/gear.ts. */
	cpWorkbenches: defineCollection({
		loader: markdownListLoader('./src/content/cyberpunk/workbenches.yaml'),
		schema: z.strictObject({
			name: text,
			group: z.enum(BENCH_GROUPS),
			cost: z.number().int().positive(),
			rarity: z.enum(RARITIES),
			size: z.enum(['Small', 'Medium', 'Large', 'Huge']).optional(),
			/** The option slots it has free. */
			holds: z.number().int().min(0).optional(),
			/** What an option goes in, and the option slots it takes. */
			fits: text.optional(),
			takes: z.number().int().positive().optional(),
			/** The home's Slots it takes, or the parking spaces. */
			slots: z.number().int().min(0).optional(),
			parking: z.number().int().positive().optional(),
			/** The black bar on its row. */
			summary: text,
			lore: text.optional(),
			text,
		}).refine((b) => (b.group === 'options' ? b.fits && b.takes : b.slots !== undefined), { message: 'an option needs fits: and takes:, and the rest need slots:' }),
	}),

	/** src/content/cyberpunk/tech-upgrades.yaml (see its header): the Invented Tech Upgrades, in src/lib/cyberpunk/gear.ts. */
	cpTechUpgrades: defineCollection({
		loader: markdownListLoader('./src/content/cyberpunk/tech-upgrades.yaml'),
		schema: z.strictObject({
			name: text,
			group: z.enum(TECH_UPGRADE_GROUPS),
			/** The Tech who invented it, as in night-city/people.yaml. */
			by: text.optional(),
			/** What the cost goes on top of, when it isn't just the item's price. */
			on: text.optional(),
			/** The DV to install it. */
			dv: z.number().int().refine((n) => n in INSTALL_TIMES, { message: 'dv: has to be 13, 17, 21, 24 or 29' }).optional(),
			/** What it goes on. */
			fits: text,
			/** Eurobucks on top of the item's own cost, or in words when it depends on something. */
			cost: z.union([z.number().int().positive(), text]),
			rarity: z.enum(RARITIES).optional(),
			/** The black bar on its row. */
			summary: text,
			lore: text.optional(),
			text,
		}).refine((u) => typeof u.cost === 'string' || u.rarity !== undefined, { message: 'rarity: is missing' }),
	}),

	/** src/content/cyberpunk/drugs.yaml (see its header): the street drugs, in src/lib/cyberpunk/drugs.ts. */
	cpDrugs: defineCollection({
		loader: markdownListLoader('./src/content/cyberpunk/drugs.yaml', ['primary', 'secondary']),
		schema: z.strictObject({
			name: text,
			/** Eurobucks for a dose. */
			cost: z.number().int().positive(),
			rarity: z.enum(RARITIES),
			lasts: text,
			dv: z.number().int().positive(),
			/** The black bar on its row. */
			summary: text,
			lore: text.optional(),
			primary: text,
			secondary: text,
			html: z.object({ primary: z.string(), secondary: z.string() }),
		}),
	}),

	/** src/content/cyberpunk/net-gear.yaml (see its header): the Cyberdecks, their Hardware and the Programs, in src/lib/cyberpunk/netrunning.ts. */
	cpNetGear: defineCollection({
		loader: markdownListLoader('./src/content/cyberpunk/net-gear.yaml'),
		schema: z
			.strictObject({
				name: text,
				group: z.enum(NET_GEAR_GROUPS),
				cost: z.number().int().positive(),
				rarity: z.enum(RARITIES),
				/** A Cyberdeck's own slots, in a few words. */
				holds: text.optional(),
				/** The slots a Program or a piece of Hardware takes. */
				slots: z.number().int().positive().optional(),
				/** A Program's numbers, and what it looks like in the NET. */
				class: text.optional(),
				/** A Black ICE Program's Perception and Speed. */
				per: z.number().int().min(0).optional(),
				spd: z.number().int().min(0).optional(),
				atk: z.number().int().min(0).optional(),
				def: z.number().int().min(0).optional(),
				rez: z.number().int().min(0).optional(),
				icon: text.optional(),
				/** A Defense's DV and time to counter it, what sets it off, and its other numbers. */
				counter: text.optional(),
				trigger: text.optional(),
				numbers: text.optional(),
				/** The black bar on its row. */
				summary: text,
				lore: text.optional(),
				text,
			})
			.refine((g) => (g.group === 'cyberdecks') === (g.holds !== undefined), { message: 'holds: is for a Cyberdeck, and each one needs it' })
			.refine((g) => (g.group === 'cyberdecks' || g.group.endsWith('-defenses')) === (g.slots === undefined), {
				message: 'slots: is missing, or is on a Cyberdeck (which has holds: instead) or on a Defense (which takes none)',
			})
			.refine((g) => g.group.endsWith('-defenses') === (g.counter !== undefined && g.trigger !== undefined) && (g.group.endsWith('-defenses') || g.numbers === undefined), {
				message: 'counter:, trigger: and numbers: are for a Defense, and each one needs the first two',
			})
			.refine((g) => g.group.endsWith('-programs') === (g.class !== undefined && g.atk !== undefined && g.def !== undefined && g.rez !== undefined), {
				message: 'class:, atk:, def: and rez: are for a Program, and each one needs all four',
			})
			.refine((g) => (g.group === 'black-ice-programs') === (g.per !== undefined && g.spd !== undefined) && (g.per === undefined) === (g.spd === undefined), {
				message: 'per: and spd: are for a Black ICE Program, and each one needs both',
			}),
	}),

	/** src/content/cyberpunk/net-actions.yaml (see its header): the Interface Abilities and the NET Actions that come from them, in src/lib/cyberpunk/netrunning.ts. */
	cpNetActions: defineCollection({
		loader: markdownListLoader('./src/content/cyberpunk/net-actions.yaml'),
		schema: z.strictObject({
			name: text,
			/** The Interface Ability it comes from. The nine Interface Abilities have none. */
			parent: text.optional(),
			/** The line on its row. */
			summary: text,
			text,
		}),
	}),

	/** src/content/cyberpunk/quickhacks.yaml (see its header): the Quickhacks, in src/lib/cyberpunk/netrunning.ts. */
	cpQuickhacks: defineCollection({
		loader: markdownListLoader('./src/content/cyberpunk/quickhacks.yaml'),
		schema: z.strictObject({
			name: text,
			kind: z.enum(QUICKHACK_KIND_KEYS),
			/** Only if it isn't the DV of its kind. */
			dv: z.number().int().positive().optional(),
			/** The line on its row. */
			summary: text,
			text,
		}),
	}),

	/** src/content/cyberpunk/fashion.yaml (see its header): the fashion styles, in src/lib/cyberpunk/fashion.ts. */
	cpFashion: defineCollection({
		loader: markdownListLoader('./src/content/cyberpunk/fashion.yaml'),
		schema: z.strictObject({
			name: text,
			/** The black bar on its row. */
			look: text,
			lore: text.optional(),
			pieces: z.array(z.strictObject({ item: z.enum(FASHION_ITEMS), cost: z.number().int().positive(), text: text.optional() })),
		}),
	}),

	/** src/content/cyberpunk/armor.yaml (see its header): the armor, in src/lib/cyberpunk/armor.ts. */
	cpArmor: defineCollection({
		loader: markdownListLoader('./src/content/cyberpunk/armor.yaml'),
		schema: z.strictObject({
			name: text,
			group: z.enum(ARMOR_GROUPS),
			where: z.enum(ARMOR_PLACES).optional(),
			/** What an upgrade goes on. */
			fits: text.optional(),
			/** A number, or words when it isn't armor. */
			sp: z.union([z.number().int().positive(), text]).optional(),
			/** None if left out. */
			penalty: text.optional(),
			/** Of each piece, when it goes on the head or the body. */
			cost: z.number().int().positive(),
			rarity: z.enum(RARITIES),
			style: text.optional(),
			maker: text.optional(),
			users: text.optional(),
			/** The black bar on its row. */
			features: text,
			lore: text.optional(),
			notice: text.optional(),
			text,
			picture: text.optional(),
			alt: text.optional(),
			credit: text.optional(),
		}).refine((a) => {
			const plain = a.sp === undefined && a.where === undefined;
			if (a.group === 'armor-upgrades') return plain && a.fits !== undefined;
			if (a.group === 'fashion') return plain && a.fits === undefined;
			return a.sp !== undefined && a.where !== undefined && a.fits === undefined;
		}, {
			message: 'armor needs where: and sp:, an upgrade only needs fits:, and Fashion has none of them',
		}),
	}),

	/** src/content/cyberpunk/vehicles.yaml (see its header): the vehicles, in src/lib/cyberpunk/vehicles.ts. */
	cpVehicles: defineCollection({
		loader: markdownListLoader('./src/content/cyberpunk/vehicles.yaml'),
		schema: z.strictObject({
			name: text,
			group: z.enum(VEHICLE_KINDS),
			sdp: z.number().int().positive(),
			/** A number, or words ("2 per room"). */
			seats: z.union([z.number().int().positive(), text]),
			/** Its Combat Speed: a number, or words ("BODY Dependent"). */
			move: z.union([z.number().int().positive(), text]),
			/** Its Narrative Speed, the same way; the KPH are worked out from the number. */
			mph: z.union([z.number().int().positive(), text]),
			cost: z.number().int().positive(),
			/** For one sold by parts: what the cost is for, and the fewest you can buy. */
			per: text.optional(),
			least: z.number().int().positive().optional(),
			rarity: z.enum(RARITIES),
			/** The Rank a Nomad needs. Left out when they can't get it. */
			rank: z.number().int().min(1).max(10).optional(),
			/** The black bar on its row. None if left out. */
			features: text.optional(),
			lore: text.optional(),
			text: text.optional(),
			picture: text.optional(),
			alt: text.optional(),
			credit: text.optional(),
		}),
	}),

	/** src/content/cyberpunk/vehicle-upgrades.yaml (see its header): the vehicle upgrades, in src/lib/cyberpunk/vehicles.ts. */
	cpVehicleUpgrades: defineCollection({
		loader: markdownListLoader('./src/content/cyberpunk/vehicle-upgrades.yaml'),
		schema: z.strictObject({
			name: text,
			group: z.enum(UPGRADE_GROUPS),
			cost: z.number().int().positive(),
			rarity: z.enum(RARITIES),
			/** The Nomad Rank it needs. Left out for bicycles. */
			rank: z.number().int().min(1).max(10).optional(),
			fits: text.refine((f) => f in UPGRADE_FITS, { message: "isn't in UPGRADE_FITS (src/lib/cyberpunk/vehicle-groups.ts)" }),
			/** The black bar on its row. */
			summary: text,
			lore: text.optional(),
			text,
		}),
	}),

	/** src/content/cyberpunk/drones.yaml (see its header): the ready-made drones, in src/lib/cyberpunk/drones.ts. */
	cpDrones: defineCollection({
		loader: markdownListLoader('./src/content/cyberpunk/drones.yaml'),
		schema: z.strictObject({
			name: text,
			/** The part of the catalogue it shows in (GROUPS in DroneCatalogue.astro). */
			group: z.enum(['general', 'corporate']).default('corporate'),
			maker: text,
			picture: text.optional(),
			alt: text.optional(),
			core: z.enum(['Toy Drone', 'Agent Drone', 'NET Drone I', 'NET Drone II', 'NET Drone III', 'Autonomous Drone']),
			move: z.union([z.number().int().min(0), text]),
			movement: text,
			size: z.enum(['Tiny', 'Small', 'Medium']).default('Medium'),
			/** In hours. */
			battery: z.number().positive(),
			sdp: z.number().int().positive(),
			sp: z.number().int().min(0),
			/** Its Combat Number. */
			combat: z.union([z.number().int().positive(), text]).optional(),
			/** An Autonomous Drone's own STATs and Skills, as text: TECH 5. */
			stats: text.optional(),
			skills: text.optional(),
			/** One line for the table. */
			summary: text,
			upgrades: z.array(z.strictObject({ name: text, text })).default([]),
			weapons: z.array(z.strictObject({ name: text, skill: text, damage: text, rof: z.union([z.number().int().positive(), z.literal('None')]), ammo: z.coerce.string(), quality: text })).default([]),
			/** The buttons on the sheet. A number given here takes the place of the drone's own while that version shows. */
			versions: z
				.array(
					z.strictObject({
						name: text,
						cost: z.number().int().positive(),
						free: z.number().int().min(0),
						text: text.optional(),
						upgrades: z.array(z.strictObject({ name: text, text })).default([]),
						weapons: z.array(z.strictObject({ name: text, skill: text, damage: text, rof: z.union([z.number().int().positive(), z.literal('None')]), ammo: z.coerce.string(), quality: text })).default([]),
						core: z.enum(['Toy Drone', 'Agent Drone', 'NET Drone I', 'NET Drone II', 'NET Drone III', 'Autonomous Drone']).optional(),
						move: z.union([z.number().int().min(0), text]).optional(),
						movement: text.optional(),
						size: z.enum(['Tiny', 'Small', 'Medium']).optional(),
						battery: z.number().positive().optional(),
						sdp: z.number().int().positive().optional(),
						sp: z.number().int().min(0).optional(),
						combat: z.union([z.number().int().positive(), text]).optional(),
						stats: text.optional(),
						skills: text.optional(),
						/** Its Counter DV, when an upgrade changes the core's: DV17. */
						counter: z.string().regex(/^DV\d+$/).optional(),
						/** How many of its own weapons you pick, instead of getting them all (true is one). */
						choose: z.union([z.boolean(), z.literal(2)]).default(false),
					}),
				)
				.min(1),
			text,
		}),
	}),

	/** src/content/cyberpunk/drone-upgrades.yaml (see its header): the drone upgrades, in src/lib/cyberpunk/drones.ts. */
	cpDroneUpgrades: defineCollection({
		loader: markdownListLoader('./src/content/cyberpunk/drone-upgrades.yaml'),
		schema: z.strictObject({
			name: text,
			group: z.enum(['protection', 'combat', 'movement', 'tools', 'stealth', 'control', 'skills', 'form', 'permanent']),
			cost: z.union([z.literal(500), z.literal(1000), z.literal(5000)]),
			rarity: z.enum(RARITIES),
			/** False when it doesn't take an Upgrade Slot. */
			slot: z.boolean().default(true),
			/** How many times a drone can have it. */
			times: z.enum(['1', '2', '2 each', 'any']).default('1'),
			/** One line for the table. */
			summary: text,
			text,
		}),
	}),

	/** src/content/cyberpunk/acpa-upgrades.yaml (see its header), in src/lib/cyberpunk/acpa.ts. */
	cpAcpaUpgrades: defineCollection({
		loader: markdownListLoader('./src/content/cyberpunk/acpa-upgrades.yaml'),
		schema: z.strictObject({
			name: text,
			group: z.enum(['core', 'armour', 'kit', 'protection', 'movement', 'combat', 'systems']),
			cost: z.union([z.literal(1000), z.literal(5000), z.literal(10000)]),
			rarity: z.enum(RARITIES),
			/** A suit can have it more than once. */
			many: z.boolean().default(false),
			needs: text.optional(),
			requires: z.array(text).default([]),
			/** The only frames that can have it. */
			frames: z.array(z.enum(FRAME_IDS)).default([]),
			/** The numbers it changes, for the builder. */
			adds: z
				.strictObject({
					encumbrance: z.number(),
					move: z.number(),
					body: z.number(),
					sdp: z.union([z.number(), z.array(z.number()).length(FRAME_IDS.length)]),
					sp: z.number(),
					brawling: z.number(),
					melee: z.number(),
					armSlots: z.number(),
					sensorySlots: z.number(),
					arms: z.number(),
				})
				.partial()
				.default({}),
			/** One line for the table. */
			summary: text,
			text,
		}),
	}),

	/** src/content/cyberpunk/acpas.yaml (see its header): the ready-made suits, in src/lib/cyberpunk/acpa.ts. */
	cpAcpas: defineCollection({
		loader: markdownListLoader('./src/content/cyberpunk/acpas.yaml'),
		schema: z.strictObject({
			name: text,
			maker: text,
			frame: z.enum(FRAME_IDS),
			/** Leave it out for the frame's usual one. */
			shell: z.enum(SHELL_NAMES).optional(),
			weight: z.number().int().positive().optional(),
			/** In metres. */
			height: z.number().positive().optional(),
			/** One line for the table. */
			summary: text,
			/** A file in src/assets/acpa/, and what it shows. Without one, the row says there's no picture yet. */
			picture: text.optional(),
			alt: text.optional(),
			eyes: z.array(z.union([text, z.strictObject({ name: text, slots: z.number().int().positive() })])).default([]),
			ears: z.array(z.union([text, z.strictObject({ name: text, slots: z.number().int().positive() })])).default([]),
			arms: z.strictObject({
				left: z.array(z.strictObject({ name: text, slots: z.number().int().nonnegative(), skill: text.optional(), damage: text.optional(), rof: z.number().int().positive().optional(), ammo: z.coerce.string().optional(), quality: text.optional() })),
				right: z.array(z.strictObject({ name: text, slots: z.number().int().nonnegative(), skill: text.optional(), damage: text.optional(), rof: z.number().int().positive().optional(), ammo: z.coerce.string().optional(), quality: text.optional() })),
			}),
			upgrades: z
				.array(
					z.strictObject({
						name: text,
						text,
						count: z.number().int().positive().default(1),
						/** Tech Upgraded: the numbers that change (none: {}). */
						tech: z.strictObject({ encumbrance: z.number().int(), body: z.number().int(), sdp: z.number().int(), sp: z.number().int(), armSlots: z.number().int(), batteries: z.number().int() }).partial().optional(),
					}),
				)
				.default([]),
			/** For Life Support, when it isn't an Environmental Seal's hours. */
			support: text.optional(),
			/** True when it comes with one of the weapons in held:, not all of them. */
			choose: z.boolean().default(false),
			held: z.array(z.strictObject({ name: text, skill: text, damage: text, rof: z.number().int().positive(), ammo: z.coerce.string(), quality: text })).default([]),
			costs: z.array(z.strictObject({ what: text, cost: z.number().int().positive() })).default([]),
			total: z.number().int().positive(),
			text: text.default(''),
		}),
	}),

	/** src/content/cyberpunk/street-screens.yaml (see its header): the fake ads, in src/lib/cyberpunk/street-screens.ts. */
	cpStreetScreens: defineCollection({
		loader: file('./src/content/cyberpunk/street-screens.yaml'),
		schema: z.strictObject({
			id: z.string().regex(/^[a-z0-9-]+$/),
			photo: text.optional(),
			source: text.optional(),
			layout: z.enum(['top']).optional(),
			pages: z.array(text).optional(),
			brand: z.array(text).optional(),
			headline: z.array(text).min(1),
			line: z.array(text).optional(),
			pair: z.boolean().optional(),
			extra: text.optional(),
			small: text.optional(),
			logo: text.optional(),
			to: z.string().regex(/^\/.+\/$/).optional(),
			chance: z.number().gt(0).lt(1).optional(),
			click: text,
		}),
	}),

	updates: defineCollection({
		loader: file('./src/content/updates.yaml', {
			parser: (raw) =>
				(parse(raw) ?? []).map((entry: Record<string, unknown>, i: number) => ({ id: String(i), ...entry })),
		}),
		schema: z.object({
			date: z.coerce.date(),
			system: z.enum(['dnd', 'cyberpunk', 'ffrpg']),
			title: text,
			note: text,
			link: text,
		}),
	}),
};
