/**
 * Keeps a player in Spanish: on a page under /es/, every link to a D&D page that has a Spanish
 * address goes there. Links can then be written the same way (/dnd/feats/) in both languages.
 * Links with an hreflang (the language button) are left alone.
 * On a translated page, it also puts the text of the tables into Spanish (src/lib/es-tables.mjs).
 */
import { defineMiddleware } from 'astro:middleware';
import { isEs, spanishAddresses, tableWords } from './lib/es';
import { lookUp, mapPhrases, nameOf } from './lib/es-tables.mjs';
import { withBase } from './lib/url';

export const onRequest = defineMiddleware(async (context, next) => {
	const response = await next();
	if (!isEs(context.url.pathname) || !response.headers.get('content-type')?.includes('text/html')) return response;
	const known = await spanishAddresses();
	const base = withBase('');
	let page = await response.text();
	if (!context.locals.starlightRoute.isFallback) {
		const words = tableWords();
		const put = (html: string) =>
			mapPhrases(html, (phrase: string, isName?: boolean, kind?: string) => (isName || kind ? nameOf(words, phrase, kind) : lookUp(words, phrase)));
		page = page.replace(/<main[\s\S]*<\/main>/, put);
	}
	// The sidebar and "On this page" show names too: the classes, the weapons, the feats.
	const names = tableWords();
	page = page.replace(/<nav (?:class="sidebar|aria-labelledby="starlight__on-this-page)[\s\S]*?<\/nav>/g, (nav) => mapPhrases(nav, (phrase: string) => nameOf(names, phrase)));
	// The planners write their links from data in the page, so the addresses in it go to Spanish too.
	page = page.replace(/<script[^>]*type="application\/json"[^>]*>[\s\S]*?<\/script>/g, (data) =>
		data.replace(/(["'])([^"'#?\\\s]*)/g, (all, quote, href) => {
			if (!href.startsWith(`${base}dnd/`)) return all;
			const to = href.slice(base.length);
			return known.has(to.replace(/\/$/, '')) ? `${quote}${base}es/${to}` : all;
		}),
	);
	const html = page.replace(/<a\s[^>]*>/g, (tag) =>
		/\shreflang=/.test(tag)
			? tag
			: tag.replace(/(\shref=")([^"#?]*)/, (all, start, href) => {
					if (!href.startsWith(`${base}dnd`)) return all;
					const page = href.slice(base.length);
					return known.has(page.replace(/\/$/, '')) ? `${start}${base}es/${page}` : all;
				}),
	);
	return new Response(html, { status: response.status, headers: response.headers });
});
