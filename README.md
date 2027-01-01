# Star Wars Saga Edition for Foundry VTT v14
Community content is available under [CC-BY-SA](https://www.fandom.com/licensing) unless otherwise noted.

Star Wars Saga Edition with separate attack and damage cards, a modifier window before rolls,
a new character sheet and on-screen effect icons.

### Install

In Foundry, choose Install System and paste this into the Manifest URL box:

```
https://raw.githubusercontent.com/Wes-l-eye/Foundry-VTT-StarWars-SagaEdition/v14/system.json
```

It installs next to the original SWSE system and never touches it: this one has its own id, `sagaedition`, and shows up as
**Star Wars: Saga Edition (v14)**. Choose it when you create a world. Worlds made with the original system stay with that
system; they can't be opened with this one.

Modules made for the original system don't load here. Use the versions listed under [Made for this system](#made-for-this-system).

For modules worth adding, see [Recommended modules](#recommended-modules).

Found a problem? [Open an issue](https://github.com/Wes-l-eye/Foundry-VTT-StarWars-SagaEdition/issues).

### Feats and situations in the attack window

The window before an attack offers what the character can do with that weapon, and fills in the numbers:

- **Anyone:** Charge, Aim, Shooting into melee and, during a fight, Fight Defensively.
- **Feats:** Power Attack, Power Blast, Melee Defense, Powerful Charge, Charging Fire, Careful Shot, Deadeye, Rapid Shot,
  Burst Fire, Rapid Strike, Improved Rapid Strike and Mighty Swing.
- **Talents:** Sneak Attack, Skirmisher, Melee Smash, Dastardly Strike, Stunning Strike, Hunter's Mark, and the Devastating
  and Penetrating Attack talents. The last five count when damage is applied from the chat card.

During a fight, whatever lasts until the character's next turn shows as an effect icon and ends by itself. Mark surprised
characters with the Flat-Footed status: it lowers their Reflex Defense and goes away when their first turn starts.

Prone characters are handled too: +5 to hit them in melee, -5 from range, and -5 on their own melee attacks. Area attacks
take Evasion and cover into account for each target.

### Hit points and Second Wind

Somebody who drops to 0 hit points falls unconscious, or dies if that damage also reached their Damage Threshold. Droids and
vehicles are disabled or destroyed. The damage card offers a Force Point to survive, any healing wakes them up, and Undo
takes everything back. The heart next to Second Wind on the character sheet heals the right amount and marks it as used.

### Rerolls

When a character has a feat, talent or species trait that allows a reroll, a button for it appears on the chat card after the
roll. It says which result counts, and what the character must be doing if the ability is only for something special. Uses per
encounter or day, once per round or turn, and Force Points are counted. Initiative in the combat tracker changes along. The
buttons are for whoever rolled, on their newest roll, until something comes of it.

- **Damage**: abilities such as Unlikely Shot and Assured Attack have their button on the damage card, until it is applied.
- **Allies**: when an ally on the map has something like Force Warning and is close enough, the button says whose it is.
- **Enemies**: when you are attacked and have something like Deep-Space Gambit, you get a button on the attacker's card.

A reroll that involves somebody else's character needs a Gamemaster online, who doesn't have to do anything. For anything
else, right-click the card.

### Cover

Attacks look at the map. A target behind the corner of a wall, a window, a low wall or another character gets +5 Reflex
Defense, and the chat card says so. By the book, the attacker always gets the best corner to shoot from, an adjacent target
has no cover, aiming ignores it, and Sniper ignores people in the way. Somebody completely behind a wall or a closed door
has total cover and can't be attacked. The blast of a grenade goes by its own middle.

A wall that blocks movement but not sight counts as low: it gives cover, but an attacker right
behind it shoots over it. Walls that only block sight, such as smoke, give none. For anything the map doesn't show, and for improved cover
(+10), put the cover icon on the token; the best one counts. A Gamemaster can switch the map part off in the settings.

### Who is near

Some feats and talents always count while somebody is close enough. They are worked out from the map when you roll, and
show in the window before the roll and on the card. Nobody has to switch them on or off:

- **Attacks**: Comrades in Arms, Separatist Military Training, Sith Reverence, and Forewarn Allies for attacks outside your own
  turn. Enemies with Savage Reputation or Fearsome take 1 off.
- **Skills**: every team feat, such as Medical Team or Covert Operatives, has its +3 on the sheet and adds 1 for each ally within
  12 squares who has it too. Mission Specialist helps untrained allies, and Darkness Dweller makes sneaking harder.
- **Defense and damage**: Command Cover of Crime Lords and Officers, Strength in Numbers, and Inspire Zeal's extra step down the
  condition track.

Hidden tokens and anybody who is down don't count. Allies and enemies go by the disposition of their tokens.

### Attack animations

With two free modules, [Sequencer](https://github.com/fantasycalendar/FoundryVTT-Sequencer) and
[JB2A](https://foundryvtt.com/packages/JB2A_DnD5e), attacks and Force powers are shown on the map: blaster shots, lightsabers in the
color of their crystal, blades, grenades, autofire, flamethrowers and about a hundred powers. There is nothing to set up,
and without the modules everything works as before.

What you see follows the roll. A miss flies past or hits the wall behind, and cover stops a shot. Players are shown nothing
their chat card doesn't tell them: with hidden results a hit looks like a miss, and a hidden attacker stays hidden. Each
player can switch the animations off in the settings. Starship weapons have none yet.

Attacks and powers also have sounds, which need no module: shots, blades, hits, misses, blasts and the Force. They follow the same
rules, so they give nothing away either. Each player has an on/off switch and a volume for them in the settings.

### Smoke, gas and other areas that stay

A smoke or gas grenade leaves its cloud on the map, and Force Storm, Hatred and Force Light leave their area. The system does
what the area does and takes it away when its time is up or the encounter ends. Walls stop a cloud.

- **Damage** comes at the start of a turn inside, and for Force Storm also on walking in. It is applied at once, and the chat
  card has a button to undo it. Droids and anybody with a breath mask or a sealed suit are safe from smoke.
- **Concealment** is counted for every attack into, out of or through a cloud: -2 to hit, or -5 for total concealment. Keen
  Shot, Blind Shot and Total Concealment count. There are two icons for what the map doesn't show.
- For Force Storm, click where it should be. The button on its card moves it. Hatred and Force Light move along with their user.
- To take an area away earlier, right-click its icon next to the sidebar.

GMs can use the same for their own places, such as a room full of smoke or a pool of acid: draw a region and add the
behavior **SWSE: Hazard or Cloud**.

### Limited uses and ongoing abilities

Feats, talents and traits that can be used so many times per encounter or per day have a **Use** button, on the Feats tab
and under **Abilities** on the Actions tab. Using one posts it in chat and adds a dimmed icon to the effects on screen,
with a count such as 1/3 when there are more uses. Second Wind shows there too. The icon goes away, and the ability is
ready again, when the encounter ends or after a rest. Right-click it to make the ability ready sooner. Using it again
before that asks first, but doesn't stop you.

An ability that lasts for a while also shows on the **token**, until its time is up. When it affects somebody else, select
or target their tokens and use the button on the chat card. For most of these the icon is a reminder, and you apply the
numbers yourself. The ones below do it for you.

### Abilities and Force powers that apply themselves

- **Force powers**: when the check succeeds, a power that lasts shows on the token until it ends. Battle Strike, Dark Rage,
  Surge, Prescience, Energy Resistance, Conduction, Convection, Concentration and Circle of Shelter also apply their numbers. The
  chat card has a button for the Force Point some of them take.
- **Allies**: Battle Meditation, Born Leader, Inspire Confidence, Assault Tactics and Cover Fire reach the allies in range or
  in sight by themselves. Those that need the allies to stay close end when somebody walks out of range or behind a wall, and
  most end when the one who gives them goes down. A Gamemaster has to be connected, because players can't change each
  other's characters.
- **One opponent**: target them before using Dodge or Hunter's Target.
- Bonuses of the same type don't add up. In the attack and skill windows each one has its own checkbox.
- Many talents and feats of the core rulebook need no button: Second Skin, Long Stride, Expert Grappler, Uncanny Dodge,
  Trigger Work, Multiattack Proficiency, Inspire Fear and more simply count, or appear in the attack window when they fit.

The limits and durations are read from each ability's description, so an ability you write yourself works too: say "once
per encounter" or "until the end of your next turn".

### The party sheet

In the Actors sidebar, choose Create Actor, pick **Party**, and drag the characters onto the sheet that opens. Players can
open it too.

- **Overview:** everybody's hit points, condition, defenses, Damage Threshold, speed, Force Points and Second Wind, and the
  languages and senses the party has between them.
- **Skills:** all bonuses side by side with the best one highlighted. The GM clicks a skill to ask the party for a check,
  with a DC that can stay hidden. Players roll from the button in chat, and the results appear on that same card.
- **Stash:** shared gear and credits. Drag things between the stash and the characters, or split the credits evenly. It also
  shows what everybody carries.
- **Conditions:** the condition track and statuses of each character. The GM drags a poison or disease from the Hazard
  compendium onto a character to keep track of it, roll its attack and ask for the Treat Injury check. What a hit does differs
  between hazards, so the GM chooses that on the card. Persistent conditions are remembered when the party rests.
- **Reputation:** how factions feel about the party, and successes and failures for a chase, an infiltration or research.
- **Achievements:** for the whole party or for one character.
- **Rest:** eight hours of rest for the whole party or for part of it, on one card that can be undone.
- **Gather and Spread out:** travel as one token, then put everybody back on the map around it.

The GM can hide any condition, faction, progress or achievement from the players until they find out about it.

Players own a new party, so that they can use the stash. To let them only look, change it with Configure Ownership.

### NPCs

NPCs open on a short sheet with what a GM needs in a fight: hit points, defenses, condition, trained skills, attacks, Force powers and abilities, each with its button. Click the name of an ability to read it. **Full Sheet** opens the character sheet, for building or changing an NPC.

- **Who counts as an NPC:** every premade character, and any character with **Is NPC** ticked in the Settings tab of the character sheet.
- **Each token has its own hit points.** Drop four stormtroopers on the map and each one is hurt on its own. Premades already in your world still share them: tick **Is NPC**, or bring them in from the compendium again.
- **A premade for a player:** choose it as the player's character and it becomes an ordinary character again.
- To use the character sheet for all NPCs, turn off **Open NPCs on a short sheet** in the system settings. For one NPC, choose a sheet with the sheet button at the top of its window.
- Players with limited permission see only the picture and the name.

### Loads

With **Enable encumbrance by weight** on, a heavy load lowers speed to three quarters and gives -10 on the affected skills.
Beyond the strain limit a character moves 1 square and loses a Dexterity bonus to Reflex Defense, and beyond the maximum
not at all. A droid's built-in parts don't count as its load.

### Pictures for items

Classes and destinies have their own picture. Everything else shows one of nearly 400 painted icons that fits its name or
kind: feats, talents, Force powers, species, traits, gear, hazards, vehicles and conditions. Any picture you choose yourself
is kept.

These used to be a separate module, the SWSE Icon Pack. You no longer need it and can uninstall it.

### Pictures for the premade characters

All 2,517 characters, droids and creatures in the compendiums have a painted portrait and a round token. There are 235
pictures, so characters of the same kind share one, and well-known characters show their type rather than a likeness.
The ring around a token tells groups apart: blue for Jedi, red for the dark side, grey for armored troops, orange for droids.

To use another picture, click the portrait on the sheet and choose a file. Characters you imported before keep the picture
they have; drag them in again from the compendium to get the new one.

### Size and speed of the premade characters

Their tokens take up the squares their size calls for: 2 for Large, 3 for Huge, 4 for Gargantuan and 6 for Colossal.
Most creatures have their speed filled in, with flying, swimming, climbing and burrowing where they can. About 65 of the
rarer ones still show "Stationary 0"; give those a speed trait from the Traits compendium. Characters you imported before
keep their old token and speed; drag them in again to get the new ones.

Every character now gets what its size changes: Reflex Defense, Stealth, damage threshold and grapple.
A squad counts as one size larger than its members. 27 premades, mostly clone and storm troopers, also got the armor
they were missing.

### Starship maneuvers

The Starship Maneuvers compendium holds the maneuvers of the Starship Tactics feat. The sheet shows how many a character may still pick. Drag them onto a character; they are
kept with the Force powers but don't use up any of them.

### Vehicle and droid templates

Drop a template, such as Archaic or Advanced Vehicle, on a vehicle and its numbers follow. For a vehicle that you built
from a base type before 14.9.4, add the base type again first. Change the Challenge Level yourself.

Droid templates work the same way on droids. To take a template off, delete it from the Templates list: on a vehicle under
Systems and Weapons, on a character under Feats, Talents and Traits.

### Recommended modules

None of these are needed to play. They are the ones we'd add first, and all of them are free. Tested all together on
SWSE 14.9.15 in January 2027, with a GM and a player connected.

Search for them by name under **Add-on Modules**, **Install Module**. Install what the last column lists too.
Only Token Action HUD SWSE isn't in that list; paste this into the Manifest URL box:

```
https://github.com/Wes-l-eye/token-action-hud-swse/releases/latest/download/module.json
```

**Start with these**

| Module | What it adds | Also needs |
| --- | --- | --- |
| [Token Action HUD SWSE](https://github.com/Wes-l-eye/token-action-hud-swse) | Attacks, skills, gear, talents and Force powers in a menu on the map, so you seldom have to open the sheet. Made for this system. | [Token Action HUD Core](https://github.com/Larkinabout/fvtt-token-action-hud-core), [socketlib](https://github.com/farling42/foundryvtt-socketlib) |
| [Sequencer](https://github.com/fantasycalendar/FoundryVTT-Sequencer) and [JB2A, free version](https://foundryvtt.com/packages/JB2A_DnD5e) | Blaster shots, lightsabers, explosions and Force powers on the map. Get both: see [Attack animations](#attack-animations). | socketlib |
| [Simraki's Radial Effects](https://github.com/Simraki/simraki-radial-effects) | Puts effect icons in a circle around the token, so they no longer cover its picture. | [libWrapper](https://github.com/ruipin/fvtt-lib-wrapper) |
| [Dice So Nice!](https://gitlab.com/riccisi/foundryvtt-dice-so-nice) | 3D dice that everybody sees. | |

**Good to have**

| Module | What it adds | Also needs |
| --- | --- | --- |
| [Carousel Combat Tracker](https://github.com/theripper93/combat-tracker-dock) | The turn order as a row of portraits at the top of the screen. | |
| [Health Estimate](https://github.com/mclemente/healthEstimate) | Players see roughly how hurt somebody is, such as "Near Death", without the numbers. | |
| [Quick Insert](https://gitlab.com/fvtt-modules-lab/quick-insert) | Finds any feat, talent, item or character by name, ready to drag onto a sheet. | |
| [Prime Performance](https://github.com/Codas/foundryvtt-performance-hacks) | Helps when big maps run slowly. | libWrapper |

**You don't need a module for** asking the party for checks, shared gear and credits, or resting together (the
[party sheet](#the-party-sheet) does them), [cover](#cover), sounds for attacks, item icons, or opening a sheet in its own
window, which Foundry v14 does by itself.

### Made for this system

To install one, choose **Add-on Modules**, then **Install Module** in Foundry, and paste its address into the Manifest URL
box.

- **[Saga Builder](https://github.com/Wes-l-eye/sagabuilder/tree/foundry-release)** (2.1.0): plan a character level by
  level inside Foundry, then create it as a finished sheet. You can also use it in your browser, without Foundry, at
  **[saga-builder.pages.dev](https://saga-builder.pages.dev)**.
  ```
  https://raw.githubusercontent.com/Wes-l-eye/sagabuilder/foundry-release/module.json
  ```
- **[The Sundering Star](https://github.com/Wes-l-eye/sundering-star)** (1.11.0): a six-book adventure path for levels 1 to
  20, set in the Old Sith Wars, with battle maps, characters, art and original music. The download is about 130 MB.
  ```
  https://raw.githubusercontent.com/Wes-l-eye/sundering-star/main/module.json
  ```
- **[Token Action HUD SWSE](https://github.com/Wes-l-eye/token-action-hud-swse)** (1.7.0): attacks, skills, gear, talents
  and Force powers in a menu beside the token.

### Compatible modules

Everything that is known to work, whether we recommend it or not. Tested with SWSE 14.3.0 on Foundry 14.363 in December 2026: each one alone, then all of them together with a GM and a player
connected. Newer versions will usually work too, but these are the ones that were checked.

| Module | Version | Notes |
| --- | --- | --- |
| [Token Action HUD SWSE](https://github.com/Wes-l-eye/token-action-hud-swse) | 1.7.0 | Needs [Token Action HUD Core](https://github.com/Larkinabout/fvtt-token-action-hud-core) (2.1.2) and socketlib. |
| [Dice So Nice!](https://gitlab.com/riccisi/foundryvtt-dice-so-nice) | 7.1.0 | 3D dice for attacks, damage, skills and initiative. Private rolls stay private. |
| [Dice Tray](https://github.com/mclemente/fvtt-dice-tray) | 4.0.9 | |
| [Carousel Combat Tracker](https://github.com/theripper93/combat-tracker-dock) | 5.1.1 | Shows hit points and Force Points. Players see only their own. |
| [Monk's Combat Details](https://github.com/ironmonk108/monks-combat-details) | 14.03 | Its "Automatically set defeated" option has no effect in SWSE. Mark defeated by hand. |
| [Health Estimate](https://github.com/mclemente/healthEstimate) | 36.3.1 | Characters, NPCs and vehicles. |
| [Quick Insert](https://gitlab.com/fvtt-modules-lab/quick-insert) | 3.8.0 | Results can be dragged straight onto a character sheet. |
| [Simraki's Radial Effects](https://github.com/Simraki/simraki-radial-effects) | 3.1.0 | Puts effect icons in a circle around the token instead of on top of it. Needs libWrapper. |
| [Tokenizer](https://github.com/mrprimate/tokenizer) | 5.1.0 | |
| [Karmic Dice](https://github.com/mclemente/fvtt-karma) | 2.4.1 | Works on SWSE attack rolls. |
| [Party Resources](https://github.com/davelens/fvtt-party-resources) | 1.9.1 | Handy for shared credits. |
| [Sequencer](https://github.com/fantasycalendar/FoundryVTT-Sequencer) | 4.3.3 | Needs socketlib. Plays the attack animations. |
| [JB2A, free version](https://foundryvtt.com/packages/JB2A_DnD5e) | 0.9.5 | The pictures for the attack animations. |
| [Prime Performance](https://github.com/Codas/foundryvtt-performance-hacks) | 0.12.9 | Needs libWrapper. |
| [Game-icons.net](https://github.com/datdamnzotz/icons) | 0.0.45 | |
| [Michael Ghelfi Studios Audio Pack](https://foundryvtt.com/packages/michaelghelfi) | 1.4 | Foundry warns that it was made for an older version, but it works. |
| [Tabletop RPG Music](https://www.patreon.com/tabletoprpgmusic) | 3.4.0 | Foundry warns that it was made for an older version, but it works. |

Libraries that other modules may ask for also load without problems:
[libWrapper](https://github.com/ruipin/fvtt-lib-wrapper) 1.13.5.1, [socketlib](https://github.com/farling42/foundryvtt-socketlib) 1.1.4,
[Color Settings](https://github.com/ardittristan/VTTColorSettings) 3.0.4,
[Settings Extender](https://gitlab.com/foundry-azzurite/settings-extender) 2.0.0 and
[Item Select Dialog](https://github.com/JDCalvert/lib-item-select-dialog) 1.0.3.

### Credits

The painted icons in `icon/art` and `icon/painted` were made with Gemini. This is unofficial, free fan work, not made or endorsed by
Lucasfilm Ltd. or Disney. Star Wars is their trademark.

Based on [kypvalanx's SWSE system](https://github.com/kypvalanx/Foundry-VTT-StarWars-SagaEdition), by Andy Lijewski and
its contributors, who wrote most of what is here. This version is maintained separately, so please don't report its
problems there.

- For Foundry v13 and older, use [the original](https://github.com/kypvalanx/Foundry-VTT-StarWars-SagaEdition).
- To support the original author: [Patreon](https://www.patreon.com/stagnu) or [Ko-fi](https://ko-fi.com/A0A1BJ400).
- The original's community is on [Discord](https://discord.gg/tGpxsrH9Em).
