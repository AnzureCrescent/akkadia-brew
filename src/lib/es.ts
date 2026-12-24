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
/** The D&D pages that have an /es/ address: every page in src/content/docs/dnd/. Item, spell and weapon pages don't. */
export function spanishAddresses(): Promise<Set<string>> {
	const load = async () =>
		new Set((await getCollection('docs')).map((d) => d.id).filter((id) => id === 'dnd' || id.startsWith('dnd/')));
	return import.meta.env.DEV ? load() : (slugs ??= load());
}

/** Where the language button goes. From a page with no Spanish address (a spell, a weapon), to the list it's in. */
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
	'not finesse': 'Sin Finesse',
	finesse: 'Finesse',
	'finesse or parry': 'Finesse o Parry',
	'reach or polearm': 'Reach o arma de asta',
	bludgeoning: 'Contundente',
	'piercing, not heavy or light': 'Perforante, sin Heavy ni Light',
	'heavy or sundering': 'Heavy o Sundering',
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

let phrases: Record<string, string> | undefined;
/** Every phrase in src/content/es/dnd/tables/. */
export function tableWords(): Record<string, string> {
	const dir = join(process.cwd(), 'src/content/es/dnd/tables');
	const load = () => Object.assign({}, ...readdirSync(dir).map((f) => parse(readFileSync(join(dir, f), 'utf8')) ?? {}));
	return import.meta.env.DEV ? load() : (phrases ??= load());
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
