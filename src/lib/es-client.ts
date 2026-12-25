/** For scripts on pages that also have a Spanish side (/es/dnd/). The page's language is on <html lang>. */
export const spanish = document.documentElement.lang === 'es';
/** t('shown', 'mostradas') */
export const t = (english: string, es: string) => (spanish ? es : english);

/** Without accents, for matching what's typed: "poción" and "pocion". */
export const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').toLowerCase();
/** On the Spanish side, lets a search box find a row by its Spanish text too, with or without accents. */
export function searchable(rows: HTMLElement[]) {
	if (!spanish) return;
	for (const r of rows) r.dataset.text = `${r.dataset.text ?? ''} ${r.textContent!.replace(/\s+/g, ' ').toLowerCase()} ${plain(r.textContent!)}`;
}
