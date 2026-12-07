// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import { satteri } from '@astrojs/markdown-satteri';
import { baseLinks } from './src/lib/base-links.mjs';

// On your computer these are empty, so the site runs at http://localhost:4321/.
// The GitHub Pages workflow (.github/workflows/deploy.yml) fills them in with your
// GitHub address, so nothing here needs your username.
const site = process.env.SITE_URL || undefined;
const base = process.env.SITE_BASE || '/';

export default defineConfig({
	site,
	base,
	markdown: {
		// Lets you write links like /dnd/weapons/properties/#reach in any Markdown file.
		processor: satteri({ hastPlugins: [baseLinks(base)] }),
	},
	integrations: [
		starlight({
			title: 'Akkadia Brew',
			description: 'House rules for every table we run: D&D 5e, Cyberpunk and Final Fantasy RPG.',
			favicon: '/favicon.svg',
			customCss: [
				'@fontsource-variable/inter/wght.css',
				'@fontsource/archivo-black/400.css',
				'@fontsource/chakra-petch/500.css',
				'@fontsource/chakra-petch/700.css',
				'@fontsource-variable/cinzel/wght.css',
				'@fontsource-variable/crimson-pro/wght.css',
				'@fontsource-variable/crimson-pro/wght-italic.css',
				'@fontsource/marcellus/400.css',
				'@fontsource-variable/nunito/wght.css',
				'@fontsource/jetbrains-mono/500.css',
				'./src/styles/theme.css',
			],
			components: {
				ThemeProvider: './src/components/overrides/ThemeProvider.astro',
				ThemeSelect: './src/components/overrides/ThemeSelect.astro',
				Hero: './src/components/overrides/Hero.astro',
				Footer: './src/components/overrides/Footer.astro',
			},
			routeMiddleware: './src/route-middleware.ts',
			tableOfContents: { minHeadingLevel: 2, maxHeadingLevel: 3 },
			// Each top-level group is one game. A page only shows the sidebar of its own game.
			// Weapon group pages (Axes, Blades...) automatically list every weapon in them.
			sidebar: [
				{
					label: 'D&D 5e',
					items: [
						{ label: 'Overview', slug: 'dnd' },
						{
							label: 'Weapons',
							items: [
								{ label: 'Weapons overview', slug: 'dnd/weapons' },
								{ label: 'All weapons', slug: 'dnd/weapons/all' },
								{
									label: 'Melee weapons',
									items: [
										'dnd/weapons/axes',
										'dnd/weapons/blades',
										'dnd/weapons/bludgeoning',
										'dnd/weapons/flexible',
										'dnd/weapons/polearms',
										'dnd/weapons/other-melee',
										'dnd/weapons/unarmed',
									],
								},
								{
									label: 'Ranged weapons',
									items: [
										'dnd/weapons/bows',
										'dnd/weapons/crossbows',
										'dnd/weapons/firearms',
										'dnd/weapons/thrown',
										'dnd/weapons/other-ranged',
									],
								},
								{
									label: 'Gear and rules',
									items: [
										'dnd/weapons/switch',
										'dnd/weapons/ammunition',
										'dnd/weapons/bombs',
										'dnd/weapons/properties',
									],
								},
							],
						},
						{
							label: 'Coming later',
							items: [
								{ label: 'Classes', link: '/dnd/#coming-later', attrs: { class: 'soon' } },
								{ label: 'Subclasses', link: '/dnd/#coming-later', attrs: { class: 'soon' } },
								{ label: 'Races', link: '/dnd/#coming-later', attrs: { class: 'soon' } },
								{ label: 'Feats', link: '/dnd/#coming-later', attrs: { class: 'soon' } },
								{ label: 'Spells', link: '/dnd/#coming-later', attrs: { class: 'soon' } },
								{ label: 'Armor and shields', link: '/dnd/#coming-later', attrs: { class: 'soon' } },
								{ label: 'Items', link: '/dnd/#coming-later', attrs: { class: 'soon' } },
								{ label: 'Combat options', link: '/dnd/#coming-later', attrs: { class: 'soon' } },
							],
						},
					],
				},
				{
					label: 'Cyberpunk',
					items: [
						{ label: 'Overview', slug: 'cyberpunk' },
						{
							label: 'Coming later',
							items: [
								{ label: 'Martial arts', link: '/cyberpunk/#coming-later', attrs: { class: 'soon' } },
								{ label: 'Neuralware', link: '/cyberpunk/#coming-later', attrs: { class: 'soon' } },
								{ label: 'Weapons', link: '/cyberpunk/#coming-later', attrs: { class: 'soon' } },
								{ label: 'Armor', link: '/cyberpunk/#coming-later', attrs: { class: 'soon' } },
								{ label: 'Netrunning', link: '/cyberpunk/#coming-later', attrs: { class: 'soon' } },
							],
						},
					],
				},
				{
					label: 'Final Fantasy RPG',
					items: [
						{ label: 'Overview', slug: 'ffrpg' },
						{
							label: 'Coming later',
							items: [
								{ label: 'Jobs', link: '/ffrpg/#coming-later', attrs: { class: 'soon' } },
								{ label: 'Abilities', link: '/ffrpg/#coming-later', attrs: { class: 'soon' } },
								{ label: 'Equipment', link: '/ffrpg/#coming-later', attrs: { class: 'soon' } },
								{ label: 'Bestiary', link: '/ffrpg/#coming-later', attrs: { class: 'soon' } },
							],
						},
					],
				},
			],
		}),
	],
});
