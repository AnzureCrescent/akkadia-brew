/**
 * Marks the Spanish pages as up to date with the English ones.
 *   node scripts/es-sources.mjs          lists the English files that changed since they were translated
 *   node scripts/es-sources.mjs --done   run after updating the Spanish: saves the English files as they are now
 * The list is src/content/es-sources.json. Until it's updated, a Spanish page whose English changed
 * shows a line saying so (src/lib/es.ts).
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

const LIST = 'src/content/es-sources.json';
const md = (dir) => readdirSync(dir, { recursive: true }).map((f) => String(f).replace(/\\/g, '/')).filter((f) => /\.mdx?$/.test(f));
const files = [
	...md('src/content/docs/es').map((f) => `content/docs/${f}`),
	...md('src/content/es').map((f) => `content/${f}`),
	'components/dnd/BreathWeaponTable.astro',
].sort();
const now = {};
for (const f of files) {
	if (!existsSync(`src/${f}`)) console.log(`There is no English src/${f} for its Spanish copy.`);
	else now[f] = createHash('sha1').update(readFileSync(`src/${f}`, 'utf8').replace(/\r/g, '')).digest('hex').slice(0, 12);
}
if (process.argv.includes('--done')) {
	writeFileSync(LIST, JSON.stringify(now, null, '\t') + '\n');
	console.log(`Saved ${Object.keys(now).length} files.`);
} else {
	const old = existsSync(LIST) ? JSON.parse(readFileSync(LIST, 'utf8')) : {};
	const changed = Object.keys(now).filter((f) => now[f] !== old[f]);
	console.log(changed.length ? `Changed since translated:\n  ${changed.join('\n  ')}` : 'The Spanish is up to date.');
}
