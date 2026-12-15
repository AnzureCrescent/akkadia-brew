import { getCollection } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';
import { withBase } from '../url';
import { getBrews, type BrewKind } from './alchemy-recipes';
import { getDnd } from './data';
import { inlineMarkdown, ordinal } from './feats';

/**
 * The Alchemist's lists. The first two are built from the rest of the site, so they never drift from it:
 * - the bomb formulae it can learn (from the bombs in src/content/dnd/bombs/), on Class Features;
 * - the brews it can make with reagent dice, from the same list as Recipes (getBrews()): every Magic Shop
 *   potion on Class Features, and the kinds its discoveries open on Discoveries;
 * - its discoveries (src/content/dnd/discoveries.yaml), on Discoveries.
 */

/**
 * The bombs an alchemist can learn as a formula, each with what it adds to the damage, in a line. These are
 * the 20 from the book (the user's decision, 2026-12-15): the Flash, Triggered and Sticky bombs have to be
 * brewed or bought. The bombs a field of study grants (Painkiller, Arcano, Shrapnel with bearings, Black Powder,
 * Slime, Venom) are on that field's page. A bomb added to the site doesn't join by itself.
 */
const FORMULAE: Record<string, string> = {
	Acid: 'The same damage again at the end of the creature’s next turn.',
	Bramble: 'Thorns cover natural ground for 1 minute: difficult terrain, and prone creatures are entangled.',
	Cryo: 'Speed reduced by 10 feet until the end of its next turn.',
	Holy: 'Damage dice are d12s against fiends and undead, d6s against celestials.',
	Impact: 'Pushed 5 feet away from the blast.',
	Incendiary: 'The area burns until the start of your next turn: half the bomb’s damage to a creature that ends its turn there.',
	'Laughing Gas': 'Falls prone laughing until the end of its next turn, once every 24 hours per creature.',
	Lightning: 'Can’t take reactions until the end of its next turn.',
	Nonlethal: 'Knocks out instead of killing, and the blast ignores half and three-quarters cover.',
	Oil: 'Coated in oil: extra fire damage the next time it takes fire damage.',
	Prismatic: 'A random damage type and a random saving throw.',
	Psionic: 'Disadvantage on saves to keep concentration until the end of its next turn, even against this bomb.',
	Quiet: 'A thump heard out to 10 feet, with the light of the blast hidden in smoke.',
	Seeking: 'No disadvantage for throwing it with an enemy within 5 feet of you.',
	Smoke: 'Heavily obscures a 10-foot-radius sphere for rounds equal to your Intelligence modifier. One per minute.',
	Sonic: 'Deafened until the end of its next turn.',
	Stink: 'Disadvantage on ability checks until the end of its next turn.',
	Teleportation: 'Teleports you to where it goes off, up to 30 feet away.',
	Thermobaric: 'Explodes in a 10-foot radius.',
	Withering: 'Can’t regain hit points until the end of its next turn.',
};

export interface BombFormula {
	name: string;
	href: string;
	damage: string;
	save: string;
	adds: string;
}

export async function getBombFormulae(): Promise<BombFormula[]> {
	const { bombs } = await getDnd();
	const missing = Object.keys(FORMULAE).filter((n) => !bombs.some((b) => b.data.name === n));
	failOnProblems(
		'src/lib/dnd/alchemist.ts',
		missing.map((n) => `FORMULAE lists "${n}", but there's no such bomb in src/content/dnd/bombs/.`),
	);
	return bombs
		.filter((b) => FORMULAE[b.data.name])
		.map((b) => ({
			name: b.data.name,
			href: withBase(`dnd/weapons/bombs/#${slugify(b.data.name)}-bomb`),
			damage: b.data.damage,
			save: b.data.save,
			adds: FORMULAE[b.data.name],
		}));
}

/** What a Magic Shop brew costs in reagent dice: 1 for every 4 PdA of its price, rounded up. */
export const reagentDice = (price: number) => Math.ceil(price / 4);

/** What a brew sold for gold costs, by its formula's Tier: 1, 2, 4 and 8 dice, as the potions of healing do. */
export const goldBrewDice = (tier: number) => 2 ** (tier - 1);

/** The alchemist level that many dice need: 1 at 3rd, 2 at 7th, 3 or more at 14th (Reagent and Improved Potions). */
export const brewLevel = (dice: number) => (dice <= 1 ? 3 : dice === 2 ? 7 : 14);

/** The Poisoner discovery brews poisons of up to this many dice; Advanced Poisoner, the rest. */
const POISONER_DICE = 2;

export interface ReagentBrew {
	name: string;
	/** How many doses its dice make: 2 for a poison sold for gold, as the book's Poisoner makes basic poison. */
	doses: number;
	href: string;
	summary: string;
	dice: number;
}
export interface ReagentGroup {
	dice: number;
	/** What opens it: "7th level", or for poisons the discovery, "Poisoner" or "Advanced Poisoner". */
	needs: string;
	brews: ReagentBrew[];
}

/**
 * The brews of these kinds by dice and then by name, in one group per number of dice. Potions are the Magic
 * Shop's only (antitoxin, sold for gold, comes from the Poisoner discovery instead). A group's level is the
 * first one you can brew it at: what its dice ask for, the level of the discovery that opens the kind
 * (`from`), and enough levels to have that many dice (one per level from 3rd).
 */
export async function getReagentBrews(kinds: BrewKind[], from = 3): Promise<ReagentGroup[]> {
	const brews = (await getBrews())
		.filter((b) => kinds.includes(b.kind) && (b.magic || b.kind !== 'Potion'))
		.map((b) => ({
			name: b.name,
			doses: b.kind === 'Poison' && !b.magic ? 2 : 1,
			href: b.href,
			summary: b.summary,
			dice: b.magic ? reagentDice(Number.parseInt(b.price, 10)) : goldBrewDice(b.tier),
		}))
		.sort((a, b) => a.dice - b.dice || b.doses - a.doses || a.name.localeCompare(b.name));
	const poisons = kinds.includes('Poison');
	return [...new Set(brews.map((b) => b.dice))].map((dice) => ({
		dice,
		needs: poisons
			? dice <= POISONER_DICE
				? 'Poisoner'
				: 'Advanced Poisoner'
			: `${ordinal(Math.max(brewLevel(dice), from, dice))} level`,
		brews: brews.filter((b) => b.dice === dice),
	}));
}

/** The Fields of Study a discovery can ask for, A to Z. */
export const FIELDS = [
	'Apothecary',
	'Dynamo Engineer',
	'Mad Bomber',
	'Mutagenist',
	'Ooze Rancher',
	'Venomsmith',
	'Xenoalchemist',
] as const;

export interface Discovery {
	name: string;
	anchor: string;
	/** The alchemist level it needs; 0 if any. */
	level: number;
	field?: string;
	/** "13th level, Venomsmith", for the table. */
	short: string;
	/** "Prerequisites: 13th level, Venomsmith Field of Study", for the open row. */
	prerequisite?: string;
	summaryHtml: string;
	html: string;
}

/** Every discovery (src/content/dnd/discoveries.yaml), A to Z. */
export async function getDiscoveries(): Promise<Discovery[]> {
	const entries = await getCollection('dndDiscoveries');
	failOnProblems(
		'src/content/dnd/discoveries.yaml',
		findDuplicates(
			entries.map((e) => ({ name: e.data.name, where: 'src/content/dnd/discoveries.yaml' })),
			'discovery',
			'Each discovery is one row on the Discoveries page, and links find it by name.',
		),
	);
	return entries
		.map(({ data, rendered }) => {
			const parts = [data.level && `${ordinal(data.level)} level`, data.field && `${data.field} Field of Study`].filter(Boolean);
			return {
				name: data.name,
				anchor: slugify(data.name),
				level: data.level ?? 0,
				field: data.field,
				short: [data.level && `${ordinal(data.level)} level`, data.field].filter(Boolean).join(', '),
				prerequisite: parts.length ? `${parts.length > 1 ? 'Prerequisites' : 'Prerequisite'}: ${parts.join(', ')}` : undefined,
				summaryHtml: inlineMarkdown(data.summary),
				html: rendered?.html ?? '',
			};
		})
		.sort((a, b) => a.name.localeCompare(b.name));
}
