/**
 * Keeps a player in Spanish: on a page under /es/, every link to a D&D page that has a Spanish
 * address goes there. Links can then be written the same way (/dnd/feats/) in both languages.
 * Links with an hreflang (the language button) are left alone.
 */
import { defineMiddleware } from 'astro:middleware';
import { isEs, spanishAddresses } from './lib/es';
import { withBase } from './lib/url';

export const onRequest = defineMiddleware(async (context, next) => {
	const response = await next();
	if (!isEs(context.url.pathname) || !response.headers.get('content-type')?.includes('text/html')) return response;
	const known = await spanishAddresses();
	const base = withBase('');
	const html = (await response.text()).replace(/<a\s[^>]*>/g, (tag) =>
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
