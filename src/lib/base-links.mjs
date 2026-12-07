/**
 * Adds the site's base path to links that start with "/" in Markdown and MDX files.
 * On GitHub Pages the site lives at /<repo-name>/, so a link written as
 * /dnd/weapons/ has to become /<repo-name>/dnd/weapons/ to work there.
 * (A hast plugin for Astro's Markdown processor, Sätteri.)
 */
export function baseLinks(base = '/') {
	const prefix = base.replace(/\/+$/, '');
	if (!prefix) return false;
	return {
		name: 'akkadia-base-links',
		element: {
			filter: ['a'],
			visit(node, ctx) {
				const href = node.properties?.href;
				if (typeof href !== 'string' || !href.startsWith('/') || href.startsWith('//')) return;
				if (href === prefix || href.startsWith(prefix + '/')) return;
				ctx.setProperty(node, 'href', prefix + href);
			},
		},
	};
}
