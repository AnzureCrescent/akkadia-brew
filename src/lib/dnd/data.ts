import { getCollection, type CollectionEntry } from 'astro:content';
import { failOnProblems, findDuplicates } from '../checks';
import { slugify } from '../slug';
import { withBase } from '../url';
import { averageDamage, costInGp, isNone, normalRange, parseTags, weightInLb, type Tag } from './parse';

export type Tier = 'Simple' | 'Martial' | 'Exotic';

export interface Property {
	id: string;
	/** Anchor on the properties page: "point-blank". */
	anchor: string;
	name: string;
	special?: string;
	covers: string[];
	related: string[];
	shield: boolean;
	href: string;
	entry: CollectionEntry<'dndProperties'>;
}

export interface WeaponTable {
	heading: string;
	anchor: string;
	tier?: Tier;
	grants: Tag[];
	weapons: Weapon[];
}

export interface WeaponGroup {
	id: string;
	name: string;
	type: 'Melee' | 'Ranged' | 'Switch';
	order: number;
	href: string;
	file: string;
	grants: Tag[];
	tables: WeaponTable[];
	weapons: Weapon[];
	hasRange: boolean;
}

export interface Weapon {
	/** Name as in the brew table: "Light, double". */
	name: string;
	/** Page title: same as name unless the YAML sets `title`. */
	title: string;
	slug: string;
	href: string;
	group: WeaponGroup;
	table: WeaponTable;
	tier?: Tier;
	cost: string;
	damage?: string;
	weight: string;
	range?: string;
	properties: Tag[];
	form1?: string;
	form2?: string;
	file: string;
	sort: { cost: number | null; weight: number | null; damage: number | null; range: number | null };
}

/** A property shown on a weapon page, with the tags that point to it. */
export interface PropertyUse {
	property: Property;
	tags: Tag[];
	/** Set when every weapon in the table or group gets it, e.g. "Medieval Firearms". */
	from?: string;
	/** Set when it is shown because another property refers to it (Mounted Strike after Momentum). */
	via?: string;
}

export interface DndData {
	groups: WeaponGroup[];
	weapons: Weapon[];
	properties: Property[];
	bombs: CollectionEntry<'dndBombs'>[];
	propertyByKey: Map<string, Property>;
	weaponByName: Map<string, Weapon>;
}

let cached: Promise<DndData> | undefined;

/**
 * Loads every D&D weapon, property and bomb, and runs the content checks:
 * duplicate names, properties that don't exist, and switch weapon forms that don't exist.
 * Any problem stops the build with a message saying which file to fix.
 */
export function getDnd(): Promise<DndData> {
	if (import.meta.env.DEV) return load();
	return (cached ??= load());
}

async function load(): Promise<DndData> {
	const problems: string[] = [];

	// ---- Properties
	const propEntries = await getCollection('dndProperties');
	const properties: Property[] = propEntries
		.map((entry) => {
			const anchor = slugify(entry.data.name);
			return {
				id: entry.id,
				anchor,
				name: entry.data.name,
				special: entry.data.special,
				covers: entry.data.covers ?? [],
				related: entry.data.related ?? [],
				shield: entry.data.shield ?? false,
				href: withBase(`dnd/weapons/properties/#${anchor}`),
				entry,
			};
		})
		.sort((a, b) => a.name.localeCompare(b.name));

	const propertyNames = properties.flatMap((p) => [
		{ name: p.name, where: `${p.entry.filePath}` },
		...p.covers.map((c) => ({ name: c, where: `${p.entry.filePath} (in "covers")` })),
	]);
	problems.push(
		...findDuplicates(
			propertyNames,
			'property',
			'Each property name can only point to one rule, or weapons would not know which one they have.',
		),
	);

	const propertyByKey = new Map<string, Property>();
	for (const p of properties) {
		propertyByKey.set(slugify(p.name), p);
		for (const c of p.covers) propertyByKey.set(slugify(c), p);
	}
	for (const p of properties) {
		for (const r of p.related) {
			if (!propertyByKey.has(slugify(r))) {
				problems.push(
					`"${r}" is listed under "related" in ${p.entry.filePath}, but there is no property with that name.`,
				);
			}
		}
	}

	// ---- Weapons
	const groupEntries = (await getCollection('dndWeapons')).sort(
		(a, b) => a.data.order - b.data.order || a.data.name.localeCompare(b.data.name),
	);
	const groups: WeaponGroup[] = [];
	const weapons: Weapon[] = [];
	for (const entry of groupEntries) {
		const file = entry.filePath ?? `src/content/dnd/weapons/${entry.id}.yaml`;
		const group: WeaponGroup = {
			id: entry.id,
			name: entry.data.name,
			type: entry.data.type,
			order: entry.data.order,
			href: withBase(`dnd/weapons/${entry.id}/`),
			file,
			grants: parseTags(entry.data.grants),
			tables: [],
			weapons: [],
			hasRange: false,
		};
		for (const t of entry.data.tables) {
			const table: WeaponTable = {
				heading: t.heading,
				anchor: slugify(t.heading),
				tier: t.tier,
				grants: parseTags(t.grants),
				weapons: [],
			};
			for (const w of t.weapons) {
				const title = w.title ?? w.name;
				const slug = slugify(title);
				const weapon: Weapon = {
					name: w.name,
					title,
					slug,
					href: withBase(`dnd/weapons/${entry.id}/${slug}/`),
					group,
					table,
					tier: t.tier,
					cost: w.cost,
					damage: w.damage,
					weight: w.weight,
					range: isNone(w.range) ? undefined : w.range,
					properties: parseTags(w.properties),
					form1: w.form_1,
					form2: w.form_2,
					file,
					sort: {
						cost: costInGp(w.cost),
						weight: weightInLb(w.weight),
						damage: averageDamage(w.damage),
						range: normalRange(w.range),
					},
				};
				if (weapon.range) group.hasRange = true;
				table.weapons.push(weapon);
				group.weapons.push(weapon);
				weapons.push(weapon);
			}
			group.tables.push(table);
		}
		groups.push(group);
	}

	// The duplicate-name check: every weapon gets its own page, so every name must be unique.
	problems.push(
		...findDuplicates(
			weapons.map((w) => ({ name: w.title, where: `${w.file} (${w.table.heading})` })),
			'weapon',
			'Every weapon gets its own page, so two weapons cannot share a name.',
		),
	);
	problems.push(
		...findDuplicates(
			groups.map((g) => ({ name: g.name, where: g.file })),
			'weapon group',
			'Every group gets its own page.',
		),
	);

	// Every property on a weapon must exist in src/content/dnd/properties/.
	const unknown = new Map<string, string[]>();
	const note = (tag: Tag, where: string) => {
		if (!propertyByKey.has(tag.key)) unknown.set(tag.name, [...(unknown.get(tag.name) ?? []), where]);
	};
	for (const w of weapons) for (const tag of w.properties) note(tag, `${w.title} (${w.file})`);
	for (const g of groups) {
		for (const tag of g.grants) note(tag, `"grants" in ${g.file}`);
		for (const t of g.tables) for (const tag of t.grants) note(tag, `"grants" of ${t.heading} in ${g.file}`);
	}
	for (const [name, where] of unknown) {
		problems.push(
			`"${name}" is used as a property, but no property has that name. Used by:\n` +
				where.map((w) => `      - ${w}`).join('\n') +
				`\n    Check the spelling, or add a file for it in src/content/dnd/properties/.`,
		);
	}

	// Switch weapon forms must name weapons that exist.
	const weaponByName = new Map<string, Weapon>();
	for (const w of weapons) {
		weaponByName.set(slugify(w.name), w);
		weaponByName.set(slugify(w.title), w);
	}
	for (const w of weapons) {
		for (const form of [w.form1, w.form2]) {
			if (form && !weaponByName.has(slugify(form))) {
				problems.push(
					`Switch weapon "${w.title}" (${w.file}) has the form "${form}", but there is no weapon with that name.`,
				);
			}
		}
	}

	// ---- Bombs
	const bombs = (await getCollection('dndBombs')).sort((a, b) => a.data.name.localeCompare(b.data.name));
	problems.push(
		...findDuplicates(
			bombs.map((b) => ({ name: b.data.name, where: b.filePath ?? b.id })),
			'bomb',
			'Every bomb gets its own entry on the Bombs page.',
		),
	);

	failOnProblems('the D&D weapons', problems);
	return { groups, weapons, properties, bombs, propertyByKey, weaponByName };
}

/** The properties to explain on a weapon's page, in the order they appear on the weapon. */
export function propertyUses(weapon: Weapon, data: DndData): PropertyUse[] {
	const uses: PropertyUse[] = [];
	const add = (tag: Tag, from?: string) => {
		const property = data.propertyByKey.get(tag.key);
		if (!property) return;
		const existing = uses.find((u) => u.property === property);
		if (existing) existing.tags.push(tag);
		else uses.push({ property, tags: [tag], from });
	};
	for (const tag of weapon.properties) add(tag);
	for (const tag of weapon.table.grants) add(tag, weapon.table.heading);
	for (const tag of weapon.group.grants) add(tag, weapon.group.name);
	// Related entries go right after the property that mentions them.
	for (let i = 0; i < uses.length; i++) {
		for (const r of uses[i].property.related) {
			const property = data.propertyByKey.get(slugify(r));
			if (property && !uses.some((u) => u.property === property)) {
				uses.splice(i + 1, 0, { property, tags: [], via: uses[i].property.name });
			}
		}
	}
	return uses;
}

/** Ranged groups whose weapons fire ammunition, per the brew's Ranged Weapons intro. */
export function firesAmmunition(weapon: Weapon): boolean {
	if (['bows', 'crossbows', 'firearms', 'other-ranged'].includes(weapon.group.id)) return true;
	return weapon.properties.some((t) => t.key === 'pellets');
}

export function tierLabel(weapon: Pick<Weapon, 'tier' | 'group' | 'table'>): string {
	if (weapon.group.type === 'Switch') return 'Exotic switch weapon';
	const kind = weapon.group.type === 'Ranged' ? 'ranged' : 'melee';
	if (weapon.group.id === 'firearms') return `Exotic ${weapon.table.heading.replace(/s$/, '').toLowerCase()}`;
	if (weapon.group.id === 'unarmed') return 'Unarmed gear';
	return weapon.tier ? `${weapon.tier} ${kind} weapon` : `${kind[0].toUpperCase()}${kind.slice(1)} weapon`;
}
