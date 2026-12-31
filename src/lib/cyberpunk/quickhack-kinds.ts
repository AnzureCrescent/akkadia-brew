/** The kinds of Quickhack, with their DV and the Interface Rank that gives them (the Netrunner's table on /cyberpunk/roles/core-roles/). No Rank gives the Blackwall ones. */
export const QUICKHACK_KINDS: Record<'simple' | 'standard' | 'difficult' | 'advanced' | 'blackwall', { label: string; dv: number; rank?: number }> = {
	simple: { label: 'Simple', dv: 6, rank: 1 },
	standard: { label: 'Standard', dv: 8, rank: 2 },
	difficult: { label: 'Difficult', dv: 10, rank: 3 },
	advanced: { label: 'Advanced', dv: 12, rank: 4 },
	blackwall: { label: 'Blackwall', dv: 21 },
};
export type QuickhackKind = keyof typeof QUICKHACK_KINDS;
export const QUICKHACK_KIND_KEYS = Object.keys(QUICKHACK_KINDS) as [QuickhackKind, ...QuickhackKind[]];
