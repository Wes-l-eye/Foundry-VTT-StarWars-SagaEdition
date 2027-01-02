import {refreshActors} from "./helper-functions.mjs";

export function lilLiteralistHomebrewOptions() {
    //1
    game.settings.register("sagaedition", "skillFocusDelay", {
        name: "You do not get the benefits of Skill Focus until level 7.",
        hint: "You may take it before then, but the bonus will not apply to any Skill Checks.",
        scope: "world",
        config: true,
        default: false,
        type: Boolean,
        onChange: () => refreshActors({renderForEveryone: true})

    });

    //2
    game.settings.register("sagaedition", "skillFocusCalculation", {
        name: "Enable homebrew alternate skill focus rules",
        hint: "default is a flat +5 from Skill Focus",
        scope: "world",
        config: true,
        default: "default",
        type: String,
        choices: {
            default: "+5 to a skill",
            charLevelUp: "half character level rounded up",
            charLevelDown: "half character level rounded down"
        },
        onChange: () => refreshActors({renderForEveryone: true})

    });

    //3
    game.settings.register("sagaedition", "lilLiteralistHomebrewBonusTrainedSkill", {
        name: "You gain a bonus Trained Knowledge skill at first level (1 bonus Knowledge skill recommended).",
        hint: "Few Knowledge skills have a direct application in game, this allows characters to be more fleshed out and implements the usage of lesser-used skills.",
        scope: "world",
        config: true,
        default: 0,
        type: Number,
        onChange: () => refreshActors({renderForEveryone: true})

    });

    //4
    game.settings.register("sagaedition", "homebrewRanges", {
        name: "Homebrew: Ranges",
        hint: "Want to avoid all combat happening at point-blank range?",
        scope: "world",
        config: true,
        default: "default",
        type: String,
        choices: {
            default: "Vanilla Ranges",
            halfRange: "Lil'Literalist: Cut the weapon ranges in half (except for thrown)",
        }
    });
}

const MERGES = {
    mergeAthletics: ["House rule: Athletics", "Climb, Jump and Swim become one skill, Athletics (Strength)."],
    mergeAgility: ["House rule: Agility", "Acrobatics and Jump become one skill, Agility (Dexterity). Together with Athletics, Jump belongs to Agility."],
    mergeDiplomacy: ["House rule: Diplomacy", "Persuasion and Gather Information become one skill, Diplomacy (Charisma)."],
    knowledgeForce: ["House rule: Knowledge (Force)", "Adds the skill Knowledge (Force). Every heroic class can train it."]
};

/** The two settings that used to merge skills, in fixed sets, and what they turn on now. */
const OLD_SETS = {
    homebrewUseDarthauthorSkills: ["mergeAthletics", "mergeAgility", "mergeDiplomacy", "knowledgeForce"],
    homebrewUseLilLiteralistSkills: ["mergeAthletics"]
};

export function mergedSkillOptions() {
    for (const [key, [name, hint]] of Object.entries(MERGES)) {
        game.settings.register("sagaedition", key, {name, hint, scope: "world", config: true, default: false, type: Boolean, requiresReload: true});
    }
    for (const key of Object.keys(OLD_SETS)) {
        game.settings.register("sagaedition", key, {scope: "world", config: false, default: false, type: Boolean});
    }
}

/** A world that used one of the old settings gets the new ones. */
export async function replaceOldSkillSettings() {
    if (!game.users.activeGM?.isSelf) return;
    const used = Object.keys(OLD_SETS).filter(key => game.settings.get("sagaedition", key));
    if (!used.length) return;
    for (const key of new Set(used.flatMap(old => OLD_SETS[old]))) await game.settings.set("sagaedition", key, true);
    for (const key of used) await game.settings.set("sagaedition", key, false);
    await foundry.applications.settings.SettingsConfig.reloadConfirm({world: true});
}

export function commonHomebrewOptions() {
    game.settings.register("sagaedition", "homebrewAdjustPointBuy", {
        name: "Adjust Point Buy",
        hint: "Adjust Point Buy",
        scope: "world",
        config: true,
        default: 25,
        type: Number,
    })
    game.settings.register("sagaedition", "homebrewAdjustPointBuyDroid", {
        name: "Adjust Droid Point Buy",
        hint: "Adjust Droid Point Buy",
        scope: "world",
        config: true,
        default: 21,
        type: Number,
    })

    game.settings.register("sagaedition", "criticalHitType", {
        name: "Critical Hit Mode",
        hint: "allows you to select other types of Critical Hits Calculation.",
        scope: "world",
        config: true,
        default: "Default",
        type: String,
        choices: {
            "Default": "Doubles the value after rolling normal damage",
            "Double Dice": "Doubles dice rolled",
            "Crunchy Crit": "adds max damage to rolled damage",
            "Max Damage": "replaces the roll with max damage"
        }
    });
    game.settings.register("sagaedition", "disableBackgroundDestinyLimit", {
        name: "Disable Background Destiny Limit",
        hint: "Allows you to select more than one Background or destiny",
        scope: "world",
        config: true,
        default: false,
        type: Boolean
    });
}