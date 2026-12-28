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

/** Dogtown's own wall, inside the big one: a closed ring around the stadium. */
const DOGTOWN_WALL = [
	[876, 1273], [890, 1274], [900, 1279], [910, 1287], [919.5, 1296], [926, 1306], [931, 1322], [918, 1354], [858, 1354], [847, 1362],
	[838, 1351], [843, 1333], [853, 1314], [856, 1300], [862, 1286],
];

/** The stadium in Dogtown, the one building on the map: its outline, and the stands as [x, y, width, height] ovals. */
const STADIUM = {
	outline: [
		[912.6, 1294], [917, 1295.8], [915.5, 1298.6], [920.1, 1301], [918.5, 1305.3], [923, 1307], [920.6, 1312.4], [925.4, 1314.5], [922.6, 1320.8], [927.3, 1323],
		[915.1, 1350.3], [904.4, 1345.5], [896.5, 1349.2], [888.5, 1350.3], [881.5, 1349.3], [876, 1347], [869.3, 1342.7], [864.1, 1337], [860.6, 1328.6], [859.5, 1319.5],
		[860.6, 1309], [864.1, 1299.5], [869.4, 1292], [876, 1287], [883.5, 1283.6], [891.6, 1282.4], [898, 1283.3], [903.5, 1285.8], [908.6, 1289.6],
	],
	stands: [[889.4, 1316.3, 23.3, 25.6], [889, 1317, 17.3, 19.7]],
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
	{ name: 'Corporations', color: '#9db4ff' },
	{ name: 'Homes', color: '#e6d3b3' },
];

export async function getCity() {
	const list = async (c: 'cityDistricts' | 'cityGangs' | 'cityPlaces' | 'cityPeople') => (await getCollection(c)).sort((a, b) => +a.id - +b.id).map((e) => e.data as any);
	const [districts, gangs, places, people] = await Promise.all([list('cityDistricts'), list('cityGangs'), list('cityPlaces'), list('cityPeople')]);
	const docs = new Set((await getCollection('docs')).map((d) => d.id));
	const page = (kind: string, name: string) => {
		const id = `cyberpunk/night-city/${kind}/${slug(name)}`;
		return docs.has(id) ? withBase(`${id}/`) : undefined;
	};
	const areas = districts.flatMap((d) => [d, ...d.neighborhoods]);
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
	for (const p of places)
		if (!p.place && !PLACE_GROUPS.some((g) => g.name === p.group)) throw new Error(`Night City map: ${p.name} has group: "${p.group}", which isn't one of ${PLACE_GROUPS.map((g) => g.name).join(', ')} (PLACE_GROUPS in src/lib/cyberpunk/city.ts).`);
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
		people: people.map((p) => ({ ...p, page: page('people', p.name) })),
	};
}
