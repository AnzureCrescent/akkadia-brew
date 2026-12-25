/**
 * Marks the line under each class or subclass feature's heading, like "*3rd-level Porter feature*"
 * ("*Rasgo de Porter de nivel 3*" in Spanish),
 * with the class ab-feature-line, so it can be styled as a quiet label (theme.css, section 15).
 * Only a paragraph that is nothing but that italic line is marked.
 * (A hast plugin for Astro's Markdown processor, Sätteri, like base-links.mjs.)
 */
const LINE = /^(?:\d+(?:st|nd|rd|th)-level .+ feature|Rasgo de .+ de nivel \d+)(?: \(.+\))?$/;

export function featureLines() {
	return {
		name: 'akkadia-feature-lines',
		element: {
			filter: ['p'],
			visit(node, ctx) {
				const kids = (node.children ?? []).filter((c) => !(c.type === 'text' && !c.value.trim()));
				if (kids.length !== 1) return;
				const em = kids[0];
				if (em.type !== 'element' || em.tagName !== 'em') return;
				const text = (em.children ?? []).map((c) => (c.type === 'text' ? c.value : '')).join('');
				if (!LINE.test(text.trim())) return;
				const old = node.properties?.className;
				const classes = Array.isArray(old) ? old : old ? String(old).split(/\s+/) : [];
				ctx.setProperty(node, 'className', [...classes, 'ab-feature-line']);
			},
		},
	};
}
