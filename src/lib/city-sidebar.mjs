// @ts-check
/**
 * Night City in the side menu: a group per district with only its neighborhoods, from
 * src/content/cyberpunk/night-city/districts.yaml. What's in each one is on its page, not in the menu. A district with
 * no neighborhoods is its own page.
 */
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';

/** @param {{ name: string }} area */
const page = ({ name }) => ({ label: name, slug: `cyberpunk/night-city/districts/${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` });

export function cityDistricts() {
	/** @type {{ name: string, neighborhoods?: { name: string }[] }[]} */
	const districts = parse(readFileSync('./src/content/cyberpunk/night-city/districts.yaml', 'utf8'));
	return districts.map((d) => (d.neighborhoods?.length ? { label: d.name, collapsed: true, items: d.neighborhoods.map(page) } : page(d)));
}
