# Akkadia Brew

House rules for our tables: D&D 5e (the Torre de Akkadia), Cyberpunk and Final Fantasy RPG.
Built with [Astro Starlight](https://starlight.astro.build) and published on GitHub Pages.

## Run it on your computer

You need Node.js 22.23.4 or newer (`node -v` shows your version).

```
npm install      # once, and again after the packages change
npm run dev      # opens a live preview at http://localhost:4321
```

The preview updates as you save files. Search only works in a real build: `npm run build`, then `npm run preview`.

## Where things live

| What | Where |
| --- | --- |
| Pages you write (overviews, rules text) | `src/content/docs/` (one `.mdx` file per page) |
| D&D weapons, one file per group | `src/content/dnd/weapons/*.yaml` |
| D&D weapon properties, one file each | `src/content/dnd/properties/*.md` |
| D&D bombs, one file each | `src/content/dnd/bombs/*.md` |
| D&D class list | `src/content/dnd/classes.yaml` |
| "Latest updates" on the landing page | `src/content/updates.yaml` |
| Sidebar order, and "soon" entries | `astro.config.mjs` |
| Line under each game on the landing tiles | `src/lib/systems.ts` |
| Colours and fonts for each game | `src/styles/theme.css` (section 1) |
| Tile photos for the landing page | `src/assets/tiles/` |

## Add a weapon

Open its group, for example `src/content/dnd/weapons/axes.yaml`, find the right table and copy an existing weapon:

```yaml
      - name: Bearded axe
        cost: 12 gp
        damage: 1d8 slashing
        weight: 4 lb.
        properties: Hooked, sweeping, versatile (1d10)
```

- Indentation matters: line the new weapon up with the others (spaces, not tabs).
- Write `—` for "none", like the brew tables (for example `damage: —`).
- Ranged weapons also get `range: 80/320`.
- `title:` is optional. It changes the page title only, for example the crossbows are listed as
  "Light, double" but their page is called "Crossbow, light, double".
- Switch weapons use `form_1:` and `form_2:` instead of damage and properties.

The weapon gets its own page, a row in its group's table, a line in the sidebar and a row in All weapons automatically.

## Add a section that's coming later

A section that isn't on the site yet shows twice: as a greyed "soon" entry in the sidebar
(`soon('Armor', '/dnd/#equipment')` in `astro.config.mjs`) and as a dashed "Coming later" card on the
game's overview page (a card with only a `title` in its `SectionCards`). When the section is written,
swap both for real links. The D&D sections follow the Torre de Akkadia compendium: House Rules,
Character Options, Equipment, Upgrades.

## Add a property or a bomb

Make a new file in `src/content/dnd/properties/` (or `bombs/`), copying an existing one. The part between the `---` lines is the name and details; below it is the rules text in Markdown.

## The checks

Every time the site is built (or while `npm run dev` is running), it checks the D&D content and stops with a message naming the file to fix if:

- two weapons, properties, bombs or groups have the same name (capitals, accents and punctuation don't count, so "Sword, Bastard" and "sword bastard" clash),
- a weapon lists a property that doesn't exist (usually a typo),
- a switch weapon names a form that isn't a weapon,
- two classes in `classes.yaml` have the same name,
- a field name is misspelled (for example `propeties:`).

On GitHub the same checks run before publishing, so a mistake never reaches the live site: it keeps the last good version.

## Links in Markdown

Link to other pages starting with `/`, for example `[Reach](/dnd/weapons/properties/#reach)`. The site adds the GitHub Pages address in front automatically.

## Publish

Commit and push to `main` (in GitHub Desktop: **Commit to main**, then **Push origin**). The workflow in `.github/workflows/deploy.yml` builds and publishes the site in a minute or two. You can watch it in the **Actions** tab on GitHub.
