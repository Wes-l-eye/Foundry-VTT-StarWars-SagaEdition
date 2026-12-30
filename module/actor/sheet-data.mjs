import {Attack} from "./attack/attack.mjs";
import {mountStation} from "./data/legacy.mjs";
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
            {name: "Fight Defensively", text: "Trade accuracy, or your attacks, for a better Reflex Defense until your next turn.",
                buttons: [{id: "fightDefensively", label: "-5 on attacks"}, {id: "totalDefense", label: "No attacks"}]},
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
            {name: "Second Wind", text: "At half hit points or less, regain some of them. Once per encounter.",
                buttons: [{action: "second-wind", label: "Catch a second wind"}]},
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

/** What the crew of a vehicle can do, by the action it takes. */
export const VEHICLE_ACTIONS = [
    {
        id: "standard", short: "Std", label: "Standard", actions: [
            {name: "Attack", text: "A pilot or gunner fires one weapon mounted at their station."},
            {name: "Attack Run", text: "The pilot moves the vehicle in a straight line and attacks along the way."},
            {name: "Ram", text: "The pilot drives the vehicle into a target. Both can be damaged."}
        ]
    },
    {
        id: "move", short: "Mov", label: "Move", actions: [
            {name: "Move", text: "The pilot moves the vehicle up to its speed."}
        ]
    },
    {
        id: "swift", short: "Swf", label: "Swift", actions: [
            {name: "Increase Speed", text: "The pilot pushes the engines for extra speed, with a Pilot check."},
            {name: "Recharge Shields", text: "Restore some of the shield rating, with a check that takes several swift actions."},
            {name: "Reroute Power", text: "Move the vehicle up one step on the condition track, with a check that takes several swift actions."}
        ]
    },
    {
        id: "full", short: "Full", label: "Full Round", actions: [
            {name: "All-Out Movement", text: "The pilot moves the vehicle much further than normal and does nothing else."}
        ]
    }
];

export const isVehicle = actor => ["vehicle", "npc-vehicle"].includes(actor.type);

/** Weapons mounted at stations other than the pilot's and the gunners', which the sheet lists on their own. */
export function prepareVehicleStations(actor) {
    const stations = new Map();
    for (const item of actor.itemTypes.vehicleSystem) {
        const station = mountStation(item.system.equipped);
        if (!station || ["Pilot", "Gunner"].includes(station.position)) continue;
        const id = item.system.equipped;
        if (!stations.has(id)) stations.set(id, {id, name: station.position, items: []});
        stations.get(id).items.push(item);
    }
    return [...stations.values()];
}

/** Who fires a vehicle's weapon, e.g. "Gunner 0: Expert crew". */
function crewLabel(attack) {
    const station = mountStation(attack.item?.system.equipped);
    if (!station) return "";
    const place = station.position === "Gunner" ? `Gunner ${station.slot}` : station.position;
    const operator = attack.operator;
    if (operator?.documentName === "Actor") return `${place}: ${operator.name}`;
    return operator?.name && operator.name !== "-" ? `${place}: ${operator.name} crew` : place;
}

/** The steps of the condition track, with where the actor is on it. */
export function conditionsFor(actor) {
    const at = CONDITIONS.findIndex(c => c.value === `${actor.condition ?? 0}`);
    return CONDITIONS.map((c, i) => ({...c, active: i === at, passed: i < at}));
}

export const plainSpeed = actor => `${actor.speed ?? ""}`.replace(/^Base Speed\s*/i, "");

export function prepareSidebar(actor) {
    const vehicle = isVehicle(actor);
    const {defense, skills} = actor.system;
    const defenses = ["reflex", "fortitude", "will"].filter(key => defense?.[key] && !defense[key].skip && !(vehicle && key === "will")).map(key => {
        const d = defense[key];
        const pieces = [["Base", 10], ["Level or armor", d.armorBonus], ["Ability", d.abilityBonus], ["Class", d.classBonus], ["Misc", d.miscBonus]];
        return {
            label: key.titleCase(),
            total: d.total,
            tooltip: pieces.filter(([, value]) => Number(value)).map(([name, value]) => `${name} ${value}`).join(", ")
        };
    });
    const max = Number(actor.health?.max) || 0;
    const rolls = [];
    const quickSkills = vehicle
        ? [["Initiative (Pilot)", "Initiative"], ["Pilot (Pilot)", "Pilot"]]
        : [["Initiative", "Initiative"], ["Perception", "Perception"]];
    for (const [name, label] of quickSkills) {
        const skill = Object.entries(skills ?? {}).find(([key]) => key.toLowerCase() === name.toLowerCase())?.[1];
        if (!skill) continue;
        const value = signed(Number(skill.value) || 0);
        rolls.push({label, value, formula: `1d20 ${value}`, variable: skill.variable});
    }
    const quickBonuses = vehicle ? [["Grapple", actor.grapple]] : [["Base Attack", actor.baseAttackBonus], ["Grapple", actor.grapple]];
    for (const [label, bonus] of quickBonuses) {
        const value = signed(Number(bonus) || 0);
        rolls.push({label, value, formula: `1d20 ${value}`});
    }
    const notices = (actor.warnings?.length ?? 0) + (actor.errors?.length ?? 0);
    return {
        notices: notices ? `${notices} ${notices === 1 ? "thing" : "things"} to check on this ${vehicle ? "vehicle" : "character"}` : "",
        isVehicle: vehicle,
        healthPercent: max ? Math.round(Math.min(Math.max(Number(actor.health.value) / max, 0), 1) * 100) : 0,
        defenses,
        flatFooted: defense?.reflex?.defenseModifiers?.find(m => /flat/i.test(m.name) && !m.skip)?.total,
        conditions: conditionsFor(actor),
        rolls,
        speed: vehicle ? actor.system.vehicle?.speed?.characterScale || "-" : plainSpeed(actor)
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
            tags: [isVehicle(actor) ? crewLabel(attack) : "", attack.rangeDisplay, ...`${attack.type ?? ""}`.split(",")].map(t => `${t ?? ""}`.trim()).filter(t => !!t).distinct(),
            hasAmmunition: attack.hasAmmunition,
            ammunition: attack.hasAmmunition ? attack.ammunition.current : [],
            modes: attack.modes,
            notesHTML: attack.notesHTML,
            toggleId,
            open: !!toggles[toggleId]
        };
    });
}
