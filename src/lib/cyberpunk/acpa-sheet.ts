/**
 * The ACPA sheet, like the pdf ACPA sheet (the trooper one): red lines, black headings, white and pale rows. It returns HTML, so
 * the catalogue (at build time) and the planner (in the browser) draw the same sheet. CSS: .ab-dsheet and .ab-asheet,
 * theme.css sections 26 and 27.
 */
export interface SheetWeapon {
	name: string;
	/** Left arm, Right arm, Held, or — for Brawling. */
	where: string;
	skill: string;
	damage: string;
	rof: string | number;
	ammo: string;
	quality: string;
}
export interface Sheet {
	name: string;
	frame: string;
	shell: string;
	encumbrance: string;
	move: string | number;
	body: number;
	brawling: string;
	sdp: number;
	sp: number;
	/** In hours. */
	battery: number;
	/** In hours, or a word; 0 if it has none. */
	support: number | string;
	height?: string | 0;
	weight?: string | 0;
	plugs: number;
	sensory: { eyes: string[]; ears: string[]; used: number; slots: number };
	arms: { name: string; used: number; slots: number; items: string[] }[];
	upgrades: { name: string; text: string }[];
	weapons: SheetWeapon[];
}

const esc = (s: string | number) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const bar = (s: string) => `<p class="ab-dsheet__bar">${s}</p>`;
const facts = (list: [string, string | number][]) =>
	`<dl class="ab-dsheet__row" style="--n: ${list.length}">` +
	list.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('') +
	'</dl>';
const table = (heads: string[], rows: string[][], kind = '') =>
	`<table class="${kind}"><thead><tr>${heads.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>` +
	rows.map((r) => `<tr>${r.map((c, i) => `<td data-l="${heads[i]}">${c}</td>`).join('')}</tr>`).join('') +
	'</tbody></table>';
/** Lists side by side, one per column, with empty rows to write in. */
const columns = (heads: string[], lists: string[][], least: number) => {
	const n = Math.max(least, ...lists.map((l) => l.length));
	return table(heads, Array.from({ length: n }, (_, i) => lists.map((l) => (l[i] ? esc(l[i]) : '&nbsp;'))), 'ab-asheet__lists');
};
const blank = (rows: number, cells: number) => Array.from({ length: rows }, () => Array.from({ length: cells }, () => '&nbsp;'));

export function acpaSheet(s: Sheet): string {
	return (
		`<div class="ab-dsheet ab-asheet${s.upgrades.length + s.weapons.length > 14 ? ' ab-asheet--long' : ''}" data-ab-sheet>` +
		`<p class="ab-dsheet__bar ab-asheet__name">${esc(s.name)}</p>` +
		facts([['Frame', s.frame], ['Shell', s.shell], ['Encumbrance', s.encumbrance], ['MOVE', s.move], ['BODY', s.body], ['Brawling', s.brawling]]) +
		facts([
			['SDP', s.sdp],
			['SP', s.sp],
			['Battery', `${s.battery} hours`],
			...(s.support ? ([['Life Support', typeof s.support === 'number' ? `${s.support} hours` : s.support]] as [string, string][]) : []),
			['Interface Plugs', s.plugs],
			...(s.height ? ([['Height', s.height]] as [string, string][]) : []),
			...(s.weight ? ([['Weight', s.weight]] as [string, string][]) : []),
		]) +
		bar(`Sensory Suite: ${s.sensory.used} / ${s.sensory.slots}`) +
		columns(['Cybereye Options', 'Cyberaudio Options'], [s.sensory.eyes, s.sensory.ears], 3) +
		bar('Arms') +
		columns(s.arms.map((a) => `${a.name}: ${a.used} / ${a.slots}`), s.arms.map((a) => a.items), 3) +
		bar('Upgrades') +
		table(['Name', 'Description'], s.upgrades.length ? s.upgrades.map((u) => [esc(u.name), esc(u.text)]) : blank(2, 2), 'ab-asheet__ups') +
		bar('Weapons') +
		table(['Name / Type', 'Where', 'Skill', 'Damage', 'Rate of Fire', 'Ammo', 'Quality'], s.weapons.map((w) => [w.name, w.where, w.skill, w.damage, w.rof, w.ammo, w.quality].map((c) => (c === '' ? '&nbsp;' : esc(c)))), 'ab-asheet__guns') +
		`<div class="ab-asheet__play">${bar('Critical Injuries')}${table(['Injury', 'Effect', 'Quick Fix'], blank(3, 3).map((r) => [r[0], r[1], '<i class="ab-asheet__box"></i>']), 'ab-asheet__ups')}</div>` +
		'</div>'
	);
}

/** Prints only this sheet: a copy goes at the end of the page, and the print styles hide everything else. */
export function printSheet(sheet: Element) {
	document.querySelector('.ab-print-root')?.remove();
	const root = document.createElement('div');
	root.className = 'ab-print-root sl-markdown-content';
	root.append(sheet.cloneNode(true));
	document.body.append(root);
	document.documentElement.toggleAttribute('data-ab-print', true);
	window.addEventListener(
		'afterprint',
		() => {
			root.remove();
			document.documentElement.removeAttribute('data-ab-print');
		},
		{ once: true },
	);
	window.print();
}
