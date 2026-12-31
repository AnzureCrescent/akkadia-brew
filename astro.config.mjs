// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import { satteri } from '@astrojs/markdown-satteri';
import { existsSync, readdirSync } from 'node:fs';
import { baseLinks } from './src/lib/base-links.mjs';
import { conditionLinks } from './src/lib/condition-links.mjs';
import { elementHeadings } from './src/lib/element-headings.mjs';
import { featureLines } from './src/lib/feature-lines.mjs';
import { shortTags } from './src/lib/short-tags.mjs';
import { spanishAnchors } from './src/lib/spanish-anchors.mjs';

// On your computer these are empty, so the site runs at http://localhost:4321/.
// The GitHub Pages workflow (.github/workflows/deploy.yml) fills them in with your
// GitHub address, so nothing here needs your username.
const site = process.env.SITE_URL || undefined;
const base = process.env.SITE_BASE || '/';

// A greyed-out "soon" sidebar entry for a section that isn't on the site yet.
// It points at the matching heading on that game's overview page.
/** @param {string} label @param {string} page */
const soon = (label, page) => ({ label, link: page, attrs: { class: 'soon' } });
// The same greyed entry, tagged "none yet" instead of "soon": a section with nothing in it for now.
/** @param {string} label @param {string} page */
const none = (label, page) => ({ label, link: page, attrs: { class: 'soon none' } });

// Night City's page groups. Each lists the pages in its folder by itself; an empty folder shows "none yet".
/** @param {string} label @param {string} folder */
const cityPages = (label, folder) => {
	const dir = `./src/content/docs/cyberpunk/night-city/${folder}`;
	const some = existsSync(dir) && readdirSync(dir).some((f) => /\.mdx?$/.test(f));
	return some ? { label, collapsed: true, items: [{ autogenerate: { directory: `cyberpunk/night-city/${folder}` } }] } : none(label, '/cyberpunk/night-city/');
};

// The D&D sidebar in Spanish (/es/dnd/). A label that isn't here stays in English, like the server's
// own terms (Echoes of Battle, Grafts, Awakenings).
/** @type {Record<string, string>} */
const SIDEBAR_ES = {
	Overview: 'Resumen',
	'House Rules': 'Reglas de la Casa',
	'Standard Actions': 'Acciones Estándar',
	'Combat Options': 'Opciones de Combate',
	Conditions: 'Condiciones',
	'Breath Weapons': 'Armas de Aliento',
	'Exhaust and Stress': 'Fatiga y Estrés',
	'Checkpoints and Downtime': 'Puntos de Aventura y Tiempo Libre',
	'Character Options': 'Opciones de Personaje',
	Races: 'Razas',
	Classes: 'Clases',
	'Classes overview': 'Resumen de clases',
	Backgrounds: 'Trasfondos',
	Feats: 'Dotes',
	Spells: 'Conjuros',
	Equipment: 'Equipo',
	Weapons: 'Armas',
	'Weapons overview': 'Resumen de armas',
	'All weapons': 'Todas las armas',
	'Melee weapons': 'Armas cuerpo a cuerpo',
	'Ranged weapons': 'Armas a distancia',
	'Gear and rules': 'Accesorios y reglas',
	Armor: 'Armadura',
	'Armor overview': 'Resumen de armadura',
	'Set builder': 'Creador de conjuntos',
	'All armor': 'Todas las armaduras',
	'Armor tables': 'Tablas de armadura',
	'Armor properties': 'Propiedades de armadura',
	'Adventuring Gear': 'Equipo de Aventuras',
	'All gear': 'Todo el equipo',
	Tools: 'Herramientas',
	'Mounts and Vehicles': 'Monturas y Vehículos',
	'Trade Goods': 'Mercancías',
	'Magic Items': 'Objetos Mágicos',
	Shops: 'Tiendas',
	'Temporal shop': 'Tienda temporal',
	'Planar shops': 'Tiendas de los planos',
	Upgrades: 'Mejoras',
	Crafting: 'Fabricación',
	'Crafting overview': 'Resumen de fabricación',
	Materials: 'Materiales',
	'Materials overview': 'Resumen de materiales',
	Metals: 'Metales',
	Stone: 'Piedra',
	Woods: 'Maderas',
	Cloth: 'Telas',
	Gems: 'Gemas',
	Essences: 'Esencias',
	Catalysts: 'Catalizadores',
	Alchemy: 'Alquimia',
	'Alchemy rules': 'Reglas de alquimia',
	Poisoncraft: 'Venenos',
	'Brew planner': 'Planificador de mezclas',
	Recipes: 'Recetas',
	Smithing: 'Herrería',
	'Smithing rules': 'Reglas de herrería',
	'Forge planner': 'Planificador de forja',
	'Weapons and Armor': 'Armas y Armaduras',
	'Weapon Modifications': 'Modificaciones de Armas',
	'Armor Modifications': 'Modificaciones de Armaduras',
	Cooking: 'Cocina',
	'Cooking rules': 'Reglas de cocina',
	Buildings: 'Edificios',
	'Building rules': 'Reglas de construcción',
	'Building planner': 'Planificador de edificios',
	Structures: 'Estructuras',
	Rooms: 'Habitaciones',
	Followers: 'Seguidores',
};
/** Adds the Spanish label to a sidebar entry and everything inside it. @param {any} entry @returns {any} */
const withSpanish = (entry) =>
	typeof entry === 'string'
		? entry
		: {
				...entry,
				...(SIDEBAR_ES[entry.label] ? { translations: { es: SIDEBAR_ES[entry.label] } } : {}),
				...(entry.items ? { items: entry.items.map(withSpanish) } : {}),
			};

export default defineConfig({
	site,
	base,
	markdown: {
		// Lets you write links like /dnd/weapons/properties/#reach in any Markdown file, and links
		// condition names in the D&D rules (prone, stunned, the Upper Hand...) to the Conditions page,
		// marks the "3rd-level ... feature" line under each class feature's heading, and gives the
		// headings of each Elemental Knight their element in front (#air-elemental-secrets).
		// Spanish pages get the English pages' heading anchors.
		processor: satteri({ hastPlugins: [conditionLinks(base), featureLines(), elementHeadings(), spanishAnchors(), baseLinks(base)] }),
	},
	integrations: [
		starlight({
			title: 'Akkadia Brew',
			description: 'House rules for every table we run: D&D 5e, Cyberpunk and Final Fantasy RPG.',
			favicon: '/favicon.svg',
			// English is the site; the D&D section also has a Spanish side at /es/dnd/ (see src/lib/es.ts).
			defaultLocale: 'root',
			locales: { root: { label: 'English', lang: 'en' }, es: { label: 'Español', lang: 'es' } },
			// Keeps the site out of Google and other search engines. Anyone with the link can still open it.
			// Don't block the site in a robots.txt too: search engines must load a page to see this tag.
			head: [{ tag: 'meta', attrs: { name: 'robots', content: 'noindex, follow' } }],
			customCss: [
				'@fontsource-variable/inter/wght.css',
				'@fontsource/archivo-black/400.css',
				// Cyberpunk: free stand-ins for Futura PT, Industry Inc and Bisect (see theme.css, section 1).
				'@fontsource-variable/jost/wght.css',
				'@fontsource-variable/jost/wght-italic.css',
				'@fontsource-variable/exo/wght.css',
				'@fontsource/rubik-glitch/400.css',
				'@fontsource-variable/cinzel/wght.css',
				'@fontsource-variable/crimson-pro/wght.css',
				'@fontsource-variable/crimson-pro/wght-italic.css',
				'@fontsource/marcellus/400.css',
				'@fontsource-variable/nunito/wght.css',
				'@fontsource/jetbrains-mono/500.css',
				'./src/styles/theme.css',
			],
			components: {
				ThemeProvider: './src/components/overrides/ThemeProvider.astro',
				ThemeSelect: './src/components/overrides/ThemeSelect.astro',
				LanguageSelect: './src/components/overrides/LanguageSelect.astro',
				Search: './src/components/overrides/Search.astro',
				Hero: './src/components/overrides/Hero.astro',
				Footer: './src/components/overrides/Footer.astro',
				PageSidebar: './src/components/overrides/PageSidebar.astro',
				MarkdownContent: './src/components/overrides/MarkdownContent.astro',
			},
			routeMiddleware: './src/route-middleware.ts',
			tableOfContents: { minHeadingLevel: 2, maxHeadingLevel: 3 },
			// No Previous/Next links at the bottom of pages.
			pagination: false,
			// Each top-level group is one game. A page only shows the sidebar of its own game.
			// Weapon group pages (Axes, Blades...) automatically list every weapon in them.
			sidebar: [
				withSpanish({
					label: 'D&D 5e',
					// Same order as the Torre de Akkadia compendium: house rules first, then what you
					// can play, what you can carry, and what you can bolt onto either.
					items: [
						{ label: 'Overview', slug: 'dnd' },
						{
							label: 'House Rules',
							items: [
								{ label: 'Standard Actions', slug: 'dnd/standard-actions' },
								{ label: 'Combat Options', slug: 'dnd/combat-options' },
								{ label: 'Conditions', slug: 'dnd/conditions' },
								{ label: 'Breath Weapons', slug: 'dnd/breath-weapons' },
								{ label: 'Exhaust and Stress', slug: 'dnd/exhaust-and-stress' },
								{ label: 'Checkpoints and Downtime', slug: 'dnd/checkpoints-and-downtime' },
							],
						},
						{
							label: 'Character Options',
							items: [
								{
									label: 'Races',
									// Every page in src/content/docs/dnd/races/ is listed here by itself, in the
									// order set by `sidebar: order:` in each page (then alphabetical).
									collapsed: true,
									items: [{ autogenerate: { directory: 'dnd/races' } }],
								},
								{
									label: 'Classes',
									// The class list, then a folder for each class that has pages of its own
									// (src/content/docs/dnd/classes/<class>/), in the order set by `sidebar: order:`
									// in each page. Copy the Artificer block for the next class.
									collapsed: true,
									items: [
										{ label: 'Classes overview', slug: 'dnd/classes' },
										{
											label: 'Alchemist',
											collapsed: true,
											items: [{ autogenerate: { directory: 'dnd/classes/alchemist' } }],
										},
										{
											label: 'Artificer',
											collapsed: true,
											items: [{ autogenerate: { directory: 'dnd/classes/artificer' } }],
										},
										{
											label: 'Barbarian',
											collapsed: true,
											items: [{ autogenerate: { directory: 'dnd/classes/barbarian' } }],
										},
										{
											label: 'Cleric',
											collapsed: true,
											items: [{ autogenerate: { directory: 'dnd/classes/cleric' } }],
										},
										{
											label: 'Dragon Knight',
											collapsed: true,
											items: [{ autogenerate: { directory: 'dnd/classes/dragon-knight' } }],
										},
										{
											label: 'Druid',
											collapsed: true,
											items: [{ autogenerate: { directory: 'dnd/classes/druid' } }],
										},
										{
											label: 'Fighter',
											collapsed: true,
											items: [{ autogenerate: { directory: 'dnd/classes/fighter' } }],
										},
										{
											label: 'Monk',
											collapsed: true,
											items: [{ autogenerate: { directory: 'dnd/classes/monk' } }],
										},
										{
											label: 'Paladin',
											collapsed: true,
											items: [{ autogenerate: { directory: 'dnd/classes/paladin' } }],
										},
										{
											label: 'Ranger',
											collapsed: true,
											items: [{ autogenerate: { directory: 'dnd/classes/ranger' } }],
										},
										{
											label: 'Rogue',
											collapsed: true,
											items: [{ autogenerate: { directory: 'dnd/classes/rogue' } }],
										},
										{
											label: 'Spellseeker',
											collapsed: true,
											items: [{ autogenerate: { directory: 'dnd/classes/spellseeker' } }],
										},
										{
											label: 'Titan',
											collapsed: true,
											items: [{ autogenerate: { directory: 'dnd/classes/titan' } }],
										},
										{
											label: 'Voyager',
											collapsed: true,
											items: [{ autogenerate: { directory: 'dnd/classes/voyager' } }],
										},
										{
											label: 'Warlock',
											collapsed: true,
											items: [{ autogenerate: { directory: 'dnd/classes/warlock' } }],
										},
										{
											label: 'Wizard',
											collapsed: true,
											items: [{ autogenerate: { directory: 'dnd/classes/wizard' } }],
										},
									],
								},
								none('Backgrounds', '/dnd/#character-options'),
								{
									label: 'Feats',
									// The overview and one page per group, from src/content/docs/dnd/feats/,
									// in the order set by `sidebar: order:` in each page.
									collapsed: true,
									items: [{ autogenerate: { directory: 'dnd/feats' } }],
								},
								{
									label: 'Spells',
									// The overview, Spellcasting Rules and one page per spell level, from
									// src/content/docs/dnd/spells/, in the order set by `sidebar: order:` in each page.
									collapsed: true,
									items: [{ autogenerate: { directory: 'dnd/spells' } }],
								},
							],
						},
						{
							label: 'Equipment',
							items: [
								{
									label: 'Weapons',
									// Folded on other pages; opens by itself on any weapons page.
									collapsed: true,
									items: [
										{ label: 'Weapons overview', slug: 'dnd/weapons' },
										{ label: 'All weapons', slug: 'dnd/weapons/all' },
										{
											label: 'Melee weapons',
											items: [
												'dnd/weapons/axes',
												'dnd/weapons/blades',
												'dnd/weapons/bludgeoning',
												'dnd/weapons/flexible',
												'dnd/weapons/polearms',
												'dnd/weapons/other-melee',
												'dnd/weapons/unarmed',
											],
										},
										{
											label: 'Ranged weapons',
											items: [
												'dnd/weapons/bows',
												'dnd/weapons/crossbows',
												'dnd/weapons/firearms',
												'dnd/weapons/thrown',
												'dnd/weapons/other-ranged',
											],
										},
										{
											label: 'Gear and rules',
											items: [
												'dnd/weapons/switch',
												'dnd/weapons/ammunition',
												'dnd/weapons/bombs',
												'dnd/weapons/properties',
											],
										},
									],
								},
								{
									label: 'Armor',
									// Folded on other pages; opens by itself on any armor page. A piece's own
									// page (/dnd/armor/overlay/breastplate/) marks Armor tables as the current page.
									collapsed: true,
									items: [
										{ label: 'Armor overview', slug: 'dnd/armor' },
										{ label: 'Set builder', slug: 'dnd/armor/builder' },
										{ label: 'All armor', slug: 'dnd/armor/all' },
										{ label: 'Armor tables', slug: 'dnd/armor/tables' },
										{ label: 'Armor properties', slug: 'dnd/armor/properties' },
									],
								},
								{
									label: 'Adventuring Gear',
									// The book's gear and the server's own items in one table, and the whetblades.
									collapsed: true,
									items: [
										{ label: 'All gear', slug: 'dnd/adventuring-gear' },
										{ label: 'Whetblades', slug: 'dnd/adventuring-gear/whetblades' },
									],
								},
								{ label: 'Tools', slug: 'dnd/tools' },
								{ label: 'Mounts and Vehicles', slug: 'dnd/mounts-and-vehicles' },
								{ label: 'Trade Goods', slug: 'dnd/trade-goods' },
								{
									label: 'Magic Items',
									// The overview, Magic item rules, the Loadout planner and each kind's list, from
									// src/content/docs/dnd/magic-items/, then a greyed entry for each kind of item until its list is
									// on the site. An item's own page (/dnd/magic-items/<item>/) marks its kind's list.
									collapsed: true,
									items: [
										{ autogenerate: { directory: 'dnd/magic-items' } },
									],
								},
								{
									label: 'Shops',
									// The overview and the Magic shop, from src/content/docs/dnd/shops/, then the shops that
									// have nothing on the site yet.
									collapsed: true,
									items: [
										{ autogenerate: { directory: 'dnd/shops' } },
										none('Temporal shop', '/dnd/shops/#the-shops'),
										soon('Planar shops', '/dnd/shops/#the-shops'),
									],
								},
							],
						},
						{
							label: 'Upgrades',
							items: [
								{
									label: 'Echoes of Battle',
									// The overview, Using Echoes and one page per tier, from src/content/docs/dnd/echoes/,
									// in the order set by `sidebar: order:` in each page. An echo's own page opens its tier.
									collapsed: true,
									items: [{ autogenerate: { directory: 'dnd/echoes' } }],
								},
								{
									label: 'Grafts',
									// The overview (with the finder), Grafting rules and the Body planner, from
									// src/content/docs/dnd/grafts/. A graft's own page marks the overview.
									collapsed: true,
									items: [{ autogenerate: { directory: 'dnd/grafts' } }],
								},
								{ label: 'Awakenings', slug: 'dnd/awakenings' },
							],
						},
						{
							label: 'Crafting',
							// The pages in src/content/docs/dnd/crafting/, with a group per profession that has
							// pages of its own. A new page there has to be added here by hand.
							items: [
								{ label: 'Crafting overview', slug: 'dnd/crafting' },
								{
									// The overview's cards, then a page per type, in the order of the Material Types table.
									label: 'Materials',
									collapsed: true,
									items: [
										{ label: 'Materials overview', slug: 'dnd/crafting/materials' },
										{ label: 'Metals', slug: 'dnd/crafting/materials/metals' },
										none('Stone', '/dnd/crafting/materials/'),
										{ label: 'Woods', slug: 'dnd/crafting/materials/woods' },
										none('Cloth', '/dnd/crafting/materials/'),
										none('Gems', '/dnd/crafting/materials/'),
										{ label: 'Essences', slug: 'dnd/crafting/materials/essences' },
										{ label: 'Catalysts', slug: 'dnd/crafting/materials/catalysts' },
									],
								},
								{
									// The professions in the order of the Professions table (Crafting overview).
									label: 'Alchemy',
									collapsed: true,
									items: [
										{ label: 'Alchemy rules', slug: 'dnd/crafting/alchemy' },
										{ label: 'Poisoncraft', slug: 'dnd/crafting/poisoncraft' },
										{ label: 'Brew planner', slug: 'dnd/crafting/brew-planner' },
										{ label: 'Recipes', slug: 'dnd/crafting/alchemy-recipes' },
									],
								},
								{
									label: 'Smithing',
									collapsed: true,
									items: [
										{ label: 'Smithing rules', slug: 'dnd/crafting/smithing' },
										{ label: 'Forge planner', slug: 'dnd/crafting/forge-planner' },
										{ label: 'Weapons and Armor', slug: 'dnd/crafting/weapons-and-armor' },
										{ label: 'Weapon Modifications', slug: 'dnd/crafting/weapon-modifications' },
										{ label: 'Armor Modifications', slug: 'dnd/crafting/armor-modifications' },
									],
								},
								{
									label: 'Cooking',
									collapsed: true,
									items: [
										{ label: 'Cooking rules', slug: 'dnd/crafting/cooking' },
										{ label: 'Recipes', slug: 'dnd/crafting/recipes' },
									],
								},
							],
						},
						{
							label: 'Buildings',
							items: [
								{ label: 'Building rules', slug: 'dnd/buildings' },
								{ label: 'Building planner', slug: 'dnd/buildings/planner' },
								{ label: 'Structures', slug: 'dnd/buildings/structures' },
								{ label: 'Rooms', slug: 'dnd/buildings/rooms' },
								{ label: 'Followers', slug: 'dnd/buildings/followers' },
							],
						},
					],
				}),
				{
					label: 'Cyberpunk',
					items: [
						{ label: 'Overview', slug: 'cyberpunk' },
						{
							label: 'Night City',
							items: [
								{ label: 'Map', slug: 'cyberpunk/night-city' },
								cityPages('Districts', 'districts'),
								cityPages('Gangs', 'gangs'),
								cityPages('Places', 'places'),
								cityPages('People', 'people'),
							],
						},
						{
							label: 'Roles',
							items: [
								{ label: 'Roles overview', slug: 'cyberpunk/roles' },
								{ label: 'Changes to the core roles', slug: 'cyberpunk/roles/core-roles' },
								...['Arasaka Assassin', 'Asset', 'Champion', 'Civvie', 'Cleaner', 'Courier', 'Doll', 'Grifter', 'Militech Mercenary', 'Private Detective', 'Roboticist', 'Shaman', 'Streetpunk', 'Trooper'].map(
									(label) => ({ label, slug: `cyberpunk/roles/${label.toLowerCase().replace(' ', '-')}` }),
								),
							],
						},
						{
							label: 'Martial Arts',
							items: [
								{ label: 'Groups and shared moves', slug: 'cyberpunk/martial-arts' },
								{ label: 'Harmony of Body and Soul', slug: 'cyberpunk/martial-arts/harmony' },
								{ label: 'Styles', slug: 'cyberpunk/martial-arts/styles' },
							],
						},
						{
							label: 'Cyberware',
							// A category with nothing in it yet is none(...). See CYBERWARE_PAGES in src/lib/cyberpunk/cyberware.ts.
							items: [
								{ label: 'Cyberware overview', slug: 'cyberpunk/cyberware' },
								{ label: 'Flying', slug: 'cyberpunk/cyberware/flying' },
								{ label: 'Fashionware', slug: 'cyberpunk/cyberware/fashionware' },
								{ label: 'Neuralware', slug: 'cyberpunk/cyberware/neuralware' },
								{ label: 'Cyberoptics', slug: 'cyberpunk/cyberware/cyberoptics' },
								{ label: 'Cyberaudio', slug: 'cyberpunk/cyberware/cyberaudio' },
								{ label: 'Internal cyberware', slug: 'cyberpunk/cyberware/internal' },
								{ label: 'External cyberware', slug: 'cyberpunk/cyberware/external' },
								{ label: 'Cyberarms', slug: 'cyberpunk/cyberware/cyberarms' },
								{ label: 'Cyberlegs', slug: 'cyberpunk/cyberware/cyberlegs' },
								{ label: 'Cyberwings', slug: 'cyberpunk/cyberware/cyberwings' },
								{ label: 'Linear frames', slug: 'cyberpunk/cyberware/linear-frames' },
								{ label: 'Full Body Conversions', slug: 'cyberpunk/cyberware/full-body-conversions' },
								{ label: 'Bioexotics', slug: 'cyberpunk/cyberware/bioexotics' },
							],
						},
						{
							label: 'Weapons',
							items: [
								{ label: 'Weapons overview', slug: 'cyberpunk/weapons' },
								{ label: 'Melee weapons', slug: 'cyberpunk/weapons/melee' },
								{ label: 'Handguns', slug: 'cyberpunk/weapons/handguns' },
								{ label: 'Shoulder arms', slug: 'cyberpunk/weapons/shoulder-arms' },
								{ label: 'Archery', slug: 'cyberpunk/weapons/archery' },
								{ label: 'Heavy weapons', slug: 'cyberpunk/weapons/heavy-weapons' },
								{ label: 'Machine guns', slug: 'cyberpunk/weapons/machine-guns' },
								{ label: 'Attachments', slug: 'cyberpunk/weapons/attachments' },
								{ label: 'Ammunition', slug: 'cyberpunk/weapons/ammunition' },
							],
						},
						{ label: 'Armor', slug: 'cyberpunk/armor' },
						{ label: 'Fashion', slug: 'cyberpunk/fashion' },
						{ label: 'Gear', slug: 'cyberpunk/gear' },
						{ label: 'Tech Upgrades', slug: 'cyberpunk/tech-upgrades' },
						{ label: 'Drugs', slug: 'cyberpunk/drugs' },
						{
							label: 'Vehicles',
							items: [
								{ label: 'Land vehicles', slug: 'cyberpunk/vehicles/land' },
								{ label: 'Air vehicles', slug: 'cyberpunk/vehicles/air' },
								{ label: 'Sea vehicles', slug: 'cyberpunk/vehicles/sea' },
								{ label: 'Vehicle upgrades', slug: 'cyberpunk/vehicles' },
								{ label: 'Bikes, skates and boards', slug: 'cyberpunk/vehicles/tricks' },
							],
						},
						{
							label: 'Drones',
							items: [
								{ label: 'Drones overview', slug: 'cyberpunk/drones' },
								{ label: 'Drone rules', slug: 'cyberpunk/drones/rules' },
								{ label: 'Building a drone', slug: 'cyberpunk/drones/building' },
								{ label: 'Upgrades', slug: 'cyberpunk/drones/upgrades' },
								{ label: 'Catalogue', slug: 'cyberpunk/drones/catalogue' },
							],
						},
						{
							label: 'ACPA',
							items: [
								{ label: 'ACPA overview', slug: 'cyberpunk/acpa' },
								{ label: 'ACPA rules', slug: 'cyberpunk/acpa/rules' },
								{ label: 'Building an ACPA', slug: 'cyberpunk/acpa/building' },
								{ label: 'Upgrades', slug: 'cyberpunk/acpa/upgrades' },
								{ label: 'Catalogue', slug: 'cyberpunk/acpa/catalogue' },
								{ label: 'ACPA planner', slug: 'cyberpunk/acpa/planner' },
							],
						},
						{
							label: 'Netrunning',
							items: [
								{ label: 'Netrunning rules', slug: 'cyberpunk/netrunning' },
								{ label: 'Interface Abilities', slug: 'cyberpunk/netrunning/interface-abilities' },
								{ label: 'Quickhacks', slug: 'cyberpunk/netrunning/quickhacks' },
								{ label: 'Hacking Agents', slug: 'cyberpunk/netrunning/hacking-agents' },
								{ label: 'Cyberdecks and Programs', slug: 'cyberpunk/netrunning/cyberdecks' },
								{ label: 'NET Architectures', slug: 'cyberpunk/netrunning/net-architectures' },
							],
						},
						{
							label: 'Apps',
							items: [
								{ label: 'App store', slug: 'cyberpunk/apps' },
								{ label: 'Rent-A-Crew!', slug: 'cyberpunk/apps/rent-a-crew' },
							],
						},
						{
							label: 'Lifestyle and housing',
							items: [
								{ label: 'Lifestyles', slug: 'cyberpunk/lifestyle' },
								{ label: 'Housing', slug: 'cyberpunk/lifestyle/housing' },
								{ label: 'Houseware and furniture', slug: 'cyberpunk/lifestyle/houseware' },
								{ label: 'Workbenches and Theatres', slug: 'cyberpunk/lifestyle/workbenches' },
								{ label: 'Art', slug: 'cyberpunk/lifestyle/art' },
								{ label: 'Humanity', slug: 'cyberpunk/humanity' },
							],
						},
						{
							label: 'Downtime',
							items: [
								{ label: 'Downtime overview', slug: 'cyberpunk/downtime' },
								{ label: 'Healing', slug: 'cyberpunk/downtime/healing' },
								{ label: 'Salvaging', slug: 'cyberpunk/downtime/salvaging' },
							],
						},
						{
							label: 'Headquarters',
							items: [
								{ label: 'Headquarters rules', slug: 'cyberpunk/headquarters' },
								{ label: 'HQ planner', slug: 'cyberpunk/headquarters/planner' },
								{ label: 'Improvements', slug: 'cyberpunk/headquarters/improvements' },
							],
						},
						{ label: 'Businesses', slug: 'cyberpunk/businesses' },
						{ label: 'Gangs', slug: 'cyberpunk/gangs' },
						{
							label: 'Pets',
							items: [
								{ label: 'Pets overview', slug: 'cyberpunk/pets' },
								soon('Animals', '/cyberpunk/pets/'),
								{ label: 'Cyberpets', slug: 'cyberpunk/cyberpets' },
								{ label: 'Dinosaurs', slug: 'cyberpunk/pets/dinosaurs' },
							],
						},
					],
				},
				{
					label: 'Final Fantasy RPG',
					items: [
						{ label: 'Overview', slug: 'ffrpg' },
						{ label: 'Playguide', slug: 'ffrpg/playguide' },
						{
							label: 'Character Creation',
							items: [
								{ label: 'Creating a character', slug: 'ffrpg/character-creation' },
								{ label: 'Advantages and Disadvantages', slug: 'ffrpg/advantages-and-disadvantages' },
								{ label: 'Advancement', slug: 'ffrpg/advancement' },
							],
						},
						{ label: 'Races', collapsed: true, items: [{ autogenerate: { directory: 'ffrpg/races' } }] },
						{
							label: 'Coming later',
							items: [
								soon('Jobs', '/ffrpg/#coming-later'),
								soon('Skills', '/ffrpg/#coming-later'),
								soon('Equipment', '/ffrpg/#coming-later'),
								soon('Combat', '/ffrpg/#coming-later'),
								soon('Magic', '/ffrpg/#coming-later'),
								soon('Adventuring', '/ffrpg/#coming-later'),
								soon('Bestiary', '/ffrpg/#coming-later'),
							],
						},
					],
				},
			],
		}),
		// Shortens the long style tags in the finished pages. Keep it last.
		shortTags(),
	],
});
