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
	[883, 1250], [889, 1262], [902, 1278], [914, 1298], [932, 1318], [920, 1354], [861, 1354], [842, 1372], [810, 1424], [794, 1436], [721, 1450], [695, 1425], [670, 1368],
];

/** Dogtown's own wall, inside the big one: a closed ring around the stadium. */
const DOGTOWN_WALL = [
	[874, 1271], [884, 1267], [893, 1272], [899, 1284], [908, 1300], [923, 1320], [913, 1347], [857, 1347], [844, 1360],
	[836, 1347], [841, 1329], [853, 1312], [857, 1297], [864, 1286],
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
	return {
		shapes,
		wall: WALL,
		innerWall: DOGTOWN_WALL,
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
