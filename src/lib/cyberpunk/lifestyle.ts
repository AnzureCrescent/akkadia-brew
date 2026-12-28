/**
 * The four Lifestyles, from the catalog's Lifestyle & Housing. /cyberpunk/lifestyle/ shows them
 * (Lifestyles.astro) and the cyberpets read what a month of theirs costs (cyberpets.ts). Nothing here
 * imports Astro.
 */
export interface Lifestyle {
	name: string;
	/** Eurobucks a month. */
	cost: number;
	/** What the month does to your Humanity, as the table writes it: HL is a loss and HG a gain. null where it says N/A. */
	humanity: string | null;
	/** What the payment buys, in the four lines of its breakdown. */
	eat: string;
	communication: string;
	entertainment: string;
	transportation: string;
}

export const LIFESTYLES: Lifestyle[] = [
	{
		name: 'Kibble',
		cost: 100,
		humanity: '1d6 HL',
		eat: 'Two meals of Kibble per day.',
		communication: 'You have an account for your Agent. It lets you access the Data Pool, make calls, and send texts.',
		entertainment: 'Once per month you can enjoy an entertainment option worth 20eb (Everyday).',
		transportation:
			'You’ve got a public transport pass to use the bus and subway. Once per month you can catch a taxi as long as it is to and from an area with a Moderate, Corporate, or Executive Threat Level.',
	},
	{
		name: 'Generic Prepak',
		cost: 300,
		humanity: null,
		eat: 'One meal of Kibble and two meals of Generic Prepak per day.',
		communication:
			'You have an account for your Agent. It lets you access the Data Pool, make calls, and send texts. You can afford to send a text-based message to someone in another city once per week.',
		entertainment: 'Once per week you can enjoy an entertainment option worth 20eb (Everyday).',
		transportation:
			'You’ve got a public transport pass to use the bus and subway. Once per week you can catch a taxi so long as it is to and from an area with a Moderate, Corporate, or Executive Threat Level.',
	},
	{
		name: 'Good Prepak',
		cost: 600,
		humanity: '1d6 HG',
		eat: 'One meal of Generic Prepak and two meals of Good Prepak per day.',
		communication:
			'You have an account for your Agent. It lets you access the Data Pool, make calls, and send texts. You can afford to send a text-based message to someone in another city once per day. You can afford to make a 10-minute voice call to someone in another city once per week.',
		entertainment: 'Once per day you can enjoy an entertainment option worth 20eb (Everyday). Once per month you can enjoy an entertainment option worth 100eb (Premium).',
		transportation:
			'You’ve got a public transport pass to use the bus and subway. Once per day you can catch a taxi as long as it is to and from an area with a Moderate, Corporate, or Executive Threat Level. Once per month you can rent a compact groundcar (see CP:R page 190) for 24 hours.',
	},
	{
		name: 'Fresh Food',
		cost: 1500,
		humanity: '2d6 HG',
		eat: 'One meal of Good Prepak and two meals of Fresh Food per day.',
		communication:
			'You have an account for your Agent. It lets you access the Data Pool, make calls, and send texts. You can afford to send a text-based message to someone in another city whenever you like. You can afford to make a 10-minute voice call to someone in another city once per day. You can afford to make a 10-minute video call to someone in another city once per week.',
		entertainment:
			'Once per day you can enjoy an entertainment option worth 50eb (Costly). Once per week you can enjoy an entertainment option worth 100eb (Premium). Once per month you can enjoy an entertainment option worth 500eb (Expensive).',
		transportation:
			'You’ve got a public transport pass to use the bus and subway. Once per day you can catch a taxi to or from any area within the city. Once per week you can rent a compact groundcar (see CP:R page 190) for 24 hours.',
	},
];

/** What a month of a Lifestyle costs, by its name. */
export function lifestyleCost(name: string): number {
	const found = LIFESTYLES.find((l) => l.name === name);
	if (!found) throw new Error(`"${name}" isn't a Lifestyle in src/lib/cyberpunk/lifestyle.ts.`);
	return found.cost;
}
