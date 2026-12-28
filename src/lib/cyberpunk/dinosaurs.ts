import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';

/** The dinosaurs (src/content/cyberpunk/dinosaurs.yaml). Their sheets are the cyberpets' (PetSheet.astro). */
export async function getDinosaurs() {
	const where = 'src/content/cyberpunk/dinosaurs.yaml';
	const entries = (await getCollection('cpDinosaurs')).sort((a, b) => Number(a.id) - Number(b.id));
	failOnProblems(
		where,
		findDuplicates(
			entries.map((e) => ({ name: e.data.name, where: `${where} (${e.data.name})` })),
			'dinosaur',
			'Each dinosaur gets its own row, found by its name.',
		),
	);
	return entries.map((e) => ({ ...e.data, anchor: slugify(e.data.name), html: e.rendered?.html ?? '' }));
}
export type Dinosaur = Awaited<ReturnType<typeof getDinosaurs>>[number];
