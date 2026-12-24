/**
 * Links condition names in the D&D rules to the Conditions page, so a tap opens their rules in a
 * popup (ConditionPopup.astro). The first time each condition is named in a document (a page, a feat,
 * a combat option, a weapon property...), the word becomes a link: "knocked prone" → prone → #prone.
 * Words inside links, headings, code and table headers are left alone, and so is a word that isn't
 * the condition ("you may have frightened travelers"): write it as <span class="ab-plain">frightened</span>.
 * On a page that holds several versions of its rules in <div data-element="..."> panels (the
 * Elemental Knights), each panel counts as its own document, since only one shows at a time.
 * (A hast plugin for Astro's Markdown processor, Sätteri, like base-links.mjs.)
 */

/**
 * The words it looks for, and the anchor on /dnd/conditions/ each one opens. Every anchor must be
 * a condition file in src/content/dnd/conditions/ (the build checks this).
 */
export const CONDITION_WORDS = [
	[/\bUpper Hand\b/, 'the-upper-hand'],
	[/\bblinded\b/i, 'blinded'],
	[/\bcharmed\b/i, 'charmed'],
	[/\bdeafened\b/i, 'deafened'],
	[/\bdazed\b/i, 'dazed'],
	[/\bdrowsy\b/i, 'drowsy'],
	[/\bfrightened\b/i, 'frightened'],
	[/\bfrostbit(?:ten|e)\b/i, 'frostbitten'],
	[/\bgrappled\b/i, 'grappled'],
	[/\bincapacitated\b/i, 'incapacitated'],
	[/\binvisible\b/i, 'invisible'],
	[/\bparalyzed\b/i, 'paralyzed'],
	[/\bpetrified\b/i, 'petrified'],
	[/\bpoisoned\b/i, 'poisoned'],
	[/\bprone\b/i, 'prone'],
	[/\brestrained\b/i, 'restrained'],
	[/\bstunned\b/i, 'stunned'],
	[/\bunconscious\b/i, 'unconscious'],
];

/** The same for the Spanish pages, whose words change with gender and number: derribado, derribadas. */
export const CONDITION_WORDS_ES = [
	[/\bPosición Dominante\b/, 'the-upper-hand'],
	[/\bcegad[oa]s?\b/i, 'blinded'],
	[/\bhechizad[oa]s?\b/i, 'charmed'],
	[/\bensordecid[oa]s?\b/i, 'deafened'],
	[/\bdesorientad[oa]s?\b/i, 'dazed'],
	[/\bsomnolient[oa]s?\b/i, 'drowsy'],
	[/\basustad[oa]s?\b/i, 'frightened'],
	[/\bentumecid[oa]s?\b/i, 'frostbitten'],
	[/\bagarrad[oa]s?\b/i, 'grappled'],
	[/\bincapacitad[oa]s?\b/i, 'incapacitated'],
	[/\binvisibles?\b/i, 'invisible'],
	[/\bparalizad[oa]s?\b/i, 'paralyzed'],
	[/\bpetrificad[oa]s?\b/i, 'petrified'],
	[/\benvenenad[oa]s?\b/i, 'poisoned'],
	[/\bderribad[oa]s?\b/i, 'prone'],
	[/\bapresad[oa]s?\b/i, 'restrained'],
	[/\baturdid[oa]s?\b/i, 'stunned'],
	[/\binconscientes?\b/i, 'unconscious'],
];

const SKIP = new Set(['a', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'code', 'pre', 'th', 'script', 'style']);

/**
 * Finds condition words in a piece of text. `linked` holds the anchors already linked in this document;
 * `own` is an anchor never to link (a condition's own entry). Returns the pieces in order:
 * strings for plain text, { word, anchor } for a link.
 */
export function splitConditions(text, linked, own, words = CONDITION_WORDS) {
	const parts = [];
	let rest = text;
	for (;;) {
		let best;
		for (const [re, anchor] of words) {
			if (linked.has(anchor) || anchor === own) continue;
			const m = re.exec(rest);
			if (m && (!best || m.index < best.index)) best = { index: m.index, word: m[0], anchor };
		}
		if (!best) break;
		if (best.index > 0) parts.push(rest.slice(0, best.index));
		parts.push({ word: best.word, anchor: best.anchor });
		linked.add(best.anchor);
		rest = rest.slice(best.index + best.word.length);
	}
	if (rest) parts.push(rest);
	return parts;
}

/** @param {string} base the site's base path */
export function conditionLinks(base = '/') {
	const root = base.replace(/\/+$/, '');
	return (/** @type {{ fileURL?: URL }} */ { fileURL }) => {
		const path = fileURL ? decodeURIComponent(fileURL.pathname).replace(/\\/g, '/') : '';
		// Only the D&D rules, and not the Conditions page itself.
		if (!/\/src\/content\/(docs\/)?(es\/)?dnd\//.test(path) || /\/docs\/(es\/)?dnd\/conditions\.mdx$/.test(path)) return false;
		const es = /\/src\/content\/(docs\/)?es\//.test(path);
		const words = es ? CONDITION_WORDS_ES : CONDITION_WORDS;
		const page = `${root}/${es ? 'es/' : ''}dnd/conditions/`;
		// A condition's own entry doesn't link to itself.
		const own = /\/src\/content\/(?:es\/)?dnd\/conditions\/([^/]+)\.md$/.exec(path)?.[1];
		const linked = new Set();
		// A page can hold several versions of its rules, each in a <div data-element="..."> with only
		// one showing at a time (the Elemental Knights). Each version links its own first mentions.
		const perElement = new Map();
		return {
			name: 'akkadia-condition-links',
			text(node, ctx) {
				if (!node.value || !words.some(([re]) => re.test(node.value))) return;
				// In a data file's Markdown, the span around a word comes as raw HTML beside it, not around it.
				const near = ctx.parent(node)?.children ?? [];
				const at = near.findIndex((n) => n === node || (n.type === 'text' && n.value === node.value));
				if (at > 0 && near[at - 1].type === 'raw' && /^<span class="ab-plain">$/.test(near[at - 1].value)) return;
				let seen = linked;
				for (let p = ctx.parent(node); p && p.type !== 'root'; p = ctx.parent(p)) {
					const tag = p.tagName ?? p.name;
					if (tag && SKIP.has(String(tag).toLowerCase())) return;
					const cls = p.properties?.className ?? p.attributes?.find?.((a) => a.name === 'class')?.value;
					if (cls && (Array.isArray(cls) ? cls : String(cls).split(/\s+/)).includes('ab-plain')) return;
					const element = p.properties?.dataElement ?? p.attributes?.find?.((a) => a.name === 'data-element')?.value;
					if (seen === linked && typeof element === 'string' && element) {
						if (!perElement.has(element)) perElement.set(element, new Set());
						seen = perElement.get(element);
					}
				}
				const parts = splitConditions(node.value, seen, own, words);
				if (parts.length === 1 && typeof parts[0] === 'string') return;
				ctx.replaceNode(
					node,
					parts.map((part) =>
						typeof part === 'string'
							? { type: 'text', value: part }
							: {
									type: 'element',
									tagName: 'a',
									properties: { href: `${page}#${part.anchor}`, className: ['ab-cond'] },
									children: [{ type: 'text', value: part.word }],
								},
					),
				);
			},
		};
	};
}
