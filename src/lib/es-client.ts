/** For scripts on pages that also have a Spanish side (/es/dnd/). The page's language is on <html lang>. */
export const spanish = document.documentElement.lang === 'es';
/** t('shown', 'mostradas') */
export const t = (english: string, es: string) => (spanish ? es : english);

/** Without accents, for matching what's typed: "poción" and "pocion". */
export const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').toLowerCase();
/** Phones type curly apostrophes and computers straight ones: both become straight. */
const straight = (s: string) => s.replace(/[‘’]/g, "'");
/** The words typed in a search box, to look for in the rows searchable() got ready. */
export const typedWords = (s: string) => straight(s).toLowerCase().split(/\s+/).filter(Boolean);
/** Gets rows ready for a search box. On the Spanish side it finds them by their Spanish text too, with or without accents. */
export function searchable(rows: HTMLElement[]) {
	for (const r of rows) {
		const text = r.dataset.text ?? '';
		r.dataset.text = straight(spanish ? `${text} ${r.textContent!.replace(/\s+/g, ' ').toLowerCase()} ${plain(r.textContent!)}` : text);
	}
}
/** A weapon's dice as forge-fit.ts writes them: "1d10 (versatile 1d12 or 2d6)". */
export const diceText = (s: string) => t(s, s.replace(/versatile/g, 'versátil').replace(/ or /g, ' o '));
