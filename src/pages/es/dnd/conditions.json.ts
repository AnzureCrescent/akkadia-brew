/** /es/dnd/conditions.json: the conditions in Spanish, for the popup (see src/pages/dnd/conditions.json.ts). */
import { getConditions } from '../../../lib/dnd/conditions';
import { conditionEs } from '../../../lib/es';
import { withBase } from '../../../lib/url';

export async function GET() {
	const out: Record<string, { name: string; group: string; html: string }> = {};
	for (const c of await getConditions()) {
		const es = await conditionEs(c.anchor);
		const html = (es ?? c.entry).rendered?.html ?? '';
		out[c.anchor] = {
			name: es?.data.name ?? c.name,
			group: c.group,
			html: html.replaceAll(`href="${withBase('dnd/combat-options/')}`, `href="${withBase('es/dnd/combat-options/')}`),
		};
	}
	return new Response(JSON.stringify(out), { headers: { 'Content-Type': 'application/json' } });
}
