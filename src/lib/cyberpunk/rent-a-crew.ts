import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';

/**
 * The Hireling Ranks of Rent-A-Crew!: price per job and numbers. `account` is the cheapest one that can hire them, and
 * `page` is what the site says to whoever is browsing that rank.
 */
export const RANKS = [
	{
		key: 'green', name: 'Green', cost: 100, combat: 10, hp: 20, sp: 4, move: 4, account: 'Free',
		text: 'The cheapest you can get. Most likely to run away or give in when things go south, but a meat sack is a meat sack.',
		page: 'You are on the cheap page.',
	},
	{
		key: 'quality', name: 'Quality', cost: 500, combat: 12, hp: 30, sp: 7, move: 4, account: 'Free',
		text: 'Reliable, but don’t really excel at anything. They always remember their gear, and may only run away if their lives are in immediate danger.',
		page: 'You are on the normal page.',
	},
	{
		key: 'seasoned', name: 'Seasoned', cost: 1000, combat: 14, hp: 40, sp: 11, move: 5, account: 'Premium',
		text: 'Cream of the crop, these Hirelings will do their damndest to get that mission done! Roll a d10 at mission start. On a 9 or 10, they bring in a special item (GM’s choice) due to their natural intuition.',
		page: 'Welcome. This is the good page.',
	},
] as const;

/** How many Hirelings a crew can take on one job. */
export const PER_JOB = 3;

export const KINDS = [
	{ key: 'combat', name: 'They go in with you' },
	{ key: 'support', name: 'They help from outside' },
] as const;

/** The jobs (src/content/cyberpunk/rent-a-crew.yaml), in the file's order. */
export async function getHirelings() {
	const where = 'src/content/cyberpunk/rent-a-crew.yaml';
	const entries = (await getCollection('cpHirelings')).sort((a, b) => Number(a.id) - Number(b.id));
	failOnProblems(
		where,
		findDuplicates(entries.map((e) => ({ name: e.data.name, where: `${where} (${e.data.name})` })), 'job', 'Each job is found by its name.'),
	);
	return entries.map((e) => ({ ...e.data, anchor: slugify(e.data.name), body: e.rendered?.html ?? '' }));
}

/** The people with a profile (src/content/cyberpunk/rent-a-crew-people.yaml). */
export async function getPeople() {
	const where = 'src/content/cyberpunk/rent-a-crew-people.yaml';
	const jobs = await getHirelings();
	const people = (await getCollection('cpHirelingPeople')).sort((a, b) => Number(a.id) - Number(b.id)).map((e) => e.data);
	failOnProblems(where, [
		...findDuplicates(people.map((p) => ({ name: p.name, where: `${where} (${p.name})` })), 'person', 'Each person has one profile.'),
		...people.filter((p) => !jobs.some((j) => j.name === p.job)).map((p) => `${p.name}'s job is "${p.job}", which isn't in rent-a-crew.yaml.`),
	]);
	const curly = (s: string) => s.replace(/'/g, '’');
	return people.map((p) => ({ ...p, anchor: slugify(p.name), photo: curly(p.photo), text: curly(p.text), review: curly(p.review) }));
}

type Regular = Awaited<ReturnType<typeof getPeople>>[number];
/**
 * Where "Upgrade" goes from a rank, for one job: the nearest better rank with regulars, or the next rank up when nobody
 * better has a profile. Seasoned has nowhere to go.
 */
export function upgradeFrom(rank: string, regulars: Regular[]) {
	const better = RANKS.slice(RANKS.findIndex((r) => r.key === rank) + 1);
	if (!better.length) return;
	const at = (key: string) => regulars.filter((p) => p.rank === key).map((p) => p.name);
	const to = better.find((r) => at(r.key).length) ?? better[0];
	const names = at(to.key);
	const shown = names.slice(0, 3);
	const list = names.length > 3 ? `${shown.join(', ')} and ${names.length - 3} more` : shown.length > 1 ? `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}` : shown[0];
	return { to, list };
}
