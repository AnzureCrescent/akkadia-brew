import type { ImageMetadata } from 'astro';
import { getImage } from 'astro:assets';
import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { stripBase, withBase } from '../url';

/** The fake ads on the Cyberpunk pages (src/content/cyberpunk/street-screens.yaml). */

const PHOTOS = import.meta.glob<{ default: ImageMetadata }>('../../assets/street-screens/*.{jpg,jpeg,png,webp}', { eager: true });
const photo = (name: string) => PHOTOS[`../../assets/street-screens/${name}`]?.default;

/** Which pages have them: every Cyberpunk page but the planners, which are tools to work in. */
export const hasScreens = (pathname: string) => {
	const path = stripBase(pathname);
	return /^cyberpunk(\/|$)/.test(path) && !/\/planner\/?$/.test(path);
};

/** An ad as the browser gets it. */
export interface Screen {
	id: string;
	img?: string;
	layout?: string;
	pages: string[];
	brand: string[];
	headline: string[];
	line: string[];
	pair: boolean;
	extra?: string;
	small?: string;
	logo?: string;
	to?: string;
	chance?: number;
	click: string;
}

export async function getScreens(): Promise<Screen[]> {
	const where = 'src/content/cyberpunk/street-screens.yaml';
	const entries = (await getCollection('cpStreetScreens')).map((e) => e.data);
	const pages = new Set((await getCollection('docs')).map((d) => `/${d.id}/`));
	const problems = findDuplicates(entries.map((e) => ({ name: e.id, where: `${where} (${e.id})` })), 'ad', 'Each ad needs its own id.');
	for (const e of entries) {
		if (e.to && !pages.has(e.to)) problems.push(`"${e.id}" links to ${e.to}, which isn't a page of the site.`);
		if (e.chance && !e.to) problems.push(`"${e.id}" has a chance but no to:, so there's no page for it to open.`);
		if (e.photo && !photo(e.photo)) problems.push(`"${e.id}" uses the photo ${e.photo}, which isn't in src/assets/street-screens/.`);
		if (e.photo && !e.source) problems.push(`"${e.id}" has a photo with no source: write where it comes from and its license.`);
		if (e.pair && e.headline.length !== e.line?.length) problems.push(`"${e.id}" is paired, so it needs as many lines as headlines.`);
	}
	failOnProblems(where, problems);
	return Promise.all(
		entries.map(async ({ photo: file, source: _, pages = [], brand = [], line = [], pair = false, to, ...rest }) => {
			const src = file && photo(file);
			const img = src ? (await getImage({ src, width: Math.min(900, src.width), format: 'webp', quality: 78 })).src : undefined;
			return { ...rest, to: to && withBase(to), img, pages, brand, line, pair };
		}),
	);
}
