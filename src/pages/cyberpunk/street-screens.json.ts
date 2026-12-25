/** /cyberpunk/street-screens.json: the fake ads, which the browser reads to pick this visit's (StreetScreens.astro). */
import { getScreens } from '../../lib/cyberpunk/street-screens';

export async function GET() {
	return new Response(JSON.stringify(await getScreens()), { headers: { 'Content-Type': 'application/json' } });
}
