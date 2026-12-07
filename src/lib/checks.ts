import { slugify } from './slug';

export interface Named {
	/** The name as written. */
	name: string;
	/** Where it was written, shown in the error: "src/content/dnd/weapons/axes.yaml (Martial Axes)". */
	where: string;
}

/**
 * The duplicate-name check. Names that only differ in capitals, accents or punctuation
 * ("Sword, Bastard" and "sword bastard") count as the same, because they would get the same
 * page address. Returns one message per clash.
 */
export function findDuplicates(items: Named[], kind: string, why: string): string[] {
	const seen = new Map<string, Named[]>();
	for (const item of items) {
		const key = slugify(item.name);
		seen.set(key, [...(seen.get(key) ?? []), item]);
	}
	const problems: string[] = [];
	for (const clash of seen.values()) {
		if (clash.length < 2) continue;
		const names = [...new Set(clash.map((c) => `"${c.name}"`))].join(' / ');
		problems.push(
			`Duplicate ${kind} name: ${names} appears ${clash.length} times:\n` +
				clash.map((c) => `      - ${c.where}`).join('\n') +
				`\n    ${why} Rename or remove one of them.`,
		);
	}
	return problems;
}

/** Stops the build (or shows the error screen in `npm run dev`) with a readable list of problems. */
export function failOnProblems(area: string, problems: string[]): void {
	if (problems.length === 0) return;
	const list = problems.map((p) => `  • ${p}`).join('\n\n');
	const error = new Error(
		`Akkadia Brew found ${problems.length === 1 ? 'a problem' : `${problems.length} problems`} in ${area}:\n\n${list}\n`,
	);
	error.name = 'ContentCheckError';
	// Hide the stack trace: the message already says which file to fix.
	error.stack = `${error.name}: ${error.message}`;
	throw error;
}
