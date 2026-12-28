import {Attack} from "./attack/attack.mjs";
import {plainFormula, signed} from "../roll/roll-parts.mjs";

/** Prepares what the character sheet's sidebar and Actions tab show. */

const CONDITIONS = [
    {value: "0", label: "OK", title: "Normal"},
    {value: "-1", label: "-1", title: "-1 to defenses, attacks, ability checks and skill checks"},
    {value: "-2", label: "-2", title: "-2 to defenses, attacks, ability checks and skill checks"},
    {value: "-5", label: "-5", title: "-5 to defenses, attacks, ability checks and skill checks"},
    {value: "-10", label: "-10", title: "-10 to defenses, attacks, ability checks and skill checks, and half speed"},
    {value: "OUT", label: "Out", title: "Unconscious or disabled"}
];

/** The basic things anyone can do on a turn, so players do not need the book open for them. */
export const COMBAT_ACTIONS = [
    {
        id: "standard", short: "Std", label: "Standard", actions: [
            {name: "Attack", text: "Make one melee or ranged attack."},
            {name: "Aid Another", text: "Help an ally's attack or check, or hinder an enemy's attack."},
            {name: "Charge", text: "Move in a straight line and make one melee attack at the end, leaving yourself more open to attack."},
            {name: "Fight Defensively", text: "Trade accuracy, or your attacks, for a better Reflex Defense until your next turn."},
            {name: "Grab or Grapple", text: "Hold on to an adjacent enemy."}
        ]
    },
    {
        id: "move", short: "Mov", label: "Move", actions: [
            {name: "Move", text: "Move up to your speed."},
            {name: "Withdraw", text: "Step out of a threatened square without provoking for that first square."},
            {name: "Draw or Holster", text: "Ready a weapon or put it away."},
            {name: "Stand Up", text: "Get up from prone."}
        ]
    },
    {
        id: "swift", short: "Swf", label: "Swift", actions: [
            {name: "Aim", text: "Spend two swift actions in a row to ignore your target's cover on your next ranged attack."},
            {name: "Second Wind", text: "At half hit points or less, regain some of them. Once per encounter."},
            {name: "Recover", text: "Spend three swift actions, over one or more turns, to move up one step on the condition track."}
        ]
    },
    {
        id: "full", short: "Full", label: "Full Round", actions: [
            {name: "Full Attack", text: "Make every attack that your weapons and feats allow. Uses your whole turn."},
            {name: "Run", text: "Move much further than normal in a straight line."}
        ]
    }
];

export function prepareSidebar(actor) {
    const {defense, skills} = actor.system;
    const defenses = ["reflex", "fortitude", "will"].filter(key => defense?.[key] && !defense[key].skip).map(key => {
        const d = defense[key];
        const pieces = [["Base", 10], ["Level or armor", d.armorBonus], ["Ability", d.abilityBonus], ["Class", d.classBonus], ["Misc", d.miscBonus]];
        return {
            label: key.titleCase(),
            total: d.total,
            tooltip: pieces.filter(([, value]) => Number(value)).map(([name, value]) => `${name} ${value}`).join(", ")
        };
    });
    const max = Number(actor.health?.max) || 0;
    const current = `${actor.condition ?? 0}`;
    const at = CONDITIONS.findIndex(c => c.value === current);
    const rolls = [];
    for (const [name, label] of [["Initiative", "Initiative"], ["Perception", "Perception"]]) {
        const skill = Object.entries(skills ?? {}).find(([key]) => key.toLowerCase() === name.toLowerCase())?.[1];
        if (!skill) continue;
        const value = signed(Number(skill.value) || 0);
        rolls.push({label, value, formula: `1d20 ${value}`, variable: skill.variable});
    }
    for (const [label, bonus] of [["Base Attack", actor.baseAttackBonus], ["Grapple", actor.grapple]]) {
        const value = signed(Number(bonus) || 0);
        rolls.push({label, value, formula: `1d20 ${value}`});
    }
    const notices = (actor.warnings?.length ?? 0) + (actor.errors?.length ?? 0);
    return {
        notices: notices ? `${notices} ${notices === 1 ? "thing" : "things"} to check on this character` : "",
        healthPercent: max ? Math.round(Math.min(Math.max(Number(actor.health.value) / max, 0), 1) * 100) : 0,
        defenses,
        flatFooted: defense?.reflex?.defenseModifiers?.find(m => /flat/i.test(m.name) && !m.skip)?.total,
        conditions: CONDITIONS.map((c, i) => ({...c, active: i === at, passed: i < at})),
        rolls,
        speed: `${actor.speed ?? ""}`.replace(/^Base Speed\s*/i, "")
    };
}

export function prepareStrikes(actor) {
    const toggles = actor.system.toggles ?? {};
    return actor.attack.attacks.filter(attack => !attack.hide).map((attack, id) => {
        const attackRoll = attack.attackRoll;
        const damageRoll = attack.damageRoll;
        const toggleId = `attack-${id}`;
        return {
            source: attack,
            key: attack.attackKey,
            name: attack.name,
            img: attack.item?.img || actor.img,
            bonus: attackRoll ? plainFormula(attackRoll).replace(/^1d20\s*/, "").replace(/\s/g, "") || "+0" : "",
            damage: damageRoll ? plainFormula(damageRoll) : "",
            attackFormula: attackRoll?.formattedFormula,
            damageFormula: damageRoll?.formattedFormula,
            critical: attack.critical,
            area: attack.targetType.type !== Attack.TARGET_TYPES.SINGLE_TARGET,
            tags: [attack.rangeDisplay, ...`${attack.type ?? ""}`.split(",")].map(t => `${t ?? ""}`.trim()).filter(t => !!t).distinct(),
            hasAmmunition: attack.hasAmmunition,
            ammunition: attack.hasAmmunition ? attack.ammunition.current : [],
            modes: attack.modes,
            notesHTML: attack.notesHTML,
            toggleId,
            open: !!toggles[toggleId]
        };
    });
}
