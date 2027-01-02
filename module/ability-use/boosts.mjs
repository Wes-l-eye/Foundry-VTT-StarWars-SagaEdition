/**
 * What abilities and Force powers give in numbers while they last, and to whom. The descriptions say it in words; this
 * is the part that is worked out for the player. Nothing here touches the interface or Foundry.
 *
 * An entry has:
 *   to          "self" (default), "allies", "selfAndAllies", "enemies" or "target" (the one selected target)
 *   within      squares around the user; `sight`: only those in line of sight
 *   holds       those affected lose it when they leave that range or sight; `whileUp`: when the user goes down
 *   against     true when it is about one opponent, who has to be selected
 *   ending      a key of ENDINGS, when the description doesn't say it; `rounds`: {rounds, ability} instead;
 *               `keeps`: it has no end, not even a rest
 *   force       costs a Force Point
 *   needs       what the player has to roll first
 *   choices     [{name, text, give, force}] when there is something to choose
 *   area        what it puts on the map: {label, look, color, does}, with `aura` squares around the user or a place of
 *               `squares` by `squares`. See area/area-rules.mjs for `does`
 *   give        what it does:
 *     attack, damage, skill   for the window before a roll; damage may have dice
 *     type                    bonuses of the same type don't add up
 *     when                    "melee" or "unarmed": only for those attacks
 *     next                    used up by the first roll it counts for
 *     reflex                  only against the opponent it is about; `dodge` when it goes with the Dexterity bonus
 *     resist                  damage reduction against energy
 *     suppress                types of bonuses that stop counting; `attackOnly`: for attacks
 *     changes                 ordinary changes, for what always counts
 */
import {TEAM_BONUS, TEAM_FEATS} from "./nearby-rules.mjs";

const change = (key, value) => ({key, type: "add", value: `${value}`});
const DEFENSES = {Reflex: "reflexDefenseBonus", Fortitude: "fortitudeDefenseBonus", Will: "willDefenseBonus"};
const allDefenses = value => Object.values(DEFENSES).map(key => change(key, value));

const rage = ({has}) => ({
    give: {
        attack: has("Dreadful Rage") ? 5 : 2, damage: has("Dreadful Rage") ? "5" : "2", type: "Rage", when: "melee",
        changes: has("Powerful Rage") ? [change("skillBonus", "str:4")] : []
    }
});

/** Take from one defense to add to another. */
const shiftDefense = (penalty, bonus) => () => ({
    ending: "nextTurnStart",
    choices: Object.keys(DEFENSES).flatMap(up => Object.keys(DEFENSES).filter(down => down !== up).map(down => ({
        name: `${up} +${bonus}, ${down} -${penalty}`, text: "Until the start of your next turn.",
        give: {changes: [change(DEFENSES[up], bonus), change(DEFENSES[down], -penalty)]}
    })))
});

const ABILITIES = {
    "Rage": rage,
    "Channel Anger": a => ({...rage(a), force: true, rounds: {rounds: 5, ability: "con"}}),
    "Channel Rage": () => ({give: {changes: [change("willDefenseBonus", 5)]}}),
    "Dodge": () => ({against: true, ending: "encounter", give: {reflex: 1, dodge: true}}),
    "Hunter's Target": ({classLevel}) => ({against: true, ending: "encounter", give: {damage: `${classLevel("Bounty Hunter")}`}}),
    "Battle Meditation": () => ({
        to: "selfAndAllies", within: 6, holds: true, whileUp: true, force: true, ending: "encounter", give: {attack: 1, type: "insight"}
    }),
    "Born Leader": ({has}) => ({
        to: "allies", sight: true, holds: !has("Distant Command"), whileUp: true, ending: "encounter", give: {attack: 1, type: "insight"}
    }),
    "Inspire Confidence": () => ({
        to: "allies", sight: true, whileUp: true, ending: "encounter", give: {attack: 1, skill: 1, type: "morale"}
    }),
    // Only against fear, which nothing in the system tells apart. The icon reminds the table.
    "Fearless Leader": () => ({to: "allies", sight: true, holds: true, whileUp: true, ending: "encounter", give: {}}),
    "Assault Tactics": () => ({
        to: "selfAndAllies", sight: true, against: true, ending: "nextTurnStart",
        needs: "a DC 15 Knowledge (Tactics) check", give: {damage: "1d6"}
    }),
    "Cover Fire": () => ({to: "allies", within: 6, ending: "nextTurnStart", give: {changes: [change("reflexDefenseBonus", 1)]}}),
    "Ignite Fervor": ({level}) => ({to: "target", ending: "encounter", give: {damage: `${level}`, next: true}}),
    "Motion of the Future": () => ({ending: "nextTurnEnd", needs: "one use of Farseeing from your suite", give: {}}),
    "Skilled Advisor": () => ({
        to: "target", ending: "encounter", choices: [
            {name: "+5 on the next skill check", text: "", give: {skill: 5, next: true}},
            {name: "+10 on the next skill check", text: "Costs a Force Point.", force: true, give: {skill: 10, next: true}}
        ]
    }),
    "Walk the Line": () => ({to: "enemies", within: 6, sight: true, holds: "sight", ending: "nextTurnStart", give: {changes: allDefenses(-2)}}),
    "Disruptive": () => ({to: "enemies", sight: true, ending: "nextTurnStart", give: {suppress: ["morale", "insight"]}}),
    "Outmaneuver": () => ({
        to: "enemies", sight: true, ending: "nextTurnStart", needs: "a DC 15 Knowledge (Tactics) check",
        give: {suppress: ["competence", "insight", "morale"], attackOnly: true}
    }),
    "Fool's Luck": () => ({
        force: true, ending: "encounter", choices: [
            {name: "+1 on attack rolls", text: "", give: {attack: 1, type: "competence"}},
            {name: "+5 on skill checks", text: "", give: {skill: 5, type: "competence"}},
            {name: "+1 to all defenses", text: "", give: {changes: allDefenses(1)}}
        ]
    }),
    "Shift Defense I": shiftDefense(2, 1),
    "Shift Defense II": shiftDefense(5, 2),
    "Shift Defense III": () => ({
        ending: "nextTurnStart",
        choices: Object.keys(DEFENSES).map(up => ({
            name: `${up} +5, the others -5`, text: "Until the start of your next turn.",
            give: {changes: Object.keys(DEFENSES).map(name => change(DEFENSES[name], name === up ? 5 : -5))}
        }))
    }),
    "Force Talisman": () => ({
        force: true, keeps: true, choices: Object.keys(DEFENSES).map(name => ({
            name: `${name} Defense`, text: "+1 while you carry the talisman.", give: {changes: [change(DEFENSES[name], 1)]}
        }))
    }),
    "Greater Force Talisman": () => ({force: true, keeps: true, give: {changes: allDefenses(1)}})
};

/** The first number with a plus in what a Force power's result says. */
const plusIn = text => Number(/\+(\d+)/.exec(text)?.[1]) || 0;
const diceIn = text => Number(/(\d+)d6/.exec(text)?.[1]) || 0;

/** Hatred and Force Light: everybody near who starts a turn there is hurt and weakened. */
const harmfulAura = ({label, look, color, only, changes, penaltyText}) => ({text, spent}) => ({
    ending: label === "Hatred" ? "nextTurnEnd" : "nextTurnStart", point: "+1d6 damage", give: {},
    area: {label, look, color, aura: 6, does: {
        damage: `${diceIn(text) + (spent ? 1 : 0)}d6`, damageType: "Force", turn: true, only, penalty: {changes, text: penaltyText}
    }}
});

/** `point` is what a Force Point adds, for the button on the card. */
const POWERS = {
    "Battle Strike": ({text, spent}) => ({
        ending: "nextTurnEnd", point: "+2d6 damage",
        give: {attack: 1, damage: `${diceIn(text) + (spent ? 2 : 0)}d6`, type: "Force", next: true}
    }),
    "Dark Rage": ({text, spent}) => ({
        ending: spent ? "encounter" : "thisTurn", point: "until the end of the encounter",
        give: {attack: plusIn(text), damage: `${plusIn(text)}`, type: "Rage", when: "melee"}
    }),
    "Surge": ({text, spent}) => {
        const squares = Number(/increases by (\d+) squares/i.exec(text)?.[1]) || 0;
        return {
            ending: "nextTurnStart", point: "+10 on Jump and 2 squares",
            give: {changes: [change("skillBonus", `jump:${plusIn(text) + (spent ? 10 : 0)}`), change("speedBonus", squares + (spent ? 2 : 0))]}
        };
    },
    "Concentration": ({spent}) => ({
        ending: "thisTurn", point: "+10 instead of +5", give: {attack: spent ? 10 : 5, skill: spent ? 10 : 5, type: "Force", next: true}
    }),
    "Convection": ({text}) => ({ending: "nextTurnStart", give: {damage: `${diceIn(text)}d6`, when: "unarmed"}}),
    "Conduction": ({text}) => ({ending: "nextTurnStart", give: {damage: `${diceIn(text)}d6`, when: "unarmed"}}),
    "Energy Resistance": ({text}) => ({ending: "nextTurnStart", give: {resist: Number(/Damage Reduction (\d+)/i.exec(text)?.[1]) || 0}}),
    "Prescience": ({text}) => ({
        against: true, ending: "nextTurnEnd", give: {attack: plusIn(text), reflex: plusIn(text), type: "insight"}
    }),
    "Circle of Shelter": ({text}) => ({
        to: "selfAndAllies", within: 1, ending: "nextTurnEnd", give: {changes: [change("reflexDefenseBonus", plusIn(text))]}
    }),
    "Cloak": () => ({ending: "nextTurnStart", give: {changes: [change("concealment", 2)]}}),
    "Hatred": harmfulAura({
        label: "Hatred", look: "hatred", color: "#a01414", only: "others", changes: allDefenses(-1), penaltyText: "-1 to all defenses"
    }),
    "Force Light": harmfulAura({
        label: "Force Light", look: "light", color: "#ffe08a", only: "darkSide", changes: [change("toHitModifier", -1)], penaltyText: "-1 to hit"
    }),
    "Force Storm": ({text, spent}) => ({
        ending: "nextTurnEnd", point: "+2d6 damage", give: {},
        area: {label: "Force Storm", look: "storm", color: "#4a78b8", squares: Number(/(\d+) ?x ?\d+/i.exec(text)?.[1]) || 3, does: {
            conceals: 1, damage: `${diceIn(text) + (spent ? 2 : 0)}d6`, damageType: "Acid", enters: true, turn: true
        }}
    })
};

const nameOf = item => `${item?.name ?? ""}`.trim();

/**
 * @param item {{type: string, name: string}}
 * @param a.has {function(string): boolean} whether the user has a feat or talent
 * @param a.level {number} character level of whoever gets it
 * @param a.classLevel {function(string): number}
 * @param a.text {string} for a Force power: what this result gives
 * @param a.spent {boolean} for a Force power: a Force Point was spent on it
 */
export function boostOf(item, {has = () => false, level = 0, classLevel = () => 0, text = "", spent = false} = {}) {
    const table = item?.type === "forcePower" ? POWERS : (["feat", "talent", "trait"].includes(item?.type) ? ABILITIES : {});
    const make = Object.hasOwn(table, nameOf(item)) ? table[nameOf(item)] : null;
    return make ? {to: "self", ...make({has, level, classLevel, text, spent})} : null;
}

export const hasBoost = item => !!boostOf(item);

const sameType = (a, b) => a.type && a.type === b.type;

/**
 * What of all this counts for one roll, as options for the window.
 * @param boosts {{id, name, give, against, hits, note, onSheet}[]} what is going on for whoever rolls. `hits` says for a boost against
 *     one opponent whether that is the target: true, false, or null when it isn't known
 * @param roll {{kind: "attack"|"skill", melee: boolean, unarmed: boolean}}
 */
export function boostOptions(boosts, roll) {
    const attack = roll.kind === "attack";
    const suppressed = new Set(boosts.filter(b => attack || !b.give.attackOnly).flatMap(b => b.give.suppress ?? []));
    const fits = boosts.map(b => ({
        ...b, type: b.give.type ?? "",
        bonus: Number(attack ? b.give.attack : b.give.skill) || 0,
        damage: attack && !/^0(d\d+)?$/.test(b.give.damage ?? "0") ? `${b.give.damage}` : ""
    })).filter(b => (b.bonus || b.damage) && !suppressed.has(b.type) && b.hits !== false
        && !(b.give.when === "melee" && !roll.melee) && !(b.give.when === "unarmed" && !roll.unarmed));
    const flat = b => /d/.test(b.damage) ? 0 : Number(b.damage) || 0;
    return fits.map((b, i) => {
        // Of bonuses with the same type only the best one counts, and the first of equal ones.
        const better = value => fits.find((other, j) => j !== i && sameType(other, b)
            && (value(other) > value(b) || (value(other) === value(b) && j < i)));
        const bonus = b.bonus && !better(o => o.bonus) ? b.bonus : 0;
        const damage = b.damage && (/d/.test(b.damage) || !better(flat)) ? b.damage : "";
        // A team feat is already on the sheet, so only what goes beyond that is left to add.
        const more = bonus - (bonus > 0 ? Math.max(0, ...fits.filter(o => o === b || sameType(o, b)).map(o => o.onSheet ?? 0)) : 0);
        const beyond = bonus > 0 ? Math.max(more, 0) : bonus;
        return {
            id: `boost-${b.id}`, label: b.name, boost: b.id, usedUp: !!b.give.next, shots: 1, checked: b.hits !== null && !b.ask,
            note: [b.note ?? "", damage ? `+${damage} damage` : "", b.type ? `${b.type} bonus` : "", b.hits === null ? `against ${b.against}` : ""]
                .filter(s => !!s).join(", "),
            attack: beyond ? [{label: b.name, value: `${beyond > 0 ? "+" : ""}${beyond}`}] : [],
            damage: damage ? [{label: b.name, value: `+${damage}`}] : []
        };
    }).filter(option => option.attack.length || option.damage.length);
}

/* -------------------------------------------- */
/*  Feats and talents that always count         */
/* -------------------------------------------- */

/** Changes that a feat or talent makes by its name, because the compendium entry has none. */
const ALWAYS = {
    "Strong in the Force": [change("forceDieSize", 8)],
    "Expert Grappler": [change("grappleBonus", 2)],
    ...Object.fromEntries(Object.entries(TEAM_FEATS).map(([feat, skill]) => [feat, [change("skillBonus", `${skill}:${TEAM_BONUS}`)]])),
    "Fortified Body": ["Disease", "Poison", "Radiation"].map(name => change("immunity", name))
};

/** Characters keep the copy they were made with, so this also helps those that exist already. */
export function changesByName(item) {
    if (!["feat", "talent"].includes(item?.type) || !Object.hasOwn(ALWAYS, nameOf(item))) return [];
    const own = Object.values(item.system?.changes ?? {}).map(c => c?.key);
    return ALWAYS[nameOf(item)].filter(c => !own.includes(c.key));
}

const MULTIATTACK = {
    "Pistols": ["pistols"], "Rifles": ["rifles"], "Heavy Weapons": ["heavy weapons"], "Lightsabers": ["lightsabers"],
    "Advanced Melee Weapons": ["advanced melee weapons"], "Exotic Weapons": ["exotic"],
    "Simple Weapons": ["simple weapons", "simple melee weapons", "simple ranged weapons"]
};

/**
 * How much Multiattack Proficiency takes off the penalty of a full attack with this weapon.
 * @param talents {string[]} names of the attacker's talents, once for each time they were taken
 * @param types {string[]} what the weapon counts as
 * @param penalty {number} the whole penalty, which can't become a bonus
 */
export function multiattackRelief(talents, types, penalty) {
    const known = types.map(t => `${t}`.toLowerCase());
    const times = talents.filter(name => {
        const group = /^Multiattack Proficiency \(([^)]+)\)/.exec(`${name}`)?.[1];
        return MULTIATTACK[group]?.some(type => known.includes(type));
    }).length;
    return Math.min(times * 2, Math.max(-penalty, 0));
}
