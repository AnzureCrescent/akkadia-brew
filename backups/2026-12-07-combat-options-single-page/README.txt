Backup of the Combat Options page as it was on 2026-12-07, before it was split into
Standard Actions + Combat Options and turned into one file per option with a finder table.

What's here
  screenshot-desktop.jpg / screenshot-phone.jpg   How the page looked.
  files/                                          The site files as they were, in the same folders
                                                  as in the real project.

How to go back to this version
  1. Copy everything inside files/ over the project folder (same paths), replacing the files.
  2. Delete these, which the new version added:
       src/content/docs/dnd/standard-actions.mdx
       src/content/dnd/combat-options/   (the whole folder)
       src/components/dnd/CombatOptionFinder.astro
       src/components/dnd/CombatOptionList.astro
       src/components/dnd/WeaponCombatOptions.astro
       src/lib/dnd/combat.ts
  3. Undo the small additions in src/content.config.ts (the dndCombatOptions collection),
     src/route-middleware.ts and src/pages/dnd/weapons/[group]/[weapon].astro,
     or put the old files back by hand.

Nothing in this backups folder is part of the website: the site is only built from src/ and public/.
