import { getCollection, type CollectionEntry } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';
import { withBase } from '../url';
import { capitalize, costInGp, isNone, parseTags, weightInLb, type Tag } from './parse';

export type StructureName = 'Light' | 'Medium' | 'Heavy';
export type DamageType = 'bludgeoning' | 'piercing' | 'slashing';
export const DAMAGE_TYPES: DamageType[] = ['bludgeoning', 'piercing', 'slashing'];

/** How rigid each structure is: with pieces of different structures, the most rigid one sets the Dex bonus. */
export const RIGIDITY: Record<StructureName, number> = { Light: 0, Medium: 1, Heavy: 2 };

export interface ArmorProperty {
	id: string;
	/** Anchor on the properties page: "damage-reduction". */
	anchor: string;
	name: string;
	special?: string;
	href: string;
	entry: CollectionEntry<'dndArmorProperties'>;
}

export interface ArmorStructure {
	name: StructureName;
	frame: string;
	proficiency: string;
	dex: string;
	text: string;
	/** "Medium (Hauberk)" */
	title: string;
	/** Anchor of its paragraph on the overview: "structure-medium". */
	anchor: string;
	href: string;
}

export interface ArmorLayer {
	name: string;
	slots: string[];
	text: string;
	magic?: string;
	anchor: string;
	href: string;
}

export interface ArmorSlot {
	/** File name: "underlay", "cloaks". Also the set builder's key and the address of its pieces. */
	id: string;
	/** The table heading: "Cloaks". */
	name: string;
	/** One piece's slot: "Cloak". */
	label: string;
	order: number;
	/** Heading on the tables page. */
	anchor: string;
	href: string;
	file: string;
	layer: ArmorLayer;
	pieces: ArmorPiece[];
}

/** What a piece does, read from its properties. The set builder adds these up. */
export interface ArmorEffects {
	bulky: boolean;
	concealed: boolean;
	noisy: boolean;
	hard: boolean;
	cumbersome: boolean;
	exotic: boolean;
	stealthy: boolean;
	coverage: number;
	soak?: DamageType;
	reduction: { type: DamageType; amount: number }[];
	/** The extra damage, e.g. "1d4 piercing". */
	beatdown?: string;
	visor?: 'optional' | 'always';
}

export interface ArmorPiece {
	name: string;
	slug: string;
	href: string;
	slot: ArmorSlot;
	structure: ArmorStructure;
	cost: string;
	/** As in the table: "+3" or "—". */
	ac: string;
	acBonus: number;
	/** As in the table: "11" or "—". */
	strength: string;
	strengthScore: number | null;
	weight: string;
	properties: Tag[];
	effects: ArmorEffects;
	file: string;
	sort: { cost: number | null; weight: number | null };
}

export interface ArmorData {
	slots: ArmorSlot[];
	pieces: ArmorPiece[];
	properties: ArmorProperty[];
	structures: ArmorStructure[];
	layers: ArmorLayer[];
	propertyByKey: Map<string, ArmorProperty>;
}

let cached: Promise<ArmorData> | undefined;

/**
 * Loads every armor slot, piece, property, structure and layer, and runs the content checks:
 * duplicate names, properties that don't exist or are written wrong, and slots with no layer paragraph.
 * Any problem stops the build with a message saying which file to fix.
 */
export function getArmor(): Promise<ArmorData> {
	if (import.meta.env.DEV) return load();
	return (cached ??= load());
}

/** Properties the set builder reads a value from, and what the value must look like. */
const VALUE_RULES: Record<string, { example: string; test: (v: string) => boolean }> = {
	soak: { example: 'soak (piercing)', test: (v) => (DAMAGE_TYPES as string[]).includes(v) },
	'damage-reduction': {
		example: 'damage reduction (2 slashing)',
		test: (v) => /^\d+ (bludgeoning|piercing|slashing)$/.test(v),
	},
	coverage: { example: 'coverage (2)', test: (v) => /^\d+$/.test(v) },
	beatdown: { example: 'beatdown (1d4 piercing)', test: (v) => v.length > 0 },
};
/** Properties that can be written with or without a value. */
const OPTIONAL_VALUE: Record<string, { example: string; test: (v: string) => boolean }> = {
	visor: { example: 'visor (always lowered)', test: (v) => v === 'always lowered' },
};

async function load(): Promise<ArmorData> {
	const problems: string[] = [];

	// ---- Properties
	const properties: ArmorProperty[] = (await getCollection('dndArmorProperties'))
		.map((entry) => {
			const anchor = slugify(entry.data.name);
			return {
				id: entry.id,
				anchor,
				name: entry.data.name,
				special: entry.data.special,
				href: withBase(`dnd/armor/properties/#${anchor}`),
				entry,
			};
		})
		.sort((a, b) => a.name.localeCompare(b.name));
	problems.push(
		...findDuplicates(
			properties.map((p) => ({ name: p.name, where: p.entry.filePath ?? p.id })),
			'armor property',
			'Each property name can only point to one rule.',
		),
	);
	const propertyByKey = new Map(properties.map((p) => [slugify(p.name), p]));

	// ---- Structures
	const structures: ArmorStructure[] = (await getCollection('dndArmorStructures'))
		.map((e) => ({
			...e.data,
			title: `${e.data.name} (${e.data.frame})`,
			anchor: `structure-${slugify(e.data.name)}`,
			href: withBase(`dnd/armor/#structure-${slugify(e.data.name)}`),
		}))
		.sort((a, b) => RIGIDITY[a.name] - RIGIDITY[b.name]);
	problems.push(
		...findDuplicates(
			structures.map((s) => ({ name: s.name, where: 'src/content/dnd/armor-structures.yaml' })),
			'armor structure',
			'Each structure has one row in the table.',
		),
	);
	for (const name of Object.keys(RIGIDITY) as StructureName[]) {
		if (!structures.some((s) => s.name === name)) {
			problems.push(`The structure "${name}" is missing from src/content/dnd/armor-structures.yaml.`);
		}
	}

	// ---- Layers
	const layers: ArmorLayer[] = (await getCollection('dndArmorLayers')).map((e) => ({
		name: e.data.name,
		slots: e.data.slots,
		text: e.data.text,
		magic: e.data.magic,
		anchor: `layer-${slugify(e.data.name)}`,
		href: withBase(`dnd/armor/#layer-${slugify(e.data.name)}`),
	}));

	// ---- Slots and pieces
	const slotEntries = (await getCollection('dndArmor')).sort(
		(a, b) => a.data.order - b.data.order || a.data.name.localeCompare(b.data.name),
	);
	const slots: ArmorSlot[] = [];
	const pieces: ArmorPiece[] = [];
	for (const entry of slotEntries) {
		const file = entry.filePath ?? `src/content/dnd/armor/${entry.id}.yaml`;
		const owners = layers.filter((l) => l.slots.includes(entry.id));
		if (owners.length !== 1) {
			problems.push(
				owners.length === 0
					? `The armor slot "${entry.id}" (${file}) has no paragraph in src/content/dnd/armor-layers.yaml. Add "${entry.id}" to the slots of one layer.`
					: `The armor slot "${entry.id}" is listed under more than one layer in src/content/dnd/armor-layers.yaml (${owners.map((o) => o.name).join(', ')}).`,
			);
		}
		const anchor = slugify(entry.data.name);
		const slot: ArmorSlot = {
			id: entry.id,
			name: entry.data.name,
			label: entry.data.slot ?? entry.data.name,
			order: entry.data.order,
			anchor,
			href: withBase(`dnd/armor/tables/#${anchor}`),
			file,
			layer: owners[0] ?? layers[0],
			pieces: [],
		};
		for (const p of entry.data.pieces) {
			const where = `${p.name} (${file})`;
			const slug = slugify(p.name);
			const structure = structures.find((s) => s.name === p.structure)!;
			const tags = parseTags(p.properties);

			const acBonus = isNone(p.ac) ? 0 : Number(p.ac.replace(/^\+/, ''));
			if (!isNone(p.ac) && !/^\+\d+$/.test(p.ac)) {
				problems.push(`${where}: its AC is "${p.ac}". Write it like "+2", or — for none.`);
			}
			const strengthScore = isNone(p.strength) ? null : Number(p.strength);
			if (strengthScore !== null && !Number.isInteger(strengthScore)) {
				problems.push(`${where}: its Strength is "${p.strength}". Write a number, or — for none.`);
			}

			const effects: ArmorEffects = {
				bulky: false,
				concealed: false,
				noisy: false,
				hard: false,
				cumbersome: false,
				exotic: false,
				stealthy: false,
				coverage: 0,
				reduction: [],
			};
			for (const tag of tags) {
				if (!propertyByKey.has(tag.key)) continue; // reported below
				const rule = VALUE_RULES[tag.key];
				const optional = OPTIONAL_VALUE[tag.key];
				const value = tag.value ?? '';
				if (rule && !rule.test(value)) {
					problems.push(`${where}: "${tag.raw}" is written wrong. Write it like "${rule.example}".`);
					continue;
				}
				if (optional && tag.value !== undefined && !optional.test(value)) {
					problems.push(
						`${where}: "${tag.raw}" is written wrong. Write "${tag.name}" or "${optional.example}".`,
					);
					continue;
				}
				if (!rule && !optional && tag.value !== undefined) {
					problems.push(`${where}: "${tag.raw}" has a value in parentheses, but ${tag.name} doesn't take one.`);
					continue;
				}
				switch (tag.key) {
					case 'soak':
						effects.soak = value as DamageType;
						break;
					case 'damage-reduction': {
						const [amount, type] = value.split(' ');
						effects.reduction.push({ type: type as DamageType, amount: Number(amount) });
						break;
					}
					case 'coverage':
						effects.coverage += Number(value);
						break;
					case 'beatdown':
						effects.beatdown = value;
						break;
					case 'visor':
						effects.visor = tag.value ? 'always' : 'optional';
						break;
					case 'bulky':
					case 'concealed':
					case 'noisy':
					case 'hard':
					case 'cumbersome':
					case 'exotic':
					case 'stealthy':
						effects[tag.key] = true;
						break;
				}
			}
			if (effects.bulky && (strengthScore === null || strengthScore < 9)) {
				problems.push(
					`${where} is Bulky, so it needs a Strength requirement of at least 9 (see the Bulky property). Its Strength is "${p.strength}".`,
				);
			}

			const piece: ArmorPiece = {
				name: p.name,
				slug,
				href: withBase(`dnd/armor/${entry.id}/${slug}/`),
				slot,
				structure,
				cost: p.cost,
				ac: p.ac,
				acBonus,
				strength: p.strength,
				strengthScore,
				weight: p.weight,
				properties: tags,
				effects,
				file,
				sort: { cost: costInGp(p.cost), weight: weightInLb(p.weight) },
			};
			slot.pieces.push(piece);
			pieces.push(piece);
		}
		slots.push(slot);
	}

	problems.push(
		...findDuplicates(
			pieces.map((p) => ({ name: p.name, where: `${p.file} (${p.slot.name})` })),
			'armor piece',
			'Every piece gets its own page and its own entry in the set builder, so two pieces cannot share a name.',
		),
	);
	problems.push(
		...findDuplicates(
			slots.map((s) => ({ name: s.name, where: s.file })),
			'armor slot',
			'Every slot gets its own table and its own row in the set builder.',
		),
	);
	for (const layer of layers) {
		for (const id of layer.slots) {
			if (!slots.some((s) => s.id === id)) {
				problems.push(
					`The layer "${layer.name}" in src/content/dnd/armor-layers.yaml lists the slot "${id}", but there is no src/content/dnd/armor/${id}.yaml.`,
				);
			}
		}
	}

	// Every property on a piece must exist in src/content/dnd/armor-properties/.
	const unknown = new Map<string, string[]>();
	for (const p of pieces) {
		for (const tag of p.properties) {
			if (!propertyByKey.has(tag.key)) unknown.set(tag.name, [...(unknown.get(tag.name) ?? []), `${p.name} (${p.file})`]);
		}
	}
	for (const [name, where] of unknown) {
		problems.push(
			`"${name}" is used as an armor property, but no armor property has that name. Used by:\n` +
				where.map((w) => `      - ${w}`).join('\n') +
				`\n    Check the spelling, or add a file for it in src/content/dnd/armor-properties/.`,
		);
	}

	failOnProblems('the D&D armor', problems);
	return { slots, pieces, properties, structures, layers, propertyByKey };
}

/** The properties of a piece, each with its rule, in the order the piece lists them. */
export function pieceProperties(piece: ArmorPiece, data: ArmorData): { tag: Tag; property: ArmorProperty }[] {
	return piece.properties.flatMap((tag) => {
		const property = data.propertyByKey.get(tag.key);
		return property ? [{ tag, property }] : [];
	});
}

/** A few words on what a piece mainly gives: "+3 AC", "damage reduction 2 slashing", "coverage 2". */
export function briefOf(piece: ArmorPiece): string {
	const e = piece.effects;
	const parts = [
		piece.acBonus ? `${piece.ac} AC` : '',
		...e.reduction.map((r) => `DR ${r.amount} ${r.type}`),
		e.soak ? `soak ${e.soak}` : '',
		e.coverage ? `coverage ${e.coverage}` : '',
		e.stealthy ? 'stealthy' : '',
		e.beatdown ? `beatdown ${e.beatdown}` : '',
	].filter(Boolean);
	return parts.join(', ');
}

/** "Concealed, soak (bludgeoning)" with the first letter in capitals, like the brew tables. */
export const propertyLine = (tags: Tag[]) => tags.map((t, i) => (i === 0 ? capitalize(t.raw) : t.raw)).join(', ');

/**
 * Rules text kept in YAML (layers, structures, magic lines) as HTML: *italics* become italics and
 * straight quotes become curly ones, as they do in the Markdown pages.
 */
export function prose(text: string): string {
	const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
	return escaped
		.replace(/\*([^*]+)\*/g, '<em>$1</em>')
		.replace(/(^|[\s(\[—])"/g, '$1“')
		.replace(/"/g, '”')
		.replace(/'/g, '’');
}

/** What a magic piece in each slot improves (Magic Armor). Slots not listed can't be made magic here. */
export const MAGIC_KIND: Record<string, 'soak' | 'reduction' | 'ac'> = {
	underlay: 'soak',
	mesolay: 'reduction',
	overlay: 'ac',
};
