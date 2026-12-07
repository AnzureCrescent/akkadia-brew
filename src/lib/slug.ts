/**
 * "Sword, bastard" -> "sword-bastard", "Jäger rifle" -> "jager-rifle".
 * Two names with the same slug count as the same name in the duplicate check.
 */
export function slugify(text: string): string {
	return text
		.normalize('NFKD')
		.replace(/[̀-ͯ]/g, '')
		.toLowerCase()
		.replace(/['’]/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
}
