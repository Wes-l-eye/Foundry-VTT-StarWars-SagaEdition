import {refreshCards} from "../chat/chat-messages.mjs";
import {commonHomebrewOptions, darthauthorHomebrewOptions, lilLiteralistHomebrewOptions} from "./homebrew.mjs";
import {registerCSSColor} from "./helper-functions.mjs";


export function registerSystemSettings() {
    systemOptions();
    optionalRules();


    game.settings.register("sagaedition", "automaticItems", {
        name: "Automatic Feats or Talents",
        hint: `these feats or talents will be granted to new characters automatically, enter as a comma seperated list ex. "FEAT:Toughness,TALENT:Armored Defense"`,
        scope: "world",
        config: true,
        default: "",
        type: String
    });

    game.settings.register("sagaedition", "automaticItemsWhenItemIsAdded", {
        name: "Bonus Feats or Talents",
        hint: `these feats or talents will be granted when the trigger Item is added, enter as a comma seperated list ex. "FEAT:Point-Blank Shot>FEAT:Precise Shot"`,
        scope: "world",
        config: true,
        default: "",
        type: String
    });

    colorConfiguration();


    commonHomebrewOptions();
    lilLiteralistHomebrewOptions();
    darthauthorHomebrewOptions();
}



function colorConfiguration() {
    const r = document.querySelector(':root');

    const colors = [];
    colors.push(registerCSSColor("sagaedition", "cssBackgroundColor", "Background Color", "Modifies the Background color of sheets", "client", "#e8e8e8", r, '--color-background'));
    colors.push(registerCSSColor("sagaedition", "cssColorShadowPrimary", "Shadow Color", "Modifies the Shadow color of sheets", "client", "#424ba4", r, '--color-shadow-primary'));
    colors.push(registerCSSColor("sagaedition", "cssColorDarkPrimary", "Text Color", "Modifies the standard text color", "client", "#191813", r, '--color-text-dark-primary'));
    colors.push(registerCSSColor("sagaedition", "cssForegroundColor", "Foreground Color", "Modifies the Foreground color of sheets", "client", "#424ba4", r, '--color-foreground'));
    colors.push(registerCSSColor("sagaedition", "cssMidgroundColor", "Midground Color", "Modifies the Midground color of sheets", "client", "#bcc3fd", r, '--color-midground'));
    colors.push(registerCSSColor("sagaedition", "cssHyperlink", "Hyperlink Color", "Modifies the Hyperlink color of sheets", "client", "#132cff", r, '--color-text-hyperlink'));
    colors.push(registerCSSColor("sagaedition", "cssHeaderUnderline", "Header Underline", "Modifies the Underline color of Headers", "client", "#010e7c", r, '--color-underline-header'));
    colors.push(registerCSSColor("sagaedition", "cssErrorBackground", "Error Background", "Modifies the Background color of Errors", "client", "#CE0707FF", r, '--color-level-error'));
    colors.push(registerCSSColor("sagaedition", "cssWarningBackground", "Warning Background", "Modifies the Background color of Warnings", "client", "#EE9B3AFF", r, '--color-level-warning'));

    game.settings.register("sagaedition", "resetColorDefaults", {
        name: "Reset Colors",
        hint: "check this to reset character sheet colors",
        scope: "client",
        config: true,
        default: false,
        type: Boolean,

        onChange: () => {
            game.settings.set("sagaedition", "resetColorDefaults", false)
            colors.forEach(c => {
                const setting = game.settings.settings.get(`sagaedition.${c}`);
                //console.log(setting.default)
                game.settings.set("sagaedition", c, setting.default);
            })
        }
    })
}

function systemOptions() {
    game.settings.register("sagaedition", "showAttackResults", {
        name: "Show hit or miss on attack cards",
        hint: "Compares an attack roll with the Reflex Defense of each target.",
        scope: "world",
        config: true,
        default: true,
        type: Boolean
    });

    game.settings.register("sagaedition", "npcSheet", {
        name: "Open NPCs on a short sheet",
        hint: "Characters marked as NPC open on one page with what you need in a fight. Its Full Sheet button opens the character sheet. When off, NPCs open on the character sheet.",
        scope: "world",
        config: true,
        default: true,
        type: Boolean
    });

    game.settings.register("sagaedition", "coverFromMap", {
        name: "Work out cover from the map",
        hint: "Walls, closed doors, windows, low walls and characters in the way give +5 Reflex Defense by themselves, and nobody can be attacked through a wall. When off, only the cover icons on a token count.",
        scope: "world",
        config: true,
        default: true,
        type: Boolean
    });

    game.settings.register("sagaedition", "showDefensesToPlayers", {
        name: "Show target defenses to players",
        hint: "Players see the target's Reflex Defense, and by how much an attack hit or missed. When off, only GMs do. Also changes cards already in chat.",
        scope: "world",
        config: true,
        default: false,
        type: Boolean,
        onChange: () => refreshCards()
    });

    game.settings.register("sagaedition", "attackAndDamageTogether", {
        name: "Roll attack and damage together",
        hint: "Attacks show damage straight away on the same card, instead of a Damage button.",
        scope: "client",
        config: true,
        default: false,
        type: Boolean
    });

    game.settings.register("sagaedition", "showCheckDialogs", {
        name: "Show the modifier window for attacks and checks",
        hint: "Choose modifiers before rolling. Hold Shift when you click to do the opposite.",
        scope: "client",
        config: true,
        default: true,
        type: Boolean
    });

    game.settings.register("sagaedition", "showEffectsPanel", {
        name: "Show effects on screen",
        hint: "Show the selected character's conditions and effects as icons next to the sidebar. Right-click an icon to remove it.",
        scope: "client",
        config: true,
        default: true,
        type: Boolean,
        onChange: () => Hooks.callAll("controlToken")
    });

    game.settings.register("sagaedition", "showMovementColors", {
        name: "Color movement by speed",
        hint: "When you move a token, color its path green for one move, yellow for two, orange for running and red for farther than it can go.",
        scope: "client",
        config: true,
        default: true,
        type: Boolean
    });

    game.settings.register("sagaedition", "showDamageDialogs", {
        name: "Show the modifier window for damage",
        hint: "Choose modifiers before rolling damage. Hold Shift when you click to do the opposite.",
        scope: "client",
        config: true,
        default: true,
        type: Boolean
    });

    game.settings.register("sagaedition", "enableAdvancedCompendium", {
        name: "Enable Advanced Compendium Browser.",
        hint: "This may cause performance issues on slower browsers.  A refresh is required for this option to take effect.",
        scope: "world",
        config: true,
        default: true,
        type: Boolean
    });

    game.settings.register("sagaedition", "enableHomebrewContent", {
        name: "Enable Homebrew content from the wiki.",
        hint: "",
        scope: "world",
        config: true,
        default: true,
        type: Boolean
    });

    game.settings.register("sagaedition", "enableNotificationsOnHealthChange", {
        name: "Enable Chat Notifications when you change your total health.",
        hint: "",
        scope: "world",
        config: true,
        default: false,
        type: Boolean
    });
}

function optionalRules() {
    game.settings.register("sagaedition", "defaultAttributeGenerationType", {
        name: "Select the default method that new characters will use to select attributes.",
        hint: "This can be overridden on each sheet.",
        scope: "world",
        config: true,
        default: "Point Buy",
        type: String,
        choices: {
            "Roll": "Roll Dice and Assign",
            "Standard Array": "Assign a Standard Array",
            "Point Buy": "Generate with Point Buy",
            "Manual": "Manual Input"
        }
    });
    game.settings.register("sagaedition", "enableEncumbranceByWeight", {
        name: "Enable encumbrance by weight.",
        hint: "",
        scope: "world",
        config: true,
        default: true,
        type: Boolean
    });
}