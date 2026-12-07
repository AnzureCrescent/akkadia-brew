import { defineRouteMiddleware, type StarlightRouteData } from '@astrojs/starlight/route-data';
import { getDnd } from './lib/dnd/data';
import { slugify } from './lib/slug';
import { sectionFromPath } from './lib/systems';
import { normalizePath, stripBase, withBase } from './lib/url';

type Entry = StarlightRouteData['sidebar'][number];
type Link = Extract<Entry, { type: 'link' }>;

const links = (entries: Entry[]): Link[] =>
	entries.flatMap((e) => (e.type === 'link' ? [e] : links(e.entries)));

const isSoon = (l: Link) => String(l.attrs?.class ?? '').split(' ').includes('soon');

/**
 * Runs for every page before it is drawn:
 * 1. Shows only the sidebar of the game the page belongs to.
 * 2. Turns each weapon group link (Axes, Blades...) into a folder listing its weapons.
 * 3. Adds the weapon tables, bombs and properties to "On this page".
 * 4. Recomputes the Previous/Next links at the bottom of the page.
 */
export const onRequest = defineRouteMiddleware(async (context) => {
	const route = context.locals.starlightRoute;
	const here = normalizePath(context.url.pathname);
	const section = sectionFromPath(context.url.pathname);

	if (section === 'hub') {
		route.sidebar = [];
		route.pagination = { prev: undefined, next: undefined };
		return;
	}

	const prefix = normalizePath(withBase(`${section}/`));
	const mine = route.sidebar.find(
		(e) => e.type === 'group' && links(e.entries).some((l) => normalizePath(l.href).startsWith(prefix)),
	);
	if (mine && mine.type === 'group') route.sidebar = mine.entries;

	if (section === 'dnd') {
		const dnd = await getDnd();
		const groupByHref = new Map(dnd.groups.map((g) => [normalizePath(g.href), g]));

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
						{ ...e, label: `All ${group.name.toLowerCase()}` },
						...group.weapons.map((w) => ({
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
		route.sidebar = expand(route.sidebar);

		// "On this page" for pages whose headings come from data rather than Markdown.
		const toc = route.toc;
		const rel = stripBase(context.url.pathname).replace(/\/+$/, '');
		const group = dnd.groups.find((g) => rel === `dnd/weapons/${g.id}`);
		if (toc && group) {
			for (const t of group.tables) {
				if (t.heading === group.name) continue;
				toc.items.push({ depth: 2, slug: t.anchor, text: t.heading, children: [] });
			}
		}
		if (toc && rel === 'dnd/weapons/bombs') {
			const parent = toc.items.find((i) => i.slug === 'bomb-variants') ?? toc.items.at(-1)!;
			for (const b of dnd.bombs) {
				parent.children.push({ depth: 3, slug: `${slugify(b.data.name)}-bomb`, text: `${b.data.name} Bomb`, children: [] });
			}
		}
		if (toc && rel === 'dnd/weapons/properties') {
			const parent = toc.items.find((i) => i.slug === 'all-properties') ?? toc.items.at(-1)!;
			for (const p of dnd.properties) {
				parent.children.push({ depth: 3, slug: p.anchor, text: p.name, children: [] });
			}
		}
	}

	// "Coming later" entries are never the current page and are skipped by Previous/Next.
	const all = links(route.sidebar);
	for (const l of all) if (isSoon(l)) l.isCurrent = false;
	const pages = all.filter((l) => !isSoon(l));
	const index = pages.findIndex((l) => normalizePath(l.href) === here);
	route.pagination = {
		prev: index > 0 ? pages[index - 1] : undefined,
		next: index >= 0 && index < pages.length - 1 ? pages[index + 1] : undefined,
	};
});
