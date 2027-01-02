/**
 * Which feats, talents and species traits let somebody roll again, and which of the two results then counts. Written out
 * by name, because their descriptions say it in too many ways. No Foundry in here, so it can be tested on its own.
 *
 * An entry:
 *   on       skills it is for, in lower case. "knowledge" is all of them, "any" is every skill check, "attack" an attack
 *            and "damage" its damage
 *   keep     "new": the second result counts, even if it is worse. "better" or "worse": that one of the two does
 *   die      only the lowest damage die is rolled again
 *   when     what the character must be doing. The system can't know that, so the button says it
 *   per      "encounter" or "day" when it can be used so often, "round" or "turn" when only once in that time
 *   force    costs a Force Point
 *   failed   only after a failure, natural: only after this number on the die
 */
import {isPartOf, partName} from "../common/merged-skills.mjs";

const again = (on, more = {}) => ({on: [on].flat(), keep: "new", ...more});
const better = (on, more = {}) => ({on: [on].flat(), keep: "better", ...more});

const UTF = "use the force";
const LIFE = "knowledge (life sciences)";
const dark = power => power.tags.includes("dark side");
const named = (...names) => power => names.includes(power.name);

const REROLLS = {
    // Feats
    "conditioning": again("any", {trained: true, abilities: ["str", "con"]}),
    "dreadful countenance": [again("persuasion"), again(UTF, {power: power => power.fear})],
    "recall": better("knowledge", {trained: true, per: "day", type: "feat"}),
    "nikto survival": better("survival", {when: "in your own kind of terrain"}),
    "gunnery specialist": again("attack", {per: "encounter", weapon: weapon => weapon.vehicle}),
    "k'thri training": again("attack", {per: "encounter", weapon: weapon => weapon.unarmed && weapon.fullAttack, needs: "k'thri expertise", when: "in light or no armor"}),
    "desperate gambit": again("attack", {per: "turn", failed: true, after: "gambit", cost: "-2 to your Reflex Defense until the end of your next turn, or -5 after a natural 1"}),
    "instinctive attack": better("attack", {afterForcePoint: true}),
    "assured attack": again("damage", {die: true, weapon: weapon => weapon.dice > 1}),

    // Talents
    "acute senses": [again("perception"), again("use computer", {when: "to use sensors"})],
    "adept spellcaster (dathomiri witch talent tree)": again(UTF, {power: () => true, when: "used as a full-round action"}),
    "allure": [again("deception", {when: "to seduce"}), again("persuasion", {when: "to change an attitude"})],
    "another coat of paint": better("deception", {when: "to disguise your ship"}),
    "barter": again("persuasion", {when: "to haggle"}),
    "biotech adept": [again(LIFE), again("treat injury", {when: "to repair biotech"})],
    "clear mind": again(UTF, {power: false, when: "against somebody's Sense Force"}),
    "competitive drive": better("any", {abilities: ["int", "wis", "cha"], except: [UTF], per: "encounter"}),
    "computer master": better("use computer", {when: "in an opposed check"}),
    "concealed weapon expert": again("attack", {per: "round", weapon: weapon => weapon.unarmed || /hold-?out|knife|vibrodagger/.test(weapon.name), cost: "a swift action"}),
    "crucial advice": again("any", {per: "encounter", failed: true, bonus: 2}),
    "dark side adept": again(UTF, {power: dark}),
    "dark side master": [again(UTF, {power: dark}), better(UTF, {power: dark, force: true})],
    "dark side sense": again(UTF, {power: false, when: "to sense the dark side"}),
    "difficult to sense": better(UTF, {power: false, when: "to conceal your presence"}),
    "embrace the dark side": again(UTF, {power: dark}),
    "expert rider": again("ride"),
    "expert shaper": again("treat injury", {when: "to repair or modify biotech"}),
    "favors": again("gather information"),
    "fly casual": better("deception", {when: "for Starship Deception"}),
    "focused attack": better("attack", {force: true, when: "against somebody with a Dark Side Score"}),
    "force reflexes": better("pilot", {force: true, when: "for a starship maneuver"}),
    "foresight": better("initiative", {force: true, refund: true}),
    "gambler's fortune": again("wisdom", {when: "to gamble"}),
    "guardian's insight": again("attack", {per: "round", force: true, failed: true}),
    "healing mastery": again("treat injury"),
    "heuristic mastery": [again("any", {trained: false, except: [UTF]}), better("any", {per: "encounter", force: true, separate: true})],
    "improved initiative": again("initiative"),
    "improved stealth": again("stealth"),
    "incognito": better("deception", {when: "for a deceptive appearance"}),
    "jury-rigger": again("mechanics", {when: "to jury-rig"}),
    "just a droid": better("deception", {per: "encounter", option: "Just a Normal Droid", when: "to pass as a normal droid"}),
    "juyo": better("attack", {per: "round", ongoing: true, when: "your first attack this round on the opponent you named"}),
    "kinetic might": again(UTF, {per: "round", power: named("force disarm", "force grip", "force slam", "force thrust", "move object", "repulse")}),
    "knack": better("any", {per: "day"}),
    "long call": better(UTF, {power: false, when: "to contact an unwilling target"}),
    "lucky shot": better("attack", {per: "day"}),
    "masterwork lightsaber": again("damage", {die: true, weapon: weapon => weapon.lightsaber, when: "with a lightsaber you built"}),
    "master slicer": better("use computer", {when: "to improve access"}),
    "mental health specialist": better("knowledge (social sciences)", {when: "to help with your chosen mental illness"}),
    "notorious": better("persuasion", {when: "to intimidate while not disguised"}),
    "nowhere to hide": again("gather information", {when: "to locate an individual"}),
    "pursuit": better("endurance", {when: "while running"}),
    "reading the flame": [better(UTF, {power: named("farseeing")}), better(UTF, {power: false, when: "to search your feelings"})],
    "roll out": better("pilot", {when: "to disengage from a dogfight"}),
    "ruthless negotiator": better("persuasion", {when: "to haggle over a bounty"}),
    "scholarly knowledge": better("knowledge", {trained: true, cost: "a swift action"}),
    "sentinel's insight": better("perception", {when: "to avoid surprise or to search"}),
    "soresu": again(UTF, {power: false, defending: true, failed: true}),
    "squad brutality": better("damage", {weapon: weapon => weapon.melee && weapon.alliesBeside}),
    "steady under pressure": better("treat injury"),
    "unlikely shot": better("damage", {per: "encounter"}),

    // Species and class traits
    "animal handler": again("ride"),
    "athletic": again(["climb", "jump"]),
    "bioknowledge": again([LIFE, "treat injury"]),
    "climate adaptation": better(["endurance", "survival"], {when: "against your chosen climate"}),
    "deceptive": again("deception"),
    "deductive reasoning": again("knowledge"),
    "desert dweller": better("survival", {when: "against extreme heat"}),
    "determination": again("any", {per: "encounter", natural: 1}),
    "ecological awareness": better(LIFE),
    "expert jumper": again("jump"),
    "expert pilot": again("pilot"),
    "expert swimmer": again("swim"),
    "frightening visage": better("persuasion", {when: "to intimidate"}),
    "heightened agility": again("acrobatics"),
    "heightened awareness": again("perception"),
    "intimidating presence": again("persuasion", {when: "to intimidate"}),
    "intuitive initiative": again("initiative"),
    "keen force sense": better(UTF, {power: false, when: "to search your feelings or sense the Force"}),
    "master of movement": better(["jump", "acrobatics"], {per: "encounter"}),
    "master saboteur": better("mechanics", {when: "to disable a device or handle explosives"}),
    "musical obfuscation": better("deception", {when: "to convey deceptive information"}),
    "natural camouflage": better("stealth", {when: "to sneak"}),
    "persistent": again("endurance"),
    "pheromonal sensor": again("perception", {when: "to sense deception or influence"}),
    "quick reflexes": again("initiative"),
    "repulsive appearance": better("persuasion", {when: "to intimidate"}),
    "score": better("deception", {when: "against the target you watched"}),
    "silver tongued": better("persuasion"),
    "sneaky": again("stealth", {when: "to sneak"}),
    "soothing voice": again("persuasion"),
    "strength surge": again("any", {abilities: ["str"], checks: ["strength"], per: "encounter", bonus: "str"}),
    "survival instinct": again("survival"),
    "tech savvy": again("knowledge (technology)"),
    "tinkerer": again("mechanics"),
    "warrior culture": again("knowledge (tactics)")
};

/**
 * What somebody else's ability does for an ally's roll. On top of the above:
 *   within, sight  how far away the ally may be, in squares, and whether the two must see each other
 *   per "turn"     is for whoever has the ability. each: once per encounter for every ally
 *   pilot          measured from the vehicle that its owner flies
 *   group          Triangulate: once per encounter for everybody, all against the same target, which they must see
 *   holderTurn     on the turn of whoever has it
 *   hazed          only for those hidden by its owner's Force Haze
 *   check          what its owner has to roll first, which is done for them
 */
export const FOR_ALLIES = {
    "ambush (disgrace talent tree)": better("initiative", {sight: true, direct: true, when: "if they gave up their Standard Action in the surprise round"}),
    "disciplined trickery": again(["deception", "stealth"], {within: 12, sight: true, per: "turn"}),
    "force warning": again("initiative", {within: 12, direct: true}),
    "galactic guidance": again("any", {abilities: ["int", "wis"], except: ["perception"], failed: true, within: 6, per: "encounter",
        check: {skill: "knowledge (galactic lore)", dc: 25, text: "needs their DC 25 Knowledge (Galactic Lore) check, rolled for them"}}),
    "master's orders": better(["any", "attack"], {holderTurn: true, when: "with an action they gave you"}),
    "renowned pilot": better("pilot", {within: 6, pilot: true, each: true}),
    "triangulate": again("attack", {group: true, weapon: weapon => weapon.ranged}),
    "unseen eyes": better("perception", {hazed: true})
};

/** What somebody can do about a roll against them. `landed`: not when they know that it failed anyway. */
export const AGAINST_ENEMIES = {
    "deep-space gambit": {on: ["attack"], keep: "worse", per: "encounter", landed: true},
    "motion of the future": again(["attack", UTF], {power: () => true, ongoing: true, ends: true, landed: true})
};

/** "If you are entitled to a Perception check reroll, you may reroll your Use the Force check instead." */
const INSTEAD = {
    "blend in (spy talent tree)": ["deception", "stealth"],
    "computer language": ["use computer", "persuasion"],
    "cut the red tape": ["gather information", "knowledge (bureaucracy)"],
    "deception awareness": ["perception", UTF],
    "fluidity": ["acrobatics", UTF],
    "force deception": ["deception", UTF],
    "force intuition (jedi guardian talent tree)": ["initiative", UTF],
    "force perception": ["perception", UTF],
    "force persuasion": ["persuasion", UTF],
    "force pilot": ["pilot", UTF],
    "force stealth": ["stealth", UTF],
    "force track": ["survival", UTF],
    "force treatment": ["treat injury", UTF],
    "hotwire": ["use computer", "mechanics"],
    "informer": ["gather information", "perception"],
    "insight of the force": ["knowledge", UTF],
    "instinctive astrogation": ["use computer", UTF],
    "machine empathy": ["mechanics", UTF],
    "spynet agent": ["knowledge (galactic lore)", "gather information"],
    "watchful step": ["initiative", "perception"],
    "white current adept": ["stealth", UTF]
};

/** "Whenever you reroll a Pilot check, you always keep the better result." Savant is for the skill that was chosen. */
const ALWAYS_BETTER = {
    "flawless pilot": "pilot", "forest stalker": "stealth", "hunter's instincts": "perception",
    "perfect intuition": "initiative", "perfect swimmer": "swim"
};

const clean = text => `${text ?? ""}`.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, " ").trim();
/** Two abilities with the same name say in brackets where they are from. */
const lookUp = (table, name) => {
    const full = clean(name);
    return table[full] ?? table[full.replace(/ \((?:near-human|[^()]* talent tree)\)$/, "")];
};

/** @return {string} the plain name of a skill: "K. (Tactics)", "Pilot (Copilot)" and "Athletics (Climb)" are how a sheet shows them */
export const skillName = title => partName(clean(title).replace(/^k\. ?(?=\()/, "knowledge ")
    .replace(/ \((?:pilot|copilot|commander|system operator|systems operator|engineer)\)$/, ""));

/** A merged skill may be used for any of its parts, so what helps with a part is offered, and says what it is for. */
const covers = (on, skill) => on === skill || (on === "knowledge" && skill.startsWith("knowledge")) || isPartOf(on, skill);

/**
 * What a character may use to roll again.
 * @param items {{id: string, name: string, type: string, choices?: string[], active?: boolean, rerolls?: object[]}[]} what
 *     the character has. `active` is whether it was started and still goes on, `rerolls` what the item says itself
 * @param roll.skill {string|null} the plain name of the skill, or of the ability for an ability check, or "damage". Null for an attack
 * @param roll.isSkill {boolean}
 * @param roll.ability {string} such as "str", what the skill goes by
 * @param roll.trained {boolean}
 * @param roll.power {{name: string, tags: string[], fear: boolean}|null} the Force power that is being used
 * @param roll.defending {boolean} it is a Block or a Deflect
 * @param roll.weapon {{name: string, unarmed: boolean, vehicle: boolean, fullAttack: boolean, melee: boolean, ranged: boolean,
 *     lightsaber: boolean, dice: number, alliesBeside: boolean}} for an attack and for damage
 * @param roll.failed {boolean|null} null when the player can't know
 * @param roll.natural {number} what the d20 shows
 * @param roll.forcePoint {boolean} a Force Point was added
 * @param roll.used {string[]} the keys of what was used on this roll before
 * @param more.table {object} where to look: the character's own abilities, FOR_ALLIES or AGAINST_ENEMIES
 * @param more.own {object[]} what whoever rolled has, when `items` are somebody else's
 * @return {object[]} the entries above that apply, each with `key`, `item`, `name` and `keep` as it is for this character
 */
export function rerollsFor(items, roll, {table = REROLLS, own = items} = {}) {
    const has = name => items.some(i => clean(i.name) === name);
    const attack = roll.skill === null;
    const alwaysBetter = !attack && table !== AGAINST_ENEMIES && own.some(i => {
        if (clean(i.name) === "savant") return (i.choices ?? []).some(choice => skillName(choice) === roll.skill);
        const skill = lookUp(ALWAYS_BETTER, i.name);
        return !!skill && skill === roll.skill;
    });
    const swaps = attack || roll.power || table === AGAINST_ENEMIES ? [] : own.map(i => ({item: i, pair: lookUp(INSTEAD, i.name)})).filter(({pair}) => pair?.[1] === roll.skill);

    const offers = [];
    for (const item of items) {
        const entries = [lookUp(table, item.name) ?? [], table === REROLLS ? item.rerolls ?? [] : []].flat();
        entries.forEach((entry, index) => {
            const key = entry.separate ? `${item.id}.${index}` : item.id;
            if (roll.used?.includes(key) || (entry.type && entry.type !== item.type)) return;
            let through = null;
            if (!matches(entry, roll)) {
                // Another skill's reroll, through a talent that lets it count for this one.
                through = swaps.find(({pair}) => !attack && !entry.direct && !entry.on.includes("any") && !entry.on.includes("attack") && !entry.power
                    && entry.on.some(on => covers(on, pair[0]) || covers(pair[0], on)));
                if (!through) return;
            }
            if (entry.failed && roll.failed === false) return;
            if (entry.landed && roll.failed === true) return;
            if (entry.natural && entry.natural !== roll.natural) return;
            if (entry.afterForcePoint && !roll.forcePoint) return;
            if (entry.needs && !has(entry.needs)) return;
            if (entry.ongoing && !item.active) return;
            const parts = attack || through ? [] : entry.on.filter(on => isPartOf(on, roll.skill));
            const when = [parts.length ? `for ${parts.map(part => part.replace(/\b[a-z]/g, c => c.toUpperCase())).join(" or ")}` : "", entry.when].filter(w => !!w).join(", ");
            offers.push({...entry, ...(when ? {when} : {}), key, item: item.id, name: item.name, through: through?.item.name ?? null,
                keep: alwaysBetter ? "better" : entry.keep});
        });
    }
    return offers;
}

function matches(entry, roll) {
    if (roll.skill === null) return entry.on.includes("attack") && (!entry.weapon || entry.weapon(roll.weapon));
    if (roll.skill === "damage") return entry.on.includes("damage") && (!entry.weapon || entry.weapon(roll.weapon));
    const any = entry.on.includes("any") && roll.isSkill;
    if (entry.checks?.includes(roll.skill)) return true;
    if (!any && !entry.on.some(on => covers(on, roll.skill))) return false;
    if (entry.except?.includes(roll.skill)) return false;
    if (entry.abilities && !entry.abilities.includes(roll.ability)) return false;
    if (entry.trained !== undefined && entry.trained !== !!roll.trained) return false;
    if (typeof entry.power === "function" && !(roll.power && entry.power(roll.power))) return false;
    if (entry.power === false && roll.power) return false;
    return !entry.defending || !!roll.defending;
}

/** @return {string} which of the two results counts, in words */
export const keepText = keep => ({new: "the new result counts, even if it is worse", better: "the better result counts",
    worse: "the worse result counts", higher: "the better result counts", lower: "the lower result counts"})[keep];
