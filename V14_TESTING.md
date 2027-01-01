# Testing SWSE on Foundry v14

This is the live check for the `v14-finish` branch (built on `v14-migration`). The cloud checks (CSS build, module loading, unit tests)
can't start a licensed Foundry server, so everything below runs on a machine with Foundry v14 installed.
It takes about 20 minutes.

## 1. Set up

1. Get the branch: `git fetch origin && git checkout v14-finish && git pull`.
2. Make it the `sagaedition` system Foundry loads. Either copy the repository into
   `{Foundry user data}/Data/systems/sagaedition`, or replace that folder with a link to the checkout.
   Back up any existing `systems/sagaedition` folder first.
3. Build the CSS if you changed any `.scss`: `npm ci && npx gulp css` (the compiled `css/swse.css` is committed).
4. Start Foundry v14 (tested against the 14.371 release notes) and create a world named `swse-v14-test`
   with the Star Wars: Saga Edition (v14) system. Open it as the Gamemaster.
5. Create a scene with a square grid, activate it, and keep it on screen.
6. Optional: install and enable the Quench module to run the older test suites in `module_test/quench`.

## 2. Smoke test (scripted, about 1 minute)

Open the browser console (F12) in the world and run:

```js
const smoke = await import("/systems/sagaedition/module_test/live/v14-smoke.mjs");
const results = await smoke.runSmoke();
```

It creates a temporary actor, item, effects, token and chat card (all named `zz SWSE v14 smoke ...`), checks them,
deletes them, and prints a table. Every row should read PASS. Rows marked WARN are console warnings raised during
the run; list any that mention `systems/sagaedition`. Copy the table (right-click > Copy object on `results`) into the report.

What it covers: v14 version and system load, the actor sheet on ApplicationV2, effects created with the old
`changes` shape landing on `system.changes`, OVERRIDE and "transfer" changes resolving correctly, the condition track,
the effect sheet rendering, saving a change edit and adding a row, the item description editor, area-template
shapes and Region hit-testing against a real token, and posting a chat card.

## 3. Quench suites (optional, about 5 minutes)

With Quench enabled, open the Quench window from the sidebar and run all `swse.*` batches. Note any failures with
their names. Some of these suites predate v14; a failure there is a lead, not proof of a v14 problem.

## 4. Manual checks

Keep the console open the whole time and note any red errors.

1. **Character creation**
   - Create a character. Drag a species, then a class (for example Soldier) from the compendiums onto the sheet.
   - Add a second level of the class. On the class's level rows, set the level 2 hit points. The value should stay
     after closing and reopening the sheet, and total HP should change.
   - Expected: no errors; the level rows show levels 1 and 2 in order.
2. **Condition track and status effects**
   - Move the condition track down two steps and back up from the sheet, then toggle a few token status icons.
   - Expected: the sheet and the token icon agree; defenses and skills drop by the condition penalty.
3. **Effect sheet**
   - On an item with a modification or mode effect, open the effect. Check each tab (Details, Duration when shown,
     Links, Changes).
   - Add a change, set key `reflexDefenseBonus`, type Add, value `2`, close and reopen: it should still be there, and
     the actor's Reflex Defense should rise by 2 when the effect is enabled.
   - Set a duration (for example 3 rounds) and untick and tick the enabled box.
   - Edit the description and save it.
4. **Descriptions**
   - Edit and save the biography of a character, the description of an item, and the content of a computer actor.
   - Expected: each opens an editor with the edit toggle, saves, and shows the saved text after closing.
5. **Area attacks (the check left open in May)**
   - Give a character a Frag Grenade (Weapons compendium) and any weapon with an area or autofire mode.
   - Attack with each. A template should follow the cursor, the mouse wheel should rotate a cone, left-click should
     confirm, and right-click should cancel.
   - Put two tokens inside the area and one outside: only the two inside should be targeted.
   - Cancel once with right-click: the attack should stop without errors.
   - Afterwards, the scene's Regions list should have no leftover template regions.
6. **Compendium browser and Feat and Talent web**
   - Open the compendium browser from a character sheet and from the sidebar buttons. Use the filters, check the
     Qualified / Missing prereqs badges, and drag a feat onto the character.
   - Open the Talent and Feat Web. It may log a compatibility warning (it still uses the v1 Application class,
     which v14 supports until v16); note it but it is not a failure.
7. **Hotbar**
   - Drag a skill, an item and an attack to the hotbar. Each drop should create exactly one macro, and dragging the
     same thing again should reuse it. Run each macro.
8. **Chat message modes**
   - Roll a skill in each message mode from the chat controls (Public, GM, Blind, Self).
   - Expected: each card is visible to the right people (check with a player login if one exists).
9. **Vehicles**
   - Create a vehicle, open its sheet, add a crew member by dragging a character, and check the stations.

## 5. Report

Report back with:

- the smoke-test table;
- any Quench failures;
- for each manual check: pass or fail, and for a fail what happened and the console error text;
- any console warnings that mention `systems/sagaedition`.
