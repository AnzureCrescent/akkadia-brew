import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Makes the finished site smaller. Astro marks every piece of HTML it styles with a long tag, like
 * data-astro-cid-rmhv4bp6="", and the side menu repeats them hundreds of times on every page. After the build, this
 * shortens each one to its first four letters (s-rmhv), the same way in the pages, the styles and the scripts, so
 * everything looks and works the same. It only touches the finished site (dist), never the files you edit.
 */
const TAG = /data-astro-cid-([a-z0-9]{8})(?:=\\?"\\?")?/g;

/** @returns {import('astro').AstroIntegration} */
export const shortTags = () => ({
	name: 'short-tags',
	hooks: {
		'astro:build:done': async ({ dir, logger }) => {
			const root = fileURLToPath(dir);
			const files = (await readdir(root, { recursive: true })).filter((f) => /\.(html|css|js)$/.test(f) && !/^pagefind[\\/]/.test(f));
			/** @type {Map<string, string>} */
			const used = new Map();
			let saved = 0;
			for (const file of files) {
				const path = join(root, file);
				const before = await readFile(path, 'utf8');
				const after = before.replace(TAG, (_, id) => {
					const short = `s-${id.slice(0, 4)}`;
					// Two different tags must never end up with the same short name.
					if ((used.get(short) ?? id) !== id) throw new Error(`short-tags: ${id} and ${used.get(short)} both shorten to ${short}. Use more letters in src/lib/short-tags.mjs.`);
					used.set(short, id);
					return short;
				});
				if (after === before) continue;
				saved += before.length - after.length;
				await writeFile(path, after);
			}
			logger.info(`${used.size} style tags shortened, ${Math.round(saved / 1e6)} MB saved.`);
		},
	},
});
