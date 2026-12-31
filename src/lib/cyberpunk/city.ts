/**
 * What the Night City map shows, from src/content/cyberpunk/night-city/*.yaml. src/pages/cyberpunk/night-city/city.json.ts
 * publishes it; the maps on this site and on Akkadia Secret Brew both read that file.
 */
import { getCollection } from 'astro:content';
import { withBase } from '../url';
import shapes from './city-map.json';

export const slug = (name: string) =>
	name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * The wall, from shore to shore, as [x, y] points: through Wellsprings and The Glen along the cross street, up and around
 * Vista del Rey, down the canal, and around Pacifica. Both maps draw it from here.
 */
const WALL = [
	[734, 1171], [793, 1173], [813, 1174], [825, 1181], [857, 1181], [860, 1191], [882, 1188], [882, 1143], [893, 1142], [893, 1124], [905, 1108], [953, 1141],
	[936, 1160], [921, 1180], [909, 1197], [898, 1213], [889, 1226], [881, 1235],
	[883, 1250], [889, 1262], [904, 1275], [915, 1286], [929, 1298], [940, 1312], [922, 1361], [858, 1361], [842, 1374], [810, 1424], [794, 1436], [721, 1450], [695, 1425], [670, 1368],
];

/** Dogtown's own wall, inside the big one: a closed ring with the stadium at its north end, down to the highway in the southwest. */
const DOGTOWN_WALL = [
	[876, 1273], [890, 1274], [900, 1279], [910, 1287], [919.5, 1296], [926, 1306], [931, 1322], [918, 1354], [858, 1354], [838, 1368], [806, 1419], [791, 1430], [772, 1434],
	[764, 1427], [748, 1409], [752, 1394], [780, 1383], [800, 1366], [832, 1355], [838, 1351], [843, 1333], [853, 1314], [856, 1300], [862, 1286],
];

/** The stadium in Dogtown, the one building on the map: its outline, and the stands as [x, y, width, height] ovals. */
const STADIUM = {
	outline: [
		[900.4, 1286], [903, 1287.1], [902.1, 1288.8], [904.9, 1290.2], [903.9, 1292.8], [906.6, 1293.8], [905.2, 1297], [908, 1298.3], [906.4, 1302.1], [909.2, 1303.4],
		[901.9, 1319.8], [895.4, 1316.9], [890.7, 1319.1], [885.9, 1319.8], [881.7, 1319.2], [878.4, 1317.8], [874.4, 1315.2], [871.3, 1311.8], [869.2, 1306.8], [868.5, 1301.3],
		[869.2, 1295], [871.3, 1289.3], [874.4, 1284.8], [878.4, 1281.8], [882.9, 1279.8], [887.8, 1279], [891.6, 1279.6], [894.9, 1281.1], [898, 1283.4],
	],
	stands: [[886.4, 1299.4, 14, 15.4], [886.2, 1299.8, 10.4, 11.8]],
};

/**
 * The groups of the map's Places menu, in its order, with the colour of their pins. Each place says its own with group:,
 * and can have a smaller one with sub:, which needs nothing here. A group with no places yet shows greyed out.
 */
const PLACE_GROUPS = [
	{ name: 'Night Markets', color: '#ff6fb5' },
	{ name: 'Shops and workshops', color: '#3fe0d0' },
	{ name: 'Clinics and pharmacies', color: '#86e57f' },
	{ name: 'Entertainment', color: '#ff9f43' },
	{ name: 'Sports', color: '#ffe14d' },
	{ name: 'Corporations', color: '#9db4ff' },
	{ name: 'Homes', color: '#e6d3b3' },
	{ name: 'Safehouses', color: '#c9a0ff' },
];

/**
 * The tags of the People page, in the order of its buttons. The written ones go in people.yaml with tags:. The others come
 * from what's already on the site, so nobody has to remember them: who has a profile on Rent-A-Crew!, who is in a Night
 * Market or a shop inside one, and who is in a gang.
 */
export const PEOPLE_TAGS = [
	{ name: 'For hire' },
	{ name: 'Night Markets' },
	{ name: 'Gangs' },
	{ name: 'Plays ELO', written: true },
];

export async function getCity() {
	const list = async (c: 'cityDistricts' | 'cityGangs' | 'cityPlaces' | 'cityPeople') => (await getCollection(c)).sort((a, b) => +a.id - +b.id).map((e) => e.data as any);
	const [districts, gangs, places, people] = await Promise.all([list('cityDistricts'), list('cityGangs'), list('cityPlaces'), list('cityPeople')]);
	// A neighborhood's page with no text of its own only lists what the map's panel already does, so it gets no link there.
	const docs = new Set((await getCollection('docs')).filter((d) => d.body?.trim()).map((d) => d.id));
	const page = (kind: string, name: string) => {
		const id = `cyberpunk/night-city/${kind}/${slug(name)}`;
		return docs.has(id) ? withBase(`${id}/`) : undefined;
	};
	const areas = districts.flatMap((d) => [d, ...d.neighborhoods]);
	// A gang can be in several neighborhoods: areas has them all, and in the main one.
	for (const g of gangs) if (g.in) [g.in] = g.areas = [g.in].flat();
	const everything = [...areas, ...gangs, ...places, ...people];
	const seen = new Set<string>();
	for (const e of everything) {
		if (seen.has(slug(e.name))) throw new Error(`Night City map: "${e.name}" is there twice. Each name can only be used once.`);
		seen.add(slug(e.name));
	}
	const known = (list: any[], name: string | undefined, who: string, what: string) => {
		if (name && !list.some((x) => x.name === name)) throw new Error(`Night City map: ${who} points to ${what} "${name}", which isn't on the map. Check the spelling.`);
	};
	for (const p of [...places, ...people]) {
		known(areas, p.in, p.name, 'the neighborhood or district');
		known(gangs, p.gang, p.name, 'the gang');
		known(places, p.place, p.name, 'the place');
	}
	for (const g of gangs) for (const a of g.areas ?? []) known(areas, a, g.name, 'the neighborhood or district');
	// Only a neighborhood has a page (or a district with none), so anything down as being in the whole district would be lost.
	for (const e of [...places, ...gangs, ...people]) {
		const whole = districts.find((d) => (e.areas ?? [e.in]).includes(d.name) && d.neighborhoods.length);
		if (whole) throw new Error(`Night City map: ${e.name} has in: ${whole.name}, which is a whole district. Use one of its neighborhoods: ${whole.neighborhoods.map((n: any) => n.name).join(', ')}.`);
	}
	for (const p of places)
		if (!p.place && !PLACE_GROUPS.some((g) => g.name === p.group)) throw new Error(`Night City map: ${p.name} has group: "${p.group}", which isn't one of ${PLACE_GROUPS.map((g) => g.name).join(', ')} (PLACE_GROUPS in src/lib/cyberpunk/city.ts).`);
	const hire = new Set((await getCollection('cpHirelingPeople')).map((h) => h.data.name));
	const inMarket = (name?: string): boolean => {
		const p = name && places.find((x) => x.name === name);
		return !!p && (p.group === 'Night Markets' || inMarket(p.place));
	};
	const tagsOf = (p: any) => {
		for (const t of p.tags)
			if (!PEOPLE_TAGS.some((x) => x.written && x.name === t)) throw new Error(`Night City map: ${p.name} has the tag "${t}". The written ones are ${PEOPLE_TAGS.filter((x) => x.written).map((x) => x.name).join(', ')} (PEOPLE_TAGS in src/lib/cyberpunk/city.ts).`);
		const has = new Set([...p.tags, hire.has(p.name) && 'For hire', inMarket(p.place) && 'Night Markets', p.gang && 'Gangs']);
		return PEOPLE_TAGS.map((t) => t.name).filter((t) => has.has(t));
	};
	return {
		shapes,
		placeGroups: PLACE_GROUPS,
		wall: WALL,
		innerWall: DOGTOWN_WALL,
		stadium: STADIUM,
		districts: districts.map((d) => ({
			...d,
			page: page('districts', d.name),
			neighborhoods: d.neighborhoods.map((n: any) => ({ ...n, page: page('districts', n.name) })),
		})),
		gangs: gangs.map((g) => ({ ...g, page: page('gangs', g.name) })),
		places: places.map((p) => ({ ...p, page: page('places', p.name) })),
		people: people.map((p) => ({ ...p, tags: tagsOf(p), page: page('people', p.name) })),
	};
}

/** The neighborhood or district somebody or something is in: its own in:, or that of the place or gang it belongs to. */
export function areaOf(city: Awaited<ReturnType<typeof getCity>>, e: any): string | undefined {
	if (!e) return undefined;
	return e.in ?? areaOf(city, city.places.find((p) => p.name === e.place) ?? city.gangs.find((g) => g.name === e.gang));
}
