const BASE = import.meta.env.BASE_URL.replace(/\/+$/, '');

/** Turns a site path like "dnd/weapons/" into a link that works locally and on GitHub Pages. */
export function withBase(path: string): string {
	const clean = path.replace(/^\/+/, '');
	return `${BASE}/${clean}`;
}

/** The part of a URL path after the base, without a leading slash: "dnd/weapons/axes/". */
export function stripBase(pathname: string): string {
	let p = pathname;
	if (BASE && (p === BASE || p.startsWith(BASE + '/'))) p = p.slice(BASE.length);
	return p.replace(/^\/+/, '');
}

/** Makes paths comparable: always one leading and one trailing slash, no hash. */
export function normalizePath(href: string): string {
	const p = href.split('#')[0].split('?')[0];
	return ('/' + p.replace(/^\/+/, '')).replace(/\/*$/, '/');
}
