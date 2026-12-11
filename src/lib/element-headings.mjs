/**
 * For a page that holds several versions of the same rules side by side, each in its own
 *   <div class="ab-knight" data-element="air"> … </div>
 * (the Elemental Knights, dnd/classes/fighter/elemental-knights.mdx). The versions repeat their
 * headings ("## Elemental Secrets" four times), so each heading's anchor gets its element in
 * front: #air-elemental-secrets, #earth-elemental-secrets… A heading that already starts with it
 * ("## Air Knight") keeps its plain anchor, #air-knight.
 * The element picker (ElementPicker.astro) reads those anchors: a link to #fire-… opens the page
 * on the Fire Knight, and "On this page" lists only the picked element's headings.
 * (A hast plugin for Astro's Markdown processor, Sätteri, like base-links.mjs. It must come before
 * the processor gives headings their own ids, which user plugins do.)
 */

/** The same rule as slugify() in src/lib/slug.ts. */
const slugify = (text) =>
	text
		.normalize('NFKD')
		.replace(/[̀-ͯ]/g, '')
		.toLowerCase()
		.replace(/['’]/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');

export function elementHeadings() {
	return {
		name: 'akkadia-element-headings',
		element: {
			filter: ['h2', 'h3', 'h4'],
			visit(node, ctx) {
				if (typeof node.properties?.id === 'string') return;
				let key;
				for (let p = ctx.parent(node); p && p.type !== 'root'; p = ctx.parent(p)) {
					const value = p.properties?.dataElement ?? p.attributes?.find?.((a) => a.name === 'data-element')?.value;
					if (typeof value === 'string' && value) {
						key = value;
						break;
					}
				}
				if (!key) return;
				const slug = slugify(ctx.textContent(node));
				ctx.setProperty(node, 'id', slug === key || slug.startsWith(`${key}-`) ? slug : `${key}-${slug}`);
			},
		},
	};
}
