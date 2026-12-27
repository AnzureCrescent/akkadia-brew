/**
 * The groups of the vehicles, as the anchors of their headings in src/content/docs/cyberpunk/vehicles/, which set their
 * order. Nothing here imports Astro, so content.config.ts can use it.
 */
export const VEHICLE_KINDS = [
	// air.mdx
	'aerodynes',
	'helicopters-and-gyrocopters',
	'aerozeps-and-jetpacks',
	// land.mdx
	'compact-groundcars',
	'high-performance-and-super-groundcars',
	'bikes',
	'bicycles',
	'hoverboards-and-cyberhorses',
	// sea.mdx
	'boats-and-jetskis',
] as const;
export type VehicleKind = (typeof VEHICLE_KINDS)[number];
