/**
 * The Spanish side of the D&D section, at /es/dnd/.
 *
 * English is the original: a rule's numbers, order and requirements are read from the English files,
 * and only its words have a Spanish copy.
 *   Pages:           src/content/docs/es/dnd/<page>.mdx, same file name as the English page
 *   Combat options:  src/content/es/dnd/combat-options/<option>.md (name, summary and text)
 *   Conditions:      src/content/es/dnd/conditions/<condition>.md (name and text)
 *   Tables, lists:  src/content/es/dnd/tables/*.yaml, English phrase: Spanish phrase (see es-tables.mjs)
 *   Sidebar labels:  SIDEBAR_ES in astro.config.mjs
 * A page with no Spanish copy shows in English at its /es/ address, with a line saying so.
 *
 * When an English file changes, its Spanish page says the English one is newer until the
 * translation is checked and `node scripts/es-sources.mjs` is run (see that file).
 */
import { getCollection, getEntry } from 'astro:content';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { getArmor } from './dnd/armor';
import { getBuildings } from './dnd/buildings';
import { getDnd } from './dnd/data';
import { getEchoes } from './dnd/echoes';
import { getGrafts } from './dnd/grafts';
import { getMagicItems } from './dnd/magic-items';
import { getSpells } from './dnd/spells';
import { lookUp, mapPhrases, NAMES, nameOf } from './es-tables.mjs';
import { normalizePath, stripBase, withBase } from './url';

/** Whether a page is on the Spanish side. */
export const isEs = (pathname: string) => /^es(\/|$)/.test(stripBase(pathname));

/** A page's address without the /es/: both languages' addresses compare as equal. */
export function toEnglish(href: string): string {
	const path = normalizePath(href);
	const es = normalizePath(withBase('es/'));
	return path.startsWith(es) ? normalizePath(withBase(path.slice(es.length))) : path;
}

let slugs: Promise<Set<string>> | undefined;
/** The D&D pages that have an /es/ address: every page in src/content/docs/dnd/, and every page made from data (spells, weapons, armor, magic items, echoes, grafts, rooms, structures). */
export function spanishAddresses(): Promise<Set<string>> {
	const load = async () => {
		const docs = (await getCollection('docs')).map((d) => d.id).filter((id) => id === 'dnd' || id.startsWith('dnd/'));
		const { rooms, mods, structures } = await getBuildings();
		const cards = [
			...(await getSpells()).spells,
			...(await getDnd()).weapons,
			...(await getArmor()).pieces,
			...(await getMagicItems()).pages,
			...(await getEchoes()).echoes,
			...(await getGrafts()).families,
			...rooms,
			...mods,
			...structures,
		];
		return new Set([...docs, ...cards.map((c) => stripBase(c.href).replace(/\/$/, ''))]);
	};
	return import.meta.env.DEV ? load() : (slugs ??= load());
}

/** Where the language button goes. From a page with no Spanish address, to the list it's in. */
export async function otherLanguage(pathname: string): Promise<string> {
	if (isEs(pathname)) return toEnglish(pathname);
	const known = await spanishAddresses();
	const parts = stripBase(pathname).split('/').filter(Boolean);
	while (parts.length > 1 && !known.has(parts.join('/'))) parts.pop();
	return withBase(`es/${parts.join('/')}/`);
}

export const optionEs = (id: string) => getEntry('dndCombatOptionsEs', id);
export const conditionEs = (id: string) => getEntry('dndConditionsEs', id);

/** Words shown by components. A word that isn't here stays in English. */
const WORDS: Record<string, string> = {
	// What a combat option costs and requires.
	attack: 'Ataque',
	action: 'Acción',
	'bonus action': 'Acción adicional',
	movement: 'Movimiento',
	reaction: 'Reacción',
	'opportunity attack': 'Ataque de oportunidad',
	'attack, bonus action': 'Ataque, acción adicional',
	'movement and action': 'Movimiento y acción',
	'reaction or opportunity attack': 'Reacción o ataque de oportunidad',
	'attack or opportunity attack': 'Ataque o ataque de oportunidad',
	'not finesse': 'Sin Sutil',
	finesse: 'Finesse',
	'finesse or parry': 'Sutil o Parada',
	'reach or polearm': 'Alcance o arma de asta',
	bludgeoning: 'Contundente',
	'piercing, not heavy or light': 'Perforante, sin Pesada ni Ligera',
	'heavy or sundering': 'Pesada o Quebradora',
	'ranged weapon': 'Arma a distancia',
	'free hand': 'Mano libre',
	'restrained target': 'Objetivo apresado',
	superiority: 'Superioridad',
	// The combat option groups.
	'melee strikes': 'Ataques Cuerpo a Cuerpo',
	'ranged actions': 'Acciones a Distancia',
	'special actions': 'Acciones Especiales',
	'movement actions': 'Acciones de Movimiento',
	'stealth actions': 'Acciones de Sigilo',
	'melee reactions': 'Reacciones Cuerpo a Cuerpo',
};
/** say(true, 'Free hand') -> 'Mano libre' */
export const say = (es: boolean, english: string) => (es ? (WORDS[english.toLowerCase()] ?? english) : english);

const STRUCTURES: Record<string, string> = { Light: 'Ligera', Medium: 'Media', Heavy: 'Pesada' };
/** An armor structure. Not in the dictionary, because Light and Heavy are weapon properties too. */
export const structure = (es: boolean, english: string) => (es ? (STRUCTURES[english] ?? english) : english);

let phrases: Record<string, string> | undefined;
/** Every phrase in src/content/es/dnd/tables/, and the names in names.yaml. */
export function tableWords(): Record<string, string> {
	const dir = join(process.cwd(), 'src/content/es/dnd/tables');
	const load = () =>
		Object.assign({}, ...readdirSync(dir).map((f) => parse(readFileSync(join(dir, f), 'utf8')) ?? {}), {
			[NAMES]: parse(readFileSync(join(dir, '../names.yaml'), 'utf8')),
		});
	return import.meta.env.DEV ? load() : (phrases ??= load());
}

let graftWords: Record<string, string> | undefined;
/** A graft's text in Spanish, from src/content/es/dnd/graft-texts.yaml: paragraph by paragraph, item by item. */
export function graftTextEs(text: string): string {
	const file = join(process.cwd(), 'src/content/es/dnd/graft-texts.yaml');
	if (!graftWords || import.meta.env.DEV) graftWords = parse(readFileSync(file, 'utf8')) as Record<string, string>;
	const words = graftWords;
	const out: string[] = [];
	for (const chunk of text.trim().split(/\n\s*\n/)) {
		const lines: string[] = [];
		let para: string[] = [];
		const flush = () => {
			const whole = para.join(' ');
			if (whole) lines.push(words[whole] ?? whole);
			para = [];
		};
		for (const line of chunk.split('\n').map((l) => l.trim()).filter(Boolean)) {
			const item = /^(- |\d+\. )(.*)$/.exec(line);
			if (item) {
				flush();
				lines.push(item[1] + (words[item[2]] ?? item[2]));
			} else para.push(line);
		}
		flush();
		out.push(lines.join('\n'));
	}
	return out.join('\n\n');
}

/**
 * For text a planner's script writes from the data: a function that puts a phrase or a name into Spanish
 * on the Spanish side. `kind` is for a name two things share: tr('Light', 'spell') is Luz.
 */
export function translator(pathname: string): (phrase: string, kind?: string) => string {
	if (!isEs(pathname)) return (phrase) => phrase;
	const words = tableWords();
	return (phrase, kind) => {
		const key = phrase.replace(/[‘’]/g, "'");
		return (kind && nameOf(words, key, kind)) || (lookUp(words, key) ?? phrase);
	};
}

/** A page's description, for link previews: its summary's HTML in Spanish, put together from its pieces like the page's own text. */
export function describe(pathname: string, html: string): string {
	const words = isEs(pathname) ? tableWords() : undefined;
	const done = words ? mapPhrases(`<p>${html}</p>`, (phrase: string, isName?: boolean, kind?: string) => (isName || kind ? nameOf(words, phrase, kind) : lookUp(words, phrase))) : html;
	return done.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}

/**
 * Lists written A to Z in English, A to Z in Spanish on the Spanish side. A list in parts (by level, then
 * A to Z) keeps its parts: each stretch that was in order in English is put in order by itself.
 *   const abc = alphabetical(Astro.url.pathname);   abc(spells, (s) => s.name, 'spell')
 */
export function alphabetical(pathname: string) {
	const tr = translator(pathname);
	return <T>(list: readonly T[], name: (item: T) => string, kind?: string): T[] => {
		if (!isEs(pathname)) return [...list];
		const parts: T[][] = [];
		list.forEach((item, i) => {
			if (i && name(list[i - 1]).localeCompare(name(item), 'en', { sensitivity: 'base' }) <= 0) parts.at(-1)!.push(item);
			else parts.push([item]);
		});
		return parts.flatMap((part) => part.sort((a, b) => tr(name(a), kind).localeCompare(tr(name(b), kind), 'es', { sensitivity: 'base' })));
	};
}

/* ---- Is a translation still up to date? ---- */

/** Files a Spanish page is made from besides its own English page. */
const PARTS: Record<string, string[]> = {
	'dnd/combat-options': ['content/dnd/combat-options', 'content/dnd/conditions/the-upper-hand.md'],
	'dnd/conditions': ['content/dnd/conditions'],
	'dnd/breath-weapons': ['components/dnd/BreathWeaponTable.astro'],
};
const root = join(process.cwd(), 'src');
const hash = (file: string) =>
	createHash('sha1').update(readFileSync(join(root, file), 'utf8').replace(/\r/g, '')).digest('hex').slice(0, 12);

/** Whether the English behind a Spanish page changed since it was translated. `id` is the English page: 'dnd/conditions'. */
export function isStale(id: string): boolean {
	const saved: Record<string, string> = JSON.parse(readFileSync(join(root, 'content/es-sources.json'), 'utf8'));
	const page = [`${id}.mdx`, `${id}.md`, `${id}/index.mdx`].map((f) => `content/docs/${f}`).filter((f) => existsSync(join(root, f)));
	const files = [...page, ...(PARTS[id] ?? [])].flatMap((f) =>
		statSync(join(root, f)).isDirectory() ? readdirSync(join(root, f)).map((n) => `${f}/${n}`) : [f],
	);
	return files.some((f) => saved[f] !== hash(f));
}
