import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';

/**
 * The cyberware (src/content/cyberpunk/cyberware.yaml), a page per category, and the enhancements
 * (cyberware-enhancements.yaml) that show inside the pieces they fit.
 */

/** The groups, by where a piece goes. */
const LABELS = {
	fashionware: 'Fashionware (7 option slots available)',
	neuroport: 'Neuroport',
	'neural-foundation': 'Foundation Neuralware',
	neuralware: 'Neuralware',
	chipware: 'Chipware',
	speedware: 'Speedware',
	rageware: 'Rageware',
	'optics-foundation': 'Foundational Cyberoptics',
	cyberoptics: 'Cyberoptics',
	'audio-foundation': 'Foundational Cyberaudio',
	cyberaudio: 'Cyberaudio',
	internal: 'Internal cyberware (7 option slots available)',
	external: 'External cyberware (7 option slots available)',
	'arm-foundation': 'Foundational Cyberarms',
	cyberarm: 'Cyberarms',
	cyberfinger: 'Cyberfingers',
	'leg-foundation': 'Foundational Cyberlegs',
	cyberleg: 'Cyberlegs',
	cyberlimb: 'Cyberlimbs (arms, legs and wings)',
	'wing-foundation': 'Wings',
	cyberwing: 'Cyberwing options',
	'linear-frame': 'Linear frames',
} as const;
type Group = keyof typeof LABELS;

/**
 * The categories, in the order they show, with the groups on each one's page. A category with nothing in it is a
 * "None for now" card. To open one: add src/content/docs/cyberpunk/cyberware/<slug>.mdx (copy a sibling) and swap
 * its none(...) for a real entry in astro.config.mjs.
 */
export const CYBERWARE_PAGES: { slug: string; title: string; text: string; groups: Group[] }[] = [
	{ slug: 'fashionware', title: 'Fashionware', text: 'Chrome for looking good.', groups: ['fashionware'] },
	{ slug: 'neuralware', title: 'Neuralware', text: 'Neuroports, chips, speedware and the rest of what goes in your brain.', groups: ['neuroport', 'neural-foundation', 'neuralware', 'chipware', 'speedware', 'rageware'] },
	{ slug: 'cyberoptics', title: 'Cyberoptics', text: 'Cybereyes and their options.', groups: ['optics-foundation', 'cyberoptics'] },
	{ slug: 'cyberaudio', title: 'Cyberaudio', text: 'Chrome for your ears.', groups: ['audio-foundation', 'cyberaudio'] },
	{ slug: 'internal', title: 'Internal cyberware', text: 'Chrome that goes inside your body.', groups: ['internal'] },
	{ slug: 'external', title: 'External cyberware', text: 'Chrome that goes on the outside.', groups: ['external'] },
	{ slug: 'cyberarms', title: 'Cyberarms', text: 'Arms, hands and cyberfingers, and their options.', groups: ['arm-foundation', 'cyberarm', 'cyberlimb', 'cyberfinger'] },
	{ slug: 'cyberlegs', title: 'Cyberlegs', text: 'Legs and feet, and their options.', groups: ['leg-foundation', 'cyberleg', 'cyberlimb'] },
	{ slug: 'cyberwings', title: 'Cyberwings', text: 'Wings to fly or glide with, and their options.', groups: ['wing-foundation', 'cyberwing', 'cyberlimb'] },
	{ slug: 'linear-frames', title: 'Linear frames', text: 'Frames that make you stronger, worn over your body or built into it.', groups: ['linear-frame'] },
];

/** The average of some d6s, rounded down, as the book gives it: 1d6 is 3, 2d6 is 7, 4d6 is 14. Half of 1d6 is 2. */
export const averageLoss = (dice: string) => (dice.includes('/2') ? 2 : Math.floor(Number(dice.split('d')[0]) * 3.5));
/** Humanity Loss as it shows on the site: "7 (2d6)", or "0 (N/A)". */
export const showLoss = (hl: string | 0) => (hl === 0 ? '0 (N/A)' : `${averageLoss(hl)} (${hl})`);

const plain = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘]/g, "'").replace(/<[^>]+>|[*_]/g, '').toLowerCase();

export async function getCyberware() {
	const where = 'src/content/cyberpunk/cyberware.yaml';
	const whereEnh = 'src/content/cyberpunk/cyberware-enhancements.yaml';
	const byId = (a: { id: string }, b: { id: string }) => Number(a.id) - Number(b.id);
	const entries = (await getCollection('cpCyberware')).sort(byId);
	const enhancements = (await getCollection('cpCyberwareEnhancements')).sort(byId);
	failOnProblems(
		where,
		// Page by page: an arm and a leg can both have a Popup Grenade Launcher.
		CYBERWARE_PAGES.flatMap((p) =>
			findDuplicates(
				entries
					.filter(({ data }) => p.groups.includes(data.type) || (data.also && p.groups.includes(data.also)))
					.map((e) => ({ name: e.data.name, where: `${where} (${e.data.name})` })),
				`cyberware (${p.title})`,
				'Each piece gets its own row, found by its name.',
			),
		),
	);
	failOnProblems(
		whereEnh,
		findDuplicates(
			enhancements.map((e) => ({ name: e.data.name, where: `${whereEnh} (${e.data.name})` })),
			'enhancement',
			'Write each one once: it shows inside every piece it fits.',
		),
	);
	return entries.map((e) => {
		const own = enhancements
			.filter(({ data }) => (data.fits === 'borgware' ? e.data.borgware : data.fits.some((n) => slugify(n) === slugify(e.data.name))))
			.map((x) => ({ ...x.data, html: x.rendered?.html ?? '' }));
		return {
			...e.data,
			// Ad blockers hide anything with "sponsored" in its id, so the Sponsored Cybereye is #cheap-cybereye.
			anchor: slugify(e.data.name).replace(/^sponsored-/, 'cheap-'),
			html: e.rendered?.html ?? '',
			enhancements: own,
			search: plain([e.data.name, e.data.summary, e.data.text, e.data.borgware ? 'borgware' : '', ...own.map((x) => `${x.name} ${x.text}`)].join(' ')),
		};
	});
}

/** A group's own pieces in the file's order, with the ones it borrows (also:) put in by name. */
function groupPieces<P extends { name: string; type: Group; also?: Group }>(pieces: P[], key: Group) {
	const own = pieces.filter((p) => p.type === key);
	for (const guest of pieces.filter((p) => p.also === key)) {
		const at = own.findIndex((p) => p.name.localeCompare(guest.name, 'en') > 0);
		own.splice(at < 0 ? own.length : at, 0, guest);
	}
	return own;
}

/** One category's page: its groups with something in them. */
export async function getCyberwarePage(slug: string) {
	const page = CYBERWARE_PAGES.find((p) => p.slug === slug);
	if (!page) throw new Error(`No cyberware category "${slug}" in CYBERWARE_PAGES (src/lib/cyberpunk/cyberware.ts).`);
	const pieces = await getCyberware();
	const groups = page.groups.map((key) => ({ key, label: LABELS[key], pieces: groupPieces(pieces, key) })).filter((g) => g.pieces.length);
	return { ...page, groups };
}

/** The overview's cards. A category links to its page once it has one. */
export async function getCyberwareCards() {
	const docs = new Set((await getCollection('docs')).map((d) => d.id));
	const pieces = await getCyberware();
	const problems: string[] = [];
	const cards = CYBERWARE_PAGES.map((p) => {
		// Cyberlimbs are on the cyberarms page already, so they don't call for a cyberlegs page on their own.
		const own = p.groups.filter((g) => g !== 'cyberlimb');
		const has = pieces.some((x) => own.includes(x.type) || (x.also && own.includes(x.also)));
		const open = docs.has(`cyberpunk/cyberware/${p.slug}`);
		if (has && !open) problems.push(`${p.title} has cyberware but no page. Add src/content/docs/cyberpunk/cyberware/${p.slug}.mdx and its sidebar entry.`);
		return open ? { title: p.title, text: p.text, href: `/cyberpunk/cyberware/${p.slug}/` } : { title: p.title, text: 'None for now.' };
	});
	failOnProblems('src/content/cyberpunk/cyberware.yaml', problems);
	return cards;
}
