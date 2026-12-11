# Creep Compendium: a Dota 2 jungle map trainer

A Google Earth–style map for learning every neutral camp in Dota 2 and what can spawn there under the 7.42 home-jungle rules.

- **Explore:** pan and zoom the map, which always stays north-up like the game. Click a camp icon to see its spawn pool, and click it again to close. You can also start a guided tour.
- **Select several camps:** hold Shift and drag a box over the map, or turn on the ⬚ button and drag (handy on touch screens). A panel lists every camp type and creep that can spawn in the selected camps, how many of them each can appear in, and a button to light those creeps up in the Creeps panel. Esc, the ✕ button or a click on empty ground clears the selection.
- **Creeps panel:** search by creep name (for example Hellbear Smasher or Alpha Wolf), and pick one or more. Every camp where they can spawn lights up and the rest fade.
- **Abilities filter:** in the Creeps panel, **Active spells** or **Auras** shows only creeps with that kind of ability. A creep with both shows in both lists. Each row also tags its abilities: blue for active spells, purple for auras, grey for passives. The data is the `ABIL` list in `js/app.js`.
- **Fish creeps:** the seven flooded-camp creeps (Pollywog, Boglet, Croaker, Ancient Croaker, Marshmage Apprentice, Marshmage, Ancient Marshmage) are in the Creeps panel. Each row says how many flooded camps hold that creep at the clock's current time, or when it first appears or has evolved away, and highlighting follows the clock.
- **Holy Persuasion filter:** in the Creeps panel, pick a Holy Persuasion level (1, 2, 3, 4) to show only the creeps that first become persuadable at that level: level 1 shows creeps of level 1–3, level 2 shows level 4, level 3 shows level 5 and level 4 shows level 6, and **Shard** shows the ancients, which need Aghanim's Shard plus Hand of God. Click the same level again to clear it. **Light up all shown** highlights every camp for the filtered list.

- **Game clock:** a 00:00–30:00 time slider in the top right, with a reset button. Flooded (fish) camps follow it: every 5:00 one creep evolves, and the camp's icon and popup show its current stage. Neutral ability levels, which rise at 15:00 and 30:00, can be added the same way. Code listens with `addEventListener('gametime', e => e.detail.seconds)`.

It's a static site with no build step or libraries.

## Deploy to GitHub Pages

1. Create a new repository on GitHub, for example `dota-creep-compendium`.
2. Upload everything in this folder to the repository root. Either drag the files into GitHub's web uploader, or run:
   ```bash
   git init && git add . && git commit -m "Creep Compendium"
   git branch -M main
   git remote add origin https://github.com/YOUR-NAME/dota-creep-compendium.git
   git push -u origin main
   ```
3. In the repository, go to **Settings → Pages**. Under **Build and deployment**, set Source to **Deploy from a branch**, choose `main` and `/ (root)`, then save.
4. After about a minute the site is live at `https://YOUR-NAME.github.io/dota-creep-compendium/`.

## Editing camps

All camp data is in `data/camps.json`:

| field | meaning |
|---|---|
| `x`, `y` | position as a fraction of the map image (0–1, from the top-left) |
| `side` | `radiant` or `dire`, meaning which side of the river the camp is on |
| `tier` | `S`, `M`, `L`, `A` (small, medium, large, ancient) or `FS`, `FM`, `FA` (flooded small, medium, ancient) |
| `pool` | optional: only these camp types can spawn here, e.g. `["Kobold camp","Hill Troll camp"]`. Leave it out to allow the full pool for the camp's side and size. |
| `start` | flooded camps only (optional): the starting stage, where 0 is 3 Pollywogs (small) and 1 is 2 Boglets + a Marshmage Apprentice (medium). Defaults to 0 for `FS` and 1 otherwise. |

Spawn pools for each side and size are at the top of `js/app.js`, the creeps in each camp are in the `UNITS` list further down, and creep levels are in `LEVELS`.

## Creep pictures

To show creep portraits in the Creeps panel, put transparent PNGs in `assets/creeps/`, using the file names listed in `assets/creeps/FILE-NAMES.txt` (for example `alpha_wolf.png`). Any picture that is missing is simply not shown. The creep art belongs to Valve.

## Running locally

Browsers block `fetch` from `file://`, so serve the folder instead:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

## Files

- `assets/map.jpg`: map texture
- `.nojekyll`: tells GitHub Pages to serve the files as-is

Unofficial fan project. Dota 2 is a trademark of Valve Corporation.
