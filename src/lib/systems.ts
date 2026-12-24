import { stripBase } from './url';

export type SystemId = 'dnd' | 'cyberpunk' | 'ffrpg';
export type Section = SystemId | 'hub';

export interface SystemInfo {
	id: SystemId;
	/** Name on the landing page tile and in the header. */
	name: string;
	/** Small line under the name on the tile: what the section holds, or "Coming soon". */
	subtitle: string;
	/**
	 * Page colours for this game: always light, always dark, or "switchable".
	 * Switchable games follow the player's device (dark if their phone or PC is set to dark)
	 * and get a sun/moon button in the header that changes it. The choice is remembered.
	 * A switchable game needs both colour sets in src/styles/theme.css section 1.
	 */
	theme: 'light' | 'dark' | 'switchable';
}

/** The order here is the order of the tiles on the landing page. */
export const SYSTEMS: SystemInfo[] = [
	{ id: 'dnd', name: 'D&D 5e', subtitle: 'House Rules · Character Options · Equipment · Upgrades · Crafting · Buildings', theme: 'switchable' },
	{ id: 'cyberpunk', name: 'Cyberpunk', subtitle: 'Roles · Martial Arts · More coming', theme: 'dark' },
	{ id: 'ffrpg', name: 'Final Fantasy RPG', subtitle: '3rd edition · Playguide · Character Creation · Races', theme: 'dark' },
];

/** Which game a page belongs to, from its URL. The landing page is the "hub". */
export function sectionFromPath(pathname: string): Section {
	// /es/dnd/ is the Spanish side of /dnd/.
	const first = stripBase(pathname).replace(/^es\//, '').split('/')[0];
	return (SYSTEMS.find((s) => s.id === first)?.id ?? 'hub') as Section;
}

export function themeFor(section: Section): SystemInfo['theme'] {
	return SYSTEMS.find((s) => s.id === section)?.theme ?? 'dark';
}
