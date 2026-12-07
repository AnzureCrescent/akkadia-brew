import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { file, glob } from 'astro/loaders';
import { docsLoader } from '@astrojs/starlight/loaders';
import { docsSchema } from '@astrojs/starlight/schema';
import { parse } from 'yaml';

const text = z.string().trim().min(1);
// A cell can be written as a dash (—) to mean "none", just like in the brew.
const cell = z.union([z.string(), z.number()]).transform((v) => String(v).trim());

/** One weapon row. Unknown field names are an error, so typos get caught. */
const weapon = z.strictObject({
	name: text,
	title: text.optional(),
	cost: cell,
	damage: cell.optional(),
	weight: cell,
	range: cell.optional(),
	properties: cell.optional(),
	form_1: text.optional(),
	form_2: text.optional(),
});

/** One file in src/content/dnd/weapons/: a weapon group such as Axes. */
const weaponGroup = z.strictObject({
	name: text,
	type: z.enum(['Melee', 'Ranged', 'Switch']),
	order: z.number(),
	grants: text.optional(),
	tables: z
		.array(
			z.strictObject({
				heading: text,
				tier: z.enum(['Simple', 'Martial', 'Exotic']).optional(),
				grants: text.optional(),
				weapons: z.array(weapon).min(1),
			}),
		)
		.min(1),
});

export const collections = {
	docs: defineCollection({ loader: docsLoader(), schema: docsSchema() }),

	dndWeapons: defineCollection({
		loader: glob({ pattern: '*.{yaml,yml}', base: './src/content/dnd/weapons' }),
		schema: weaponGroup,
	}),

	dndProperties: defineCollection({
		loader: glob({ pattern: '*.md', base: './src/content/dnd/properties' }),
		schema: z.strictObject({
			name: text,
			/** For "(Special, Attack Action)" properties: what using it costs. */
			special: text.optional(),
			/** Extra names this entry answers to, e.g. Two-handed and Versatile. */
			covers: z.array(text).optional(),
			/** Entries to show right after this one on weapon pages. */
			related: z.array(text).optional(),
			/** Shield-only properties (no weapon uses them yet). */
			shield: z.boolean().optional(),
		}),
	}),

	dndBombs: defineCollection({
		loader: glob({ pattern: '*.md', base: './src/content/dnd/bombs' }),
		schema: z.strictObject({ name: text, cost: cell, damage: cell, save: cell }),
	}),

	/** src/content/dnd/classes.yaml: the class list on /dnd/classes/. */
	dndClasses: defineCollection({
		loader: file('./src/content/dnd/classes.yaml', {
			parser: (raw) =>
				(parse(raw) ?? []).map((entry: Record<string, unknown>, i: number) => ({ id: String(i), ...entry })),
		}),
		// strictObject so a misspelled field name stops the build (id is added by the parser above).
		schema: z.strictObject({
			id: z.string(),
			name: text,
			role: z.enum(['Martial', 'Half Caster', 'Full Caster']),
			summary: text,
		}),
	}),

	updates: defineCollection({
		loader: file('./src/content/updates.yaml', {
			parser: (raw) =>
				(parse(raw) ?? []).map((entry: Record<string, unknown>, i: number) => ({ id: String(i), ...entry })),
		}),
		schema: z.object({
			date: z.coerce.date(),
			system: z.enum(['dnd', 'cyberpunk', 'ffrpg']),
			title: text,
			note: text,
			link: text,
		}),
	}),
};
