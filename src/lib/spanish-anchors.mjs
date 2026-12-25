/**
 * Gives the headings of a Spanish page (src/content/docs/es/) the anchors of the English page, so a
 * link like /dnd/standard-actions/#grappling works in both languages. Headings are matched by their
 * order. If the two pages don't have the same number of headings, the Spanish page keeps its own
 * anchors and the build says so.
 * (A hast plugin for Astro's Markdown processor, Sätteri. It must come before the processor gives
 * headings their own ids, which user plugins do, like element-headings.mjs.)
 */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import GithubSlugger from 'github-slugger';

const headings = (file) =>
	readFileSync(file, 'utf8').replace(/\r/g, '').replace(/^```[\s\S]*?^```/gm, '').match(/^#{2,4} .+$/gm) ?? [];

export function spanishAnchors() {
	return (/** @type {{ fileURL?: URL }} */ { fileURL }) => {
		const path = fileURL ? fileURLToPath(fileURL) : '';
		const english = path.replace(/([\\/])docs\1es\1/, '$1docs$1');
		if (!path || english === path || !existsSync(english)) return false;
		const theirs = headings(english);
		if (theirs.length !== headings(path).length) {
			console.warn(`[español] ${path} doesn't have the same headings as the English page, so links to its sections may not work.`);
			return false;
		}
		const slugger = new GithubSlugger();
		const ids = theirs.map((h) => slugger.slug(h.replace(/^#+ /, '').replace(/[*_`]/g, '').trim()));
		let i = 0;
		return {
			name: 'akkadia-spanish-anchors',
			element: {
				filter: ['h2', 'h3', 'h4'],
				visit(node, ctx) {
					const id = ids[i++];
					if (!id) return;
					// A heading in an element's panel already has an anchor that starts with the element (element-headings.mjs).
					const key = /^(air|earth|fire|water)-/.exec(String(node.properties?.id ?? ''))?.[1];
					const own = id.replace(/-\d+$/, '');
					ctx.setProperty(node, 'id', !key ? id : own.startsWith(`${key}-`) ? own : `${key}-${own}`);
				},
			},
		};
	};
}
