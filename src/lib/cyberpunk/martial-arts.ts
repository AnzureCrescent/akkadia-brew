import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';
import { withBase } from '../url';

/** The homebrew martial arts styles, from src/content/cyberpunk/martial-arts.yaml. */

/** Where the groups and shared moves live, and the table of styles. */
export const MARTIAL_ARTS_PAGE = 'cyberpunk/martial-arts/';
export const STYLES_PAGE = 'cyberpunk/martial-arts/styles/';

/** The seven groups of styles. Each one's shared move is written on the Martial Arts page. */
export const ARTS: Record<string, { name: string; move: string }> = {
	hand: { name: 'Hand Arts', move: 'Breaking' },
	kick: { name: 'Kick Arts', move: 'Power Leaps' },
	combat: { name: 'Combat Arts', move: 'Critical Force' },
	control: { name: 'Control Arts', move: 'Martial Arts Grapple' },
	weapon: { name: 'Weapon Arts', move: 'One With The Weapon' },
	borg: { name: 'Borg Arts', move: 'Inner Chrome' },
	gun: { name: 'Gun Arts', move: 'Hands Off That Iron' },
};

/** The filter's options: what a style's fights_with: can name, in the order they show. */
export const FIGHTS_WITH: { key: string; label: string }[] = [
	{ key: 'strikes', label: 'Strikes' },
	{ key: 'grappling', label: 'Grappling' },
	{ key: 'melee', label: 'Melee weapons' },
	{ key: 'guns', label: 'Guns' },
	{ key: 'shields', label: 'Shields and armor' },
	{ key: 'movement', label: 'Movement and stealth' },
	{ key: 'cyberware', label: 'Cyberware' },
	{ key: 'vehicles', label: 'Vehicles' },
	{ key: 'netrunning', label: 'Netrunning' },
];

export interface Move {
	name: string;
	line?: string;
	requirementHtml?: string;
	html: string;
}
export interface Style {
	name: string;
	anchor: string;
	art?: { name: string; move: string; href: string };
	fightsWith: string[];
	summary: string;
	/** What the style is; empty if the catalog says nothing. */
	html: string;
	moves: Move[];
	/** Everything in it as plain lower-case text, for the search. */
	search: string;
}

const inline = (s: string) =>
	s
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
		.replace(/\*([^*]+)\*/g, '<em>$1</em>')
		.replace(/'/g, '’');

/** Lower case, with no tags or accents, so "bojutsu" finds Bōjutsu. */
const plain = (s: string) =>
	s
		.replace(/<[^>]+>/g, ' ')
		.replace(/&[a-z#0-9]+;/gi, ' ')
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/[’‘]/g, "'")
		.replace(/\s+/g, ' ')
		.toLowerCase();

export async function getStyles(): Promise<Style[]> {
	const where = 'src/content/cyberpunk/martial-arts.yaml';
	const entries = (await getCollection('cpMartialArts')).sort((a, b) => Number(a.id) - Number(b.id));
	const problems = findDuplicates(
		entries.map((e) => ({ name: e.data.name, where: `${where} (${e.data.name})` })),
		'martial arts style',
		'Each style gets its own place on the page, found by its name.',
	);
	const known = new Set(FIGHTS_WITH.map((f) => f.key));
	for (const e of entries)
		for (const f of e.data.fights_with)
			if (!known.has(f)) problems.push(`${e.data.name}: fights_with: names "${f}", which isn't in FIGHTS_WITH in src/lib/cyberpunk/martial-arts.ts.`);
	failOnProblems(where, problems);

	return entries.map((e) => {
		const d = e.data;
		const art = d.art && ARTS[d.art];
		const html = d.text ? (e.rendered?.html ?? '') : '';
		const moves = d.moves.map((m) => ({
			name: m.name,
			line: m.line,
			requirementHtml: m.requirement && inline(m.requirement),
			html: m.html?.text ?? '',
		}));
		return {
			name: d.name,
			anchor: slugify(d.name),
			art: art ? { ...art, href: withBase(`${MARTIAL_ARTS_PAGE}#${slugify(art.name)}`) } : undefined,
			fightsWith: d.fights_with,
			summary: d.summary,
			html,
			moves,
			search: plain([d.name, d.summary, html, art?.name ?? '', ...moves.flatMap((m) => [m.name, m.line ?? '', m.requirementHtml ?? '', m.html])].join(' ')),
		};
	});
}
