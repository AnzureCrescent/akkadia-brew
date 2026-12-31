import { defineRouteMiddleware, type StarlightRouteData } from '@astrojs/starlight/route-data';
import { getAmmunition, getAttachments, getWeapons, WEAPON_TYPES } from './lib/cyberpunk/weapons';
import { AMMO_GROUPS, ATTACHMENT_GROUPS } from './lib/cyberpunk/plain-weapons';
import { getGear, getTechUpgrades } from './lib/cyberpunk/gear';
import { GEAR_GROUPS } from './lib/cyberpunk/gear-groups';
import { TECH_UPGRADE_GROUPS } from './lib/cyberpunk/tech-upgrade-groups';
import { getDrugs } from './lib/cyberpunk/drugs';
import { getFashion } from './lib/cyberpunk/fashion';
import { UPGRADE_GROUPS, VEHICLE_KINDS } from './lib/cyberpunk/vehicle-groups';
import { getVehicles, getVehicleUpgrades } from './lib/cyberpunk/vehicles';
import { areaOf, getCity, slug } from './lib/cyberpunk/city';
import { getCyberArmor } from './lib/cyberpunk/armor';
import { ARMOR_GROUPS } from './lib/cyberpunk/armor-groups';
import { getArmor } from './lib/dnd/armor';
import { getClassSpells, levelHeading } from './lib/dnd/class-spells';
import { getCombatOptions } from './lib/dnd/combat';
import { getConditions } from './lib/dnd/conditions';
import { getDnd } from './lib/dnd/data';
import { getFeats } from './lib/dnd/feats';
import { getItems } from './lib/dnd/items';
import { getMagicItems } from './lib/dnd/magic-items';
import { getMaterials, TYPE_PAGES } from './lib/dnd/materials';
import { getSpells } from './lib/dnd/spells';
import { slugify } from './lib/slug';
import { sectionFromPath } from './lib/systems';
import { alphabetical, conditionEs, isEs, isStale, optionEs, toEnglish, translator } from './lib/es';
import { stripBase, withBase } from './lib/url';

// Both languages' addresses count as the same page here, so everything below works for /es/dnd/ too.
const normalizePath = toEnglish;

type Entry = StarlightRouteData['sidebar'][number];
type Link = Extract<Entry, { type: 'link' }>;

const links = (entries: Entry[]): Link[] =>
	entries.flatMap((e) => (e.type === 'link' ? [e] : links(e.entries)));

const isSoon = (l: Link) => String(l.attrs?.class ?? '').split(' ').includes('soon');

/**
 * Runs for every page before it is drawn:
 * 1. Shows only the sidebar of the game the page belongs to.
 * 2. On a weapon page, turns each weapon group link (Axes, Blades...) into a folder listing its weapons.
 *    Everywhere else it stays a link to the group's page: the menu is copied into every page of the
 *    site, so listing every weapon there made each new weapon grow all of them.
 * 3. Adds the weapon tables, bombs, properties, combat options, feats, armor tables, armor
 *    properties, whetblades, conditions, a class spell list's levels and a material type's
 *    materials to "On this page". On the Cyberpunk weapon, armor, gear, drugs and vehicle pages, each group's weapons, attachments, ammunition, armor, gear, drugs or vehicles.
 * 4. On a spell card, marks its level page in the sidebar. On an echo's page, marks its tier page.
 *    On an armor piece's page, marks Armor tables. On a graft's page, marks the Grafts overview.
 *    On a magic item's page, marks its kind's list (Consumables…). On a room's or a room modification's
 *    page, marks Rooms; on a structure's, Structures. On a Night City person's page, marks People; on a place's or gang's, its neighborhood.
 * 5. On a Spanish page (/es/dnd/): keeps the pages that are only in English out of the Spanish search,
 *    and says so when the English version changed after the translation.
 * The Previous/Next links at the bottom of pages are turned off in astro.config.mjs (pagination: false).
 */
export const onRequest = defineRouteMiddleware(async (context) => {
	const route = context.locals.starlightRoute;
	const here = normalizePath(context.url.pathname);
	const section = sectionFromPath(context.url.pathname);
	const es = isEs(context.url.pathname);

	if (es) {
		// Only D&D is in Spanish, so the site's name goes to the one landing page.
		route.siteTitleHref = withBase('');
		if (route.isFallback) {
			route.entry = { ...route.entry, data: { ...route.entry.data, pagefind: false } };
		} else {
			const page = stripBase(here).replace(/\/+$/, '');
			if (isStale(page)) {
				console.warn(`[español] The English /${page}/ changed after it was translated.`);
				const content = `Las reglas en inglés de esta página cambiaron después de esta traducción. <a href="${here}" hreflang="en">Ver la versión en inglés</a>`;
				route.entry = { ...route.entry, data: { ...route.entry.data, banner: { content } } };
			}
		}
	}

	if (section === 'hub') {
		route.sidebar = [];
		return;
	}

	const prefix = normalizePath(withBase(`${section}/`));
	const mine = route.sidebar.find(
		(e) => e.type === 'group' && links(e.entries).some((l) => normalizePath(l.href).startsWith(prefix)),
	);
	if (mine && mine.type === 'group') route.sidebar = mine.entries;

	const guns = here.startsWith(normalizePath(withBase('cyberpunk/weapons/')));
	if (guns && route.toc) {
		for (const item of route.toc.items) {
			const type = WEAPON_TYPES.find((t) => t === item.slug || t === `${item.slug}-melee`);
			if (type) item.children.push(...(await getWeapons(type)).map((w) => ({ depth: 3, slug: w.anchor, text: w.name, children: [] })));
			const group = ATTACHMENT_GROUPS.find((g) => g === item.slug);
			if (group) item.children.push(...(await getAttachments(group)).map((a) => ({ depth: 3, slug: a.anchor, text: a.name, children: [] })));
			const ammo = AMMO_GROUPS.find((g) => g === item.slug);
			if (ammo) item.children.push(...(await getAmmunition(ammo)).map((a) => ({ depth: 3, slug: a.anchor, text: a.name, children: [] })));
		}
	}

	if (here === normalizePath(withBase('cyberpunk/gear/')) && route.toc) {
		for (const item of route.toc.items) {
			const group = GEAR_GROUPS.find((g) => g === item.slug);
			if (group) item.children.push(...(await getGear(group)).map((g) => ({ depth: 3, slug: g.anchor, text: g.name, children: [] })));
		}
	}

	if (here === normalizePath(withBase('cyberpunk/tech-upgrades/')) && route.toc) {
		for (const item of route.toc.items) {
			const group = TECH_UPGRADE_GROUPS.find((g) => g === item.slug);
			if (group) item.children.push(...(await getTechUpgrades(group)).map((u) => ({ depth: 3, slug: u.anchor, text: u.name, children: [] })));
		}
	}

	if (here === normalizePath(withBase('cyberpunk/drugs/')) && route.toc) {
		const list = route.toc.items.find((i) => i.slug === 'street-drugs');
		if (list) list.children.push(...(await getDrugs()).map((d) => ({ depth: 3, slug: d.anchor, text: d.name, children: [] })));
	}

	if (here === normalizePath(withBase('cyberpunk/fashion/')) && route.toc) {
		const list = route.toc.items.find((i) => i.slug === 'styles');
		if (list) list.children.push(...(await getFashion()).map((s) => ({ depth: 3, slug: s.anchor, text: s.name, children: [] })));
	}

	if (here === normalizePath(withBase('cyberpunk/armor/')) && route.toc) {
		for (const item of route.toc.items) {
			const group = ARMOR_GROUPS.find((g) => g === item.slug);
			if (group) item.children.push(...(await getCyberArmor(group)).map((a) => ({ depth: 3, slug: a.anchor, text: a.name, children: [] })));
		}
	}

	if (['air', 'land', 'sea'].some((page) => here === normalizePath(withBase(`cyberpunk/vehicles/${page}/`))) && route.toc) {
		for (const item of route.toc.items) {
			const group = VEHICLE_KINDS.find((g) => g === item.slug);
			if (group) item.children.push(...(await getVehicles(group)).map((v) => ({ depth: 3, slug: v.anchor, text: v.name, children: [] })));
		}
	}

	if (here === normalizePath(withBase('cyberpunk/vehicles/')) && route.toc) {
		for (const item of route.toc.items) {
			const group = UPGRADE_GROUPS.find((g) => g === item.slug);
			if (group) item.children.push(...(await getVehicleUpgrades(group)).map((u) => ({ depth: 3, slug: u.anchor, text: u.name, children: [] })));
		}
	}

	// The menu has Night City's neighborhoods, not what's in them: on somebody's page mark People, and on a place's or a
	// gang's, its neighborhood.
	const cityPage = here.match(/night-city\/(people|places|gangs)\/([^/]+)/);
	if (cityPage) {
		const city = await getCity();
		const e = [...city.places, ...city.gangs].find((x) => slug(x.name) === cityPage[2]);
		const target = cityPage[1] === 'people' ? 'people/' : `districts/${slug(areaOf(city, e) ?? '')}/`;
		for (const l of links(route.sidebar)) if (normalizePath(l.href) === normalizePath(withBase(`cyberpunk/night-city/${target}`))) l.isCurrent = true;
	}

	if (section === 'dnd') {
		const dnd = await getDnd();
		const groupByHref = new Map(dnd.groups.map((g) => [normalizePath(g.href), g]));

		const abc = alphabetical(context.url.pathname);
		const expand = (entries: Entry[]): Entry[] =>
			entries.map((e) => {
				if (e.type === 'group') return { ...e, entries: expand(e.entries) };
				const group = groupByHref.get(normalizePath(e.href));
				if (!group) return e;
				return {
					type: 'group',
					label: e.label,
					collapsed: true,
					badge: undefined,
					entries: [
						{ ...e, label: es ? 'Ver todas' : `All ${group.name.toLowerCase()}` },
						...abc(group.weapons, (w) => w.name).map((w) => ({
							type: 'link' as const,
							label: w.name,
							href: w.href,
							isCurrent: normalizePath(w.href) === here,
							badge: undefined,
							attrs: {},
						})),
					],
				};
			});
		if (here.startsWith(normalizePath(withBase('dnd/weapons/')))) route.sidebar = expand(route.sidebar);
		if (es) {
			// The classes, A to Z by their Spanish names, after the overview.
			const byName = (entries: Entry[]): Entry[] =>
				entries.map((e) => {
					if (e.type !== 'group') return e;
					if (e.label !== 'Clases') return { ...e, entries: byName(e.entries) };
					return { ...e, entries: [...e.entries.filter((c) => c.type === 'link'), ...abc(e.entries.filter((c) => c.type === 'group'), (c) => c.label)] };
				});
			route.sidebar = byName(route.sidebar);
		}

		// On a spell card (/dnd/spells/<level>/<spell>/), mark its level page so the Spells group opens there.
		// Only links inside Spells count: the D&D Overview (/dnd/) also starts the address, but isn't current.
		const spellsRoot = normalizePath(withBase('dnd/spells/'));
		if (here.startsWith(spellsRoot)) {
			for (const l of links(route.sidebar)) {
				const href = normalizePath(l.href);
				if (href.startsWith(spellsRoot) && href !== spellsRoot && href !== here && here.startsWith(href)) {
					l.isCurrent = true;
				}
			}
		}

		// On an echo's page (/dnd/echoes/<tier>/<echo>/), mark its tier page so the Echoes group opens there.
		const echoesRoot = normalizePath(withBase('dnd/echoes/'));
		if (here.startsWith(echoesRoot) && here.slice(echoesRoot.length).split('/').filter(Boolean).length === 2) {
			for (const l of links(route.sidebar)) {
				const href = normalizePath(l.href);
				if (href.startsWith(echoesRoot) && href !== echoesRoot && here.startsWith(href)) l.isCurrent = true;
			}
		}

		// On an armor piece's page (/dnd/armor/<slot>/<piece>/), mark Armor tables so the Armor group opens there.
		const armorRoot = normalizePath(withBase('dnd/armor/'));
		if (here.startsWith(armorRoot) && here.slice(armorRoot.length).split('/').filter(Boolean).length === 2) {
			const tables = normalizePath(withBase('dnd/armor/tables/'));
			for (const l of links(route.sidebar)) if (normalizePath(l.href) === tables) l.isCurrent = true;
		}

		// On a graft's page (/dnd/grafts/<graft>/), mark the Grafts overview so the Grafts group opens there.
		const graftsRoot = normalizePath(withBase('dnd/grafts/'));
		const sidebarLinks = links(route.sidebar);
		if (here.startsWith(graftsRoot) && !sidebarLinks.some((l) => normalizePath(l.href) === here)) {
			for (const l of sidebarLinks) if (normalizePath(l.href) === graftsRoot) l.isCurrent = true;
		}

		// On a magic item's page (/dnd/magic-items/<item>/), mark its kind's list so the Magic Items group opens there.
		const itemsRoot = normalizePath(withBase('dnd/magic-items/'));
		if (here.startsWith(itemsRoot) && !sidebarLinks.some((l) => normalizePath(l.href) === here)) {
			const { pages, kinds } = await getMagicItems();
			const item = pages.find((i) => normalizePath(i.href) === here);
			const list = kinds.find((k) => k.key === item?.kind);
			if (list) for (const l of sidebarLinks) if (normalizePath(l.href) === normalizePath(list.href)) l.isCurrent = true;
		}

		// On a room's, a room modification's or a structure's page, mark its list in the Buildings group.
		for (const [pages, list] of [['rooms', 'rooms'], ['room-modifications', 'rooms'], ['structures', 'structures']]) {
			const root = normalizePath(withBase(`dnd/buildings/${pages}/`));
			const listHref = normalizePath(withBase(`dnd/buildings/${list}/`));
			if (here.startsWith(root) && here !== listHref)
				for (const l of sidebarLinks) if (normalizePath(l.href) === listHref) l.isCurrent = true;
		}

		// "On this page" for pages whose headings come from data rather than Markdown.
		const toc = route.toc;
		const rel = stripBase(normalizePath(context.url.pathname)).replace(/\/+$/, '');
		const tr = translator(context.url.pathname);
		const group = dnd.groups.find((g) => rel === `dnd/weapons/${g.id}`);
		if (toc && group) {
			for (const t of group.tables) {
				if (t.heading === group.name) continue;
				toc.items.push({ depth: 2, slug: t.anchor, text: tr(t.heading), children: [] });
			}
		}
		if (toc && rel === 'dnd/weapons/bombs') {
			const parent = toc.items.find((i) => i.slug === 'bomb-variants') ?? toc.items.at(-1)!;
			for (const b of abc(dnd.bombs, (b) => b.data.name)) {
				parent.children.push({ depth: 3, slug: `${slugify(b.data.name)}-bomb`, text: `${b.data.name} Bomb`, children: [] });
			}
		}
		if (toc && rel === 'dnd/combat-options') {
			const options = await getCombatOptions();
			for (const item of toc.items) {
				for (const o of options) {
					if (slugify(o.category) === item.slug) {
						item.children.push({ depth: 3, slug: o.anchor, text: (es && (await optionEs(o.id))?.data.name) || o.name, children: [] });
					}
				}
			}
		}
		if (toc && rel.startsWith('dnd/feats/')) {
			const group = (await getFeats()).groups.find((g) => rel === `dnd/feats/${g.key}`);
			for (const f of abc(group?.feats ?? [], (f) => f.name)) toc.items.push({ depth: 2, slug: f.anchor, text: f.name, children: [] });
		}
		if (toc && rel === 'dnd/armor/tables') {
			for (const slot of (await getArmor()).slots) {
				toc.items.push({ depth: 2, slug: slot.anchor, text: tr(slot.name), children: [] });
			}
		}
		if (toc && rel === 'dnd/armor/properties') {
			const parent = toc.items.find((i) => i.slug === 'all-properties') ?? toc.items.at(-1)!;
			for (const p of abc((await getArmor()).properties, (p) => p.name)) {
				parent.children.push({ depth: 3, slug: p.anchor, text: p.name, children: [] });
			}
		}
		// A material type's page (Metals, Woods, Catalysts…): one box per material.
		if (toc && rel.startsWith('dnd/crafting/materials/')) {
			const type = Object.entries(TYPE_PAGES).find(([, page]) => page === `${rel}/`)?.[0];
			for (const m of (await getMaterials()).filter((m) => m.type === type)) {
				toc.items.push({ depth: 2, slug: m.anchor, text: m.name, children: [] });
			}
		}
		if (toc && rel === 'dnd/adventuring-gear/whetblades') {
			const parent = toc.items.find((i) => i.slug === 'the-whetblades') ?? toc.items.at(-1)!;
			for (const w of (await getItems()).whetblades) parent.children.push({ depth: 3, slug: w.anchor, text: w.name, children: [] });
		}
		if (toc && rel === 'dnd/conditions') {
			const conditions = abc(await getConditions(), (c) => c.name);
			for (const item of toc.items) {
				const group = item.slug === 'server-conditions' ? 'Server' : item.slug === 'core-conditions' ? 'Core' : undefined;
				for (const c of conditions.filter((c) => c.group === group)) {
					item.children.push({ depth: 3, slug: c.anchor, text: (es && (await conditionEs(c.anchor))?.data.name) || c.name, children: [] });
				}
			}
		}
		const classSpells = route.entry.data.classSpells;
		if (toc && classSpells) {
			for (const l of (await getClassSpells(classSpells.class)).levels) {
				const h = levelHeading(l.level);
				toc.items.push({ depth: 2, slug: h.slug, text: tr(h.text), children: [] });
			}
		}
		if (toc && rel === 'dnd/weapons/properties') {
			const parent = toc.items.find((i) => i.slug === 'all-properties') ?? toc.items.at(-1)!;
			for (const p of abc(dnd.properties, (p) => p.name)) {
				parent.children.push({ depth: 3, slug: p.anchor, text: p.name, children: [] });
			}
		}
	}

	// "Coming later" entries are never the current page.
	for (const l of links(route.sidebar)) if (isSoon(l)) l.isCurrent = false;
});
