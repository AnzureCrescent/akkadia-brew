import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';
import { APP_FONTS, type AppFont } from './app-groups';

/** Where a name can break into lines: between words, and after the hyphen of a long one (Trauma- Gotchi, but not E-Book). */
const pieces = (name: string) => name.split(/\s+|(?<=\w{4}-)/);

/** How big a name can be painted on a 4 by 3 tile, in hundredths of its width, breaking the lines between words. */
function nameSize(name: string, font: AppFont) {
	const { wide } = APP_FONTS[font];
	const words = pieces(name);
	for (let size = 27; size > 7; size -= 0.5) {
		const room = 86 / (wide * size);
		if (words.some((w) => w.length > room)) continue;
		let lines = 1;
		let used = 0;
		for (const w of words) {
			if (used && used + 1 + w.length > room) {
				lines++;
				used = 0;
			}
			used += (used ? 1 : 0) + w.length;
		}
		if (lines * size * 1.05 <= 60) return size;
	}
	return 7;
}

/** The apps on /cyberpunk/apps/ (src/content/cyberpunk/apps.yaml), in the file's order. */
export async function getApps() {
	const where = 'src/content/cyberpunk/apps.yaml';
	const entries = (await getCollection('cpApps')).sort((a, b) => Number(a.id) - Number(b.id));
	failOnProblems(
		where,
		findDuplicates(entries.map((e) => ({ name: e.data.name, where: `${where} (${e.data.name})` })), 'app', 'Each one gets its own page, found by its name.'),
	);
	return entries.map((e) => {
		const a = e.data;
		const [font, back, ink] = a.look;
		const f = APP_FONTS[font];
		return {
			...a,
			anchor: slugify(a.name),
			html: e.rendered?.html ?? '',
			price: a.price ?? (a.cost ? `${a.cost.toLocaleString('en-US')}eb${a.per ? ` per ${a.per}` : ''}` : 'Free'),
			pieces: pieces(a.name),
			/** What the store's payment menu goes by. */
			pay: a.cost === 0 ? 'free' : a.per === 'month' ? 'month' : 'once',
			tile: `background:${back};color:${ink};font:${f.weight} ${nameSize(a.name, font)}cqi/1.05 '${f.family}',sans-serif`,
		};
	});
}
