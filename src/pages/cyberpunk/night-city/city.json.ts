/** Everything the Night City map shows. Akkadia Secret Brew's map reads this file too, so don't rename it. */
import { getCity } from '../../../lib/cyberpunk/city';

export async function GET() {
	return new Response(JSON.stringify(await getCity()), { headers: { 'Content-Type': 'application/json' } });
}
