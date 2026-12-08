/**
 * /dnd/conditions.json: every condition's name and rules as HTML, for the popup that opens when a
 * condition's name is tapped (ConditionPopup.astro). Built from src/content/dnd/conditions/.
 */
import { getConditions } from '../../lib/dnd/conditions';

export async function GET() {
	const out: Record<string, { name: string; group: string; html: string }> = {};
	for (const c of await getConditions()) {
		out[c.anchor] = { name: c.name, group: c.group, html: c.entry.rendered?.html ?? '' };
	}
	return new Response(JSON.stringify(out), { headers: { 'Content-Type': 'application/json' } });
}
