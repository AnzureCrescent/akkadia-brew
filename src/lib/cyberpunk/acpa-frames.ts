/** The ACPA frames and shells. Apart from acpa.ts so content.config.ts can use the names. */

export const FRAME_IDS = ['superlight', 'light', 'aerial', 'medium', 'heavy', 'superheavy'] as const;
export type FrameId = (typeof FRAME_IDS)[number];

/** A bare frame. Its shell adds the SP, and changes its SDP, Encumbrance and MOVE. */
export interface Frame {
	id: FrameId;
	name: string;
	/** A penalty: 2 is -2. */
	encumbrance: number;
	/** Added to the Pilot's own MOVE. */
	move: number;
	/** MOVE in the air, for a frame that flies by itself. */
	fly?: number;
	body: number;
	sdp: number;
	/** The shell it usually wears, the heaviest one it can take (a place in SHELLS). */
	shell: number;
	/** Option Slots in a single arm. */
	arm: number;
	weight: string;
	cost: number;
	plugs: number;
	/** Brawling dice (d6). */
	brawling: number;
}

/** Smallest to biggest, except the Aerial, a Superlight that flies. The numbers by frame in acpa-upgrades.yaml follow this order. */
export const FRAMES: Frame[] = [
	{ id: 'superlight', name: 'Superlight', encumbrance: 0, move: 2, body: 10, sdp: 25, shell: 0, arm: 2, weight: '250–400 kg', cost: 9000, plugs: 1, brawling: 3 },
	{ id: 'light', name: 'Light', encumbrance: 1, move: 0, body: 12, sdp: 30, shell: 1, arm: 3, weight: '400–600 kg', cost: 13000, plugs: 1, brawling: 4 },
	{ id: 'aerial', name: 'Aerial', encumbrance: 1, move: 0, fly: 40, body: 10, sdp: 25, shell: 0, arm: 2, weight: '250–400 kg', cost: 19000, plugs: 1, brawling: 3 },
	{ id: 'medium', name: 'Medium', encumbrance: 1, move: 3, body: 16, sdp: 35, shell: 2, arm: 4, weight: '600–1,000 kg', cost: 20000, plugs: 2, brawling: 5 },
	{ id: 'heavy', name: 'Heavy', encumbrance: 1, move: 6, body: 20, sdp: 40, shell: 3, arm: 5, weight: 'Over 1,000 kg', cost: 30000, plugs: 3, brawling: 6 },
	{ id: 'superheavy', name: 'Superheavy', encumbrance: 2, move: 3, body: 20, sdp: 50, shell: 4, arm: 7, weight: 'Over 1,000 kg', cost: 45000, plugs: 3, brawling: 6 },
];

export interface Shell {
	name: (typeof SHELL_NAMES)[number];
	sp: number;
	sdp: number;
	encumbrance: number;
	move: number;
	cost: number;
	rarity: string;
}

export const SHELL_NAMES = ['Salvaged Shell', 'Light Metalgear', 'Hybrid Metalgear', 'Metalgear', 'Heavy Metalgear'] as const;

/** Lightest to heaviest. A frame can wear its usual shell or any lighter one. */
export const SHELLS: Shell[] = [
	{ name: 'Salvaged Shell', sp: 11, sdp: 5, encumbrance: 0, move: 0, cost: 1000, rarity: 'V. Expensive' },
	{ name: 'Light Metalgear', sp: 13, sdp: 10, encumbrance: 1, move: 0, cost: 2000, rarity: 'Luxury' },
	{ name: 'Hybrid Metalgear', sp: 16, sdp: 15, encumbrance: 2, move: -1, cost: 5000, rarity: 'Luxury' },
	{ name: 'Metalgear', sp: 19, sdp: 20, encumbrance: 3, move: -2, cost: 10000, rarity: 'Super Luxury' },
	{ name: 'Heavy Metalgear', sp: 22, sdp: 25, encumbrance: 4, move: -3, cost: 15000, rarity: 'Super Luxury' },
];

/** A frame with a shell on (its usual one if you don't say). */
export function withShell(f: Frame, shell = f.shell) {
	const s = SHELLS[shell];
	return { shell: s, sp: s.sp, sdp: f.sdp + s.sdp, encumbrance: f.encumbrance + s.encumbrance, move: f.move + s.move, cost: f.cost + s.cost };
}
