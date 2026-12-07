import { stripBase } from './url';

export type SystemId = 'dnd' | 'cyberpunk' | 'ffrpg';
export type Section = SystemId | 'hub';

export interface SystemInfo {
	id: SystemId;
	/** Name on the landing page tile and in the header. */
	name: string;
	/** Small line under the name on the tile: what the section holds, or "Coming soon". */
	subtitle: string;
	/** Light or dark page colours for this game. */
	theme: 'light' | 'dark';
}

/** The order here is the order of the tiles on the landing page. */
export const SYSTEMS: SystemInfo[] = [
	{ id: 'dnd', name: 'D&D 5e', subtitle: 'House Rules · Character Options · Equipment · Upgrades', theme: 'light' },
	{ id: 'cyberpunk', name: 'Cyberpunk', subtitle: 'Coming soon', theme: 'dark' },
	{ id: 'ffrpg', name: 'Final Fantasy RPG', subtitle: '3rd edition · Coming soon', theme: 'dark' },
];

/** Which game a page belongs to, from its URL. The landing page is the "hub". */
export function sectionFromPath(pathname: string): Section {
	const first = stripBase(pathname).split('/')[0];
	return (SYSTEMS.find((s) => s.id === first)?.id ?? 'hub') as Section;
}

export function themeFor(section: Section): 'light' | 'dark' {
	return SYSTEMS.find((s) => s.id === section)?.theme ?? 'dark';
}
