/**
 * Puts the text of data tables and lists into Spanish on the Spanish pages (src/middleware.ts).
 * The rules live once, in the English data files. Each file in src/content/es/dnd/tables/ is a list of
 * English phrase: Spanish phrase, for the text a table, list or button shows on the page.
 *   - A phrase must match the English exactly. If the English changes, the page shows the new English
 *     until its line here is updated, never an old rule.
 *   - <1>…</1> marks the first link, bold or italic in a phrase, <2>…</2> the second, and so on.
 *   - # stands for any number: "# hours": "# horas".
 *   - The text right inside an element with translate="no" is a name: it's looked up only in
 *     src/content/es/dnd/names.yaml, for a name that's also a word in a table. data-names="spell" on the
 *     element looks for "spell: Light" first, for a name two things share (the spell and the property).
 *   - What isn't a phrase in the tables is put together from names.yaml: "Finesse, Light, Thrown (20/60)".
 *   - A line of facts ("Equipped room · Trade: smith") and a bold name before a rule ("Monk, your room: …")
 *     are looked up piece by piece.
 */
const INLINE = new Set(['a', 'b', 'strong', 'em', 'i', 's']);
const ATTRS = /\s(data-l|aria-label|placeholder|title|label)="([^"]*)"/g;
const decode = (s) =>
	s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
		.replace(/&nbsp;/g, '\u00a0').replace(/&quot;/g, '"').replace(/&lt;/g, '‹').replace(/&gt;/g, '›').replace(/&amp;/g, '&');
const encode = (s) => s.replace(/&/g, '&amp;').replace(/‹/g, '&lt;').replace(/›/g, '&gt;');
const NUMBER = /\d+(?:,\d{3})*(?:\.\d+)?/g;
const tidy = (s) => s.replace(/[ \u00a0\t\r\n]+/g, ' ').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').trim();

const TYPES = {
	Wood: 'Madera', Stone: 'Piedra', Metal: 'Metal', Cloth: 'Tela', Gems: 'Gemas', Essences: 'Esencias',
	Catalysts: 'Catalizadores', 'cooking ingredients': 'ingredientes de cocina', or: 'o', and: 'y',
};
const TYPE_WORDS = new RegExp(`\\b(${Object.keys(TYPES).join('|')})\\b`, 'g');

/** Where tableWords() keeps the names (src/content/es/dnd/names.yaml) next to the phrases. */
export const NAMES = Symbol('names');
const SEAM = /(<\/?\d+>|, | · |; | \+ | \/ |[()]|: |\/(?=[A-Z]))/;
/** A name, or a list made only of names. `kind` says what sort of name to prefer. */
export function nameOf(words, key, kind) {
	const names = words[NAMES] ?? {};
	const one = (text) => {
		const m = /^(\s*)((?:and|or) )?(.*?)([.,:]?\s*)$/s.exec(text);
		if (!/\p{L}{2}/u.test(m[3])) return text;
		const found = (kind && names[`${kind}: ${m[3]}`]) ?? exact(names, m[3]);
		return found === undefined ? undefined : m[1] + (m[2] === 'and ' ? 'y ' : m[2] ? 'o ' : '') + found + m[4];
	};
	const whole = one(key);
	if (whole !== undefined) return whole;
	const cut = key.split(SEAM);
	const parts = [];
	for (let i = 0; i < cut.length; i++) {
		// A name that has a comma itself, in a list: "Sap, Sword, bastard, Whip".
		const long = i % 2 ? undefined : [5, 3].find((n) => cut.length >= i + n && cut[i + 1] === ', ' && Object.hasOwn(names, cut.slice(i, i + n).join('')));
		parts.push(long ? names[cut.slice(i, i + long).join('')] : i % 2 ? cut[i] : one(cut[i]));
		if (long) i += long - 1;
	}
	return parts.length > 1 && parts.every((t) => t !== undefined) ? parts.join('') : undefined;
}

/** The phrase as written, or with its numbers as #. */
function exact(words, key) {
	if (Object.hasOwn(words, key)) return words[key];
	const numbers = key.replace(/<\/?\d+>/g, '').match(NUMBER);
	if (!numbers) return;
	const shape = key.replace(/<\/?\d+>|\d+(?:,\d{3})*(?:\.\d+)?/g, (m) => (m[0] === '<' ? m : '#'));
	if (!Object.hasOwn(words, shape)) return;
	let i = 0;
	return words[shape].replace(/#/g, () => numbers[i++] ?? '#');
}

/** A piece of a phrase, whose tags are numbered from where the phrase left off. */
function piece(words, text) {
	const tags = [...text.matchAll(/<(\d+)>/g)].map((m) => +m[1]);
	const first = tags.length ? Math.min(...tags) - 1 : 0;
	const move = (s, by) => s.replace(/<(\/?)(\d+)>/g, (_, slash, n) => `<${slash}${+n + by}>`);
	const own = move(text, -first);
	const found = lookUp(words, own) ?? (/^<1>[^<]*<\/1>$/.test(own) ? wrap(lookUp(words, own.slice(3, -4))) : undefined);
	return found === undefined ? undefined : move(found, first);
}
const wrap = (s) => (s === undefined ? s : `<1>${s}</1>`);

/**
 * Looks a phrase up. When the whole phrase has no line, it's put together from its pieces:
 * "Trade: smith · Can also be: forge", "Monk, your room: You have…", "Wood, Stone, or Metal".
 */
export function lookUp(words, key) {
	const found = exact(words, key);
	if (found !== undefined) return found;
	if (key.includes('· ')) {
		const lead = key.startsWith('· ') ? '· ' : '';
		const parts = key.slice(lead.length).split(' · ');
		if (!lead && parts.length < 2) return nameOf(words, key);
		const done = parts.map((p) => piece(words, p));
		return done.some((d) => d !== undefined) ? lead + done.map((d, i) => d ?? parts[i]).join(' · ') : undefined;
	}
	const bold = /^<1>(.+?)([.:])<\/1> (.+)$/.exec(key);
	if (bold) {
		const rest = piece(words, bold[3]);
		const who = bold[1].endsWith(', your room') ? `${nameOf(words, bold[1].slice(0, -', your room'.length)) ?? bold[1].slice(0, -', your room'.length)}, tu habitación` : (piece(words, bold[1]) ?? bold[1]);
		return rest === undefined ? undefined : `<1>${who}${bold[2]}</1> ${rest}`;
	}
	// Types of material: "300 Gems or Essences", "Metal, Catalysts, or Wood".
	if (/(Wood|Stone|Metal|Cloth|Gems|Essences|Catalysts)/.test(key) && !/[a-zA-Z]/.test(key.replace(TYPE_WORDS, '')))
		return key.replace(/, or /g, ' or ').replace(TYPE_WORDS, (w) => TYPES[w]);
	return nameOf(words, key);
}

/** Calls `visit(phrase, isName, kind)` for every phrase in the HTML; what it returns, if anything, replaces it. */
export function mapPhrases(html, visit) {
	const out = [];
	let run = [];
	let skip = '';
	let open = 0;
	let keep = false;
	let kind;
	/** What a tag says in its attributes: a label, a tooltip. */
	const attrs = (tag) =>
		tag.replace(ATTRS, (all, name, value) => {
			const es = value && visit(tidy(decode(value)));
			return es === undefined || es === '' ? all : ` ${name}="${encode(es).replace(/"/g, '&quot;')}"`;
		});
	const flush = () => {
		const before = [];
		const after = [];
		while (run.length && !run[0].trim()) before.push(run.shift());
		while (run.length && !run.at(-1).trim()) after.unshift(run.pop());
		// <td><b>Aerosol</b></td>: the phrase is just "Aerosol".
		for (;;) {
			const open = /^<(\w+)/.exec(run[0] ?? '');
			if (!open) break;
			let depth = 0;
			const closes = run.findIndex((t) => {
				if (/^<\w/.test(t)) depth++;
				else if (/^<\//.test(t)) depth--;
				return depth === 0;
			});
			// <a><b>Rooms</b><span>…: a link around a whole card isn't part of the phrase.
			if (closes !== -1 && closes !== run.length - 1) break;
			if (closes === -1) {
				before.push(run.shift());
				while (run.length && !run[0].trim()) before.push(run.shift());
				continue;
			}
			before.push(run.shift());
			after.unshift(run.pop());
			while (run.length && !run[0].trim()) before.push(run.shift());
			while (run.length && !run.at(-1).trim()) after.unshift(run.pop());
		}
		if (run.some((t) => t[0] !== '<' && /\p{L}/u.test(t))) {
			const tags = [];
			const stack = [];
			const key = tidy(
				run.map((t) => {
					if (/^<\//.test(t)) return `</${stack.pop()}>`;
					if (t[0] === '<') {
						tags.push(t);
						stack.push(tags.length);
						return `<${tags.length}>`;
					}
					return decode(t);
				}).join(''),
			);
			const spanish = visit(key, keep, kind);
			if (spanish !== undefined) {
				const lead = /^\s/.test(run[0]) ? ' ' : '';
				const tail = /\s$/.test(run.at(-1)) ? ' ' : '';
				run = [lead + spanish.split(/(<\/?\d+>)/).map((t) => {
					const m = /^<(\/?)(\d+)>$/.exec(t);
					if (!m) return encode(t);
					const tag = tags[m[2] - 1];
					return m[1] ? `</${/^<(\w+)/.exec(tag)[1]}>` : tag;
				}).join('') + tail];
			}
		}
		out.push(...before, ...run, ...after);
		run = [];
	};
	for (const t of html.split(/(<!--[\s\S]*?-->|<[^>]+>)/)) {
		if (!t) continue;
		const tag = /^<\/?([a-zA-Z][\w-]*)/.exec(t)?.[1].toLowerCase();
		if (skip) {
			if (t === `</${skip}>`) skip = '';
			out.push(t);
		} else if (tag && !INLINE.has(tag)) {
			flush();
			keep = /\stranslate="no"/.test(t);
			kind = /\sdata-names="(\w+)"/.exec(t)?.[1];
			if (['script', 'style', 'svg', 'template'].includes(tag) && t[1] !== '/') skip = tag;
			out.push(attrs(t));
			open = 0;
		} else if (tag && t[1] === '/' && open === 0) {
			// The end of a link that started before this phrase.
			flush();
			out.push(t);
		} else {
			if (tag) open += t[1] === '/' ? -1 : 1;
			run.push(tag ? attrs(t) : t);
		}
	}
	flush();
	return out.join('');
}
