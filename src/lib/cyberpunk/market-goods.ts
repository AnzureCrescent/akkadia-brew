/**
 * What each Night Market sells (src/content/cyberpunk/night-city/markets.yaml), with the price and the link of each thing
 * taken from the list it belongs to. It shows at the end of the market's page (src/components/overrides/MarkdownContent.astro).
 */
import { getCollection } from 'astro:content';
import { failOnProblems } from '../checks';
import { slugify } from '../slug';
import { withBase } from '../url';
import { CYBERWARE_PAGES } from './cyberware';
import { eb } from './hq';
import type { WeaponType } from './weapons';

export const GOODS_KINDS = ['Weapons', 'Ammunition', 'Armor and fashion', 'Cyberware', 'Gear', 'Drones', 'Vehicles', 'Drugs'] as const;
type Kind = (typeof GOODS_KINDS)[number];
type Goods = { name: string; kind: Kind; price: string; href: string };

/** The page of each weapon group. Melee is everything ending in "melee". */
const WEAPON_PAGE: Partial<Record<WeaponType, string>> = {
	shotguns: 'shoulder-arms', 'assault-rifles': 'shoulder-arms', 'sniper-rifles': 'shoulder-arms',
	bows: 'archery', crossbows: 'archery',
	'grenade-launchers': 'heavy-weapons', 'rocket-launchers': 'heavy-weapons',
	'heavy-machine-guns': 'machine-guns', 'light-machine-guns': 'machine-guns', railguns: 'machine-guns',
};
const vehiclePage = (group: string) => (['aerodynes', 'helicopters-and-gyrocopters', 'aerozeps-and-jetpacks'].includes(group) ? 'air' : group === 'boats-and-jetskis' ? 'sea' : 'land');

async function everything() {
	const all = new Map<string, Goods>();
	/** The same name on two pages (an arm's and a leg's) keeps the first. */
	const add = (name: string, kind: Kind, cost: number | string | readonly number[], page: string, anchor = slugify(name)) => {
		const price = [cost].flat().map((c) => (typeof c === 'number' ? eb(c) : c)).join(' or ');
		if (!all.has(name)) all.set(name, { name, kind, price, href: withBase(`cyberpunk/${page}/#${anchor}`) });
	};
	for (const { data: w } of await getCollection('cpWeapons')) add(w.name, 'Weapons', w.cost, `weapons/${w.type.endsWith('melee') ? 'melee' : (WEAPON_PAGE[w.type] ?? 'handguns')}`);
	for (const { data: a } of await getCollection('cpAmmunition')) add(a.name, 'Ammunition', a.cost, 'weapons/ammunition');
	for (const { data: a } of await getCollection('cpArmor')) add(a.name, 'Armor and fashion', a.cost, 'armor', slugify(a.name.replace(/[®™]/g, '')));
	for (const { data: g } of await getCollection('cpGear')) add(g.name, 'Gear', g.cost, 'gear', slugify(g.name.replace(/\s*\([^)]*\)/g, '')));
	for (const { data: b } of await getCollection('cpWorkbenches')) add(b.name, 'Gear', b.cost, 'lifestyle/workbenches');
	for (const { data: c } of await getCollection('cpCyberware')) add(c.name, 'Cyberware', c.cost, `cyberware/${CYBERWARE_PAGES.find((p) => p.groups.includes(c.type))!.slug}`, slugify(c.name).replace(/^sponsored-/, 'cheap-'));
	// An enhancement shows inside the pieces it fits, so it has no row to link to.
	for (const { data: c } of await getCollection('cpCyberwareEnhancements')) all.set(c.name, { name: c.name, kind: 'Cyberware', price: eb(c.cost), href: withBase('cyberpunk/cyberware/') });
	for (const { data: d } of await getCollection('cpDrones')) add(d.name, 'Drones', d.cost, 'drones/catalogue');
	for (const { data: v } of await getCollection('cpVehicles')) add(v.name, 'Vehicles', v.cost, `vehicles/${vehiclePage(v.group)}`);
	for (const { data: d } of await getCollection('cpDrugs')) add(d.name, 'Drugs', d.cost, 'drugs');
	return all;
}

/** What the market with this page sells, by kind, or undefined if the page isn't a market's. */
export async function getMarketGoods(slug: string) {
	const markets = (await getCollection('cityMarkets')).map((m) => m.data);
	const market = markets.find((m) => slugify(m.market) === slug);
	if (!market) return;
	const all = await everything();
	const places = (await getCollection('cityPlaces')).map((p) => p.data.name);
	failOnProblems('src/content/cyberpunk/night-city/markets.yaml', [
		...(places.includes(market.market) ? [] : [`"${market.market}" isn't in places.yaml.`]),
		...market.sells.filter((n) => !all.has(n)).map((n) => `${market.market} sells "${n}", which isn't on the site. Check the spelling.`),
	]);
	const goods = market.sells.map((n) => all.get(n)!);
	return GOODS_KINDS.map((kind) => ({ kind, goods: goods.filter((g) => g.kind === kind).sort((a, b) => a.name.localeCompare(b.name, 'en')) })).filter((k) => k.goods.length);
}
