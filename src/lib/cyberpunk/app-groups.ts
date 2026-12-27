/** The shelves of the app store and the fonts its tiles can use. Nothing here imports Astro, so content.config.ts can use it. */
export const APP_GROUPS = [
	{ key: 'talk', name: 'Talk and pay' },
	{ key: 'find', name: 'Find things out' },
	{ key: 'skills', name: 'Get better at something' },
	{ key: 'work', name: 'Work and money' },
	{ key: 'mind', name: 'Body and mind' },
	{ key: 'home', name: 'Around the house' },
	{ key: 'games', name: 'Luck and games' },
] as const;

/**
 * A tile's fonts: the family, how wide a letter is next to its height (an average, to work out how big a name fits), and
 * its weight. A new one needs its @import in src/styles/app-store.css.
 */
export const APP_FONTS = {
	alfa: { family: 'Alfa Slab One', wide: 0.68, weight: 400 },
	anybody: { family: 'Anybody Variable', wide: 0.7, weight: 900 },
	archivo: { family: 'Archivo Black', wide: 0.68, weight: 400 },
	baloo: { family: 'Baloo 2', wide: 0.56, weight: 800 },
	bowlby: { family: 'Bowlby One', wide: 0.8, weight: 400 },
	bungee: { family: 'Bungee', wide: 0.76, weight: 400 },
	chango: { family: 'Chango', wide: 0.84, weight: 400 },
	cinzel: { family: 'Cinzel Variable', wide: 0.72, weight: 800 },
	condensed: { family: 'Barlow Condensed', wide: 0.5, weight: 700 },
	courier: { family: 'Courier Prime', wide: 0.61, weight: 700 },
	exo: { family: 'Exo Variable', wide: 0.61, weight: 700 },
	fell: { family: 'IM Fell English', wide: 0.54, weight: 400 },
	gloock: { family: 'Gloock', wide: 0.57, weight: 400 },
	italiana: { family: 'Italiana', wide: 0.55, weight: 400 },
	jost: { family: 'Jost Variable', wide: 0.6, weight: 600 },
	marcellus: { family: 'Marcellus', wide: 0.6, weight: 400 },
	mono: { family: 'JetBrains Mono', wide: 0.61, weight: 500 },
	nunito: { family: 'Nunito Variable', wide: 0.62, weight: 900 },
	playfair: { family: 'Playfair Display', wide: 0.6, weight: 700 },
	quicksand: { family: 'Quicksand', wide: 0.6, weight: 700 },
	teko: { family: 'Teko', wide: 0.42, weight: 600 },
	vt323: { family: 'VT323', wide: 0.41, weight: 400 },
	yellowtail: { family: 'Yellowtail', wide: 0.5, weight: 400 },
} as const;
export type AppFont = keyof typeof APP_FONTS;
