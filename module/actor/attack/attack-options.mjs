import {Attack} from "./attack.mjs";
import {getPossibleProficiencies, getProficiencyBonus, hasWeaponTalent, isLightsaber, isMelee, isRanged} from "../attack-handler.mjs";
import {compareSizes, getSize} from "../size.mjs";
import {hasStatus, isDeniedDexterity} from "../situation.mjs";
import {getInheritableAttribute} from "../../attribute-helper.mjs";
import {getDistance} from "../../common/util.mjs";
import {ENDINGS} from "../../active-effect/effect-ending.mjs";
import {featOptions, hitEffects} from "../../roll/feat-options.mjs";
import {splitTerms} from "../../roll/roll-parts.mjs";

const FLAG = "attackOption";

/** Only one way to defend counts at a time. */
const DEFENDING = ["fightDefensively", "meleeDefense", "totalDefense"];

const IMAGES = {
    powerAttack: "icons/svg/sword.svg",
    powerBlast: "icons/svg/explosion.svg",
    charge: "icons/svg/wingfoot.svg",
    skirmisher: "icons/svg/walk.svg",
    fightDefensively: "icons/svg/mage-shield.svg",
    meleeDefense: "icons/svg/mage-shield.svg",
    totalDefense: "icons/svg/holy-shield.svg"
};

const optionEffects = actor => actor?.effects?.filter(e => !!e.flags?.swse?.[FLAG]) ?? [];

/** The started fight this actor is in. game.combat is empty for a moment while the tracker is drawn again. */
export const currentFight = actor => !actor?.uuid ? undefined
    : game.combats.find(combat => combat.started && combat.combatants.some(c => c.actor?.uuid === actor.uuid));

export const isFighting = actor => !!currentFight(actor);

/** What was chosen earlier this round, by option id: an amount, or true. */
function currentOptions(actor) {
    const current = {};
    if (!isFighting(actor)) return current;
    for (const effect of optionEffects(actor)) {
        if (effect.disabled || effect.duration?.expired) continue;
        const {[FLAG]: id, amount, twoHands} = effect.flags.swse;
        current[id] = Number(amount) || true;
        if (twoHands) current.twoHands = true;
    }
    return current;
}

export const featNames = actor => (actor?.items ?? []).filter(i => ["feat", "talent"].includes(i.type)).map(i => i.name);

export const hasFeat = (actor, name) => featNames(actor).some(n => n.trim().toLowerCase() === name.toLowerCase());

function isTrained(actor, name) {
    return Object.entries(actor?.system?.skills ?? {}).some(([key, skill]) => key.toLowerCase() === name && !!skill?.trained);
}

/** What the defense and the feats that go with it change while this option lasts. */
function lastingChanges(actor, {id, reflex}) {
    const changes = [];
    const dodge = DEFENDING.includes(id);
    if (reflex) changes.push({key: dodge ? "bonusDodgeReflexDefense" : "reflexDefenseBonus", type: "add", value: `${reflex}`});
    if (id === "fightDefensively" || id === "totalDefense") {
        // Resolute Stance is a morale bonus and Wary Defender a competence bonus, so they add up.
        const wary = hasFeat(actor, "Wary Defender") ? 2 : 0;
        const will = wary + (hasFeat(actor, "Resolute Stance") ? (id === "totalDefense" ? 5 : 2) : 0);
        if (wary) changes.push({key: "fortitudeDefenseBonus", type: "add", value: `${wary}`});
        if (will) changes.push({key: "willDefenseBonus", type: "add", value: `${will}`});
    }
    return changes;
}

function describe({id, amount, reflex}) {
    const defense = reflex ? `${reflex < 0 ? "-" : "+"}${Math.abs(reflex)} Reflex Defense` : "";
    const text = {
        powerAttack: `-${amount} on melee attacks and more melee damage`,
        powerBlast: `-${amount} on ranged attacks and +${amount} ranged damage`,
        meleeDefense: `-${amount} on attacks, ${defense}`,
        fightDefensively: `-5 on attacks, ${defense}`,
        totalDefense: `No attacks, ${defense}`,
        charge: defense,
        skirmisher: "+1 on attacks"
    }[id];
    return `<p>${text} until the start of the next turn.</p>`;
}

async function replaceOption(actor, option, replaced) {
    const old = optionEffects(actor).filter(e => replaced.includes(e.flags.swse[FLAG])).map(e => e.id);
    if (old.length) await actor.deleteEmbeddedDocuments("ActiveEffect", old);
    if (!option) return;
    await actor.createEmbeddedDocuments("ActiveEffect", [{
        name: option.amount ? `${option.label} (-${option.amount})` : option.label,
        img: IMAGES[option.id],
        description: describe(option),
        duration: {...ENDINGS.nextTurnStart},
        changes: lastingChanges(actor, option),
        flags: {swse: {[FLAG]: option.id, amount: option.amount, twoHands: option.twoHands}}
    }]);
}

/**
 * Some choices count until the attacker's next turn starts. During a fight they are kept as effects, so everyone can
 * see them, they change the defenses, and they end on time.
 * @param options {object[]} everything that was offered
 * @param lasting {object[]} the chosen ones, see resolveOptions
 */
export async function rememberOptions(actor, options, lasting) {
    if (!isFighting(actor) || !actor.isOwner) return;
    const current = currentOptions(actor);
    for (const option of options.filter(o => !!o.lasts)) {
        const chosen = lasting.find(l => l.id === option.id);
        // A charge that was not made this time does not take back the one before it.
        if (!chosen && (option.lasts === "add" || !current[option.id])) continue;
        if (chosen && option.lasts === "keep" && current[option.id] === (chosen.amount || true)
            && (!option.canGrip || !!current.twoHands === chosen.twoHands)) continue;
        await replaceOption(actor, chosen, chosen && option.group === "defend" ? DEFENDING : [option.id]);
    }
}

/** Fight defensively or make no attacks at all, from the character sheet. The same choice again ends it. */
export async function defend(actor, id) {
    if (!isFighting(actor)) {
        ui.notifications.warn(`${actor.name} has to be in a fight that has started. It ends at the start of their next turn.`);
        return;
    }
    if (currentOptions(actor)[id]) return replaceOption(actor, null, DEFENDING);
    const total = id === "totalDefense";
    const trained = isTrained(actor, "acrobatics");
    await replaceOption(actor, {
        id, label: total ? "Total Defense" : "Fight Defensively", reflex: total ? (trained ? 10 : 5) : (trained ? 5 : 2)
    }, DEFENDING);
}

/** Attacking gives up the defense of somebody who makes no attacks. */
export async function endTotalDefense(actor) {
    if (!actor?.isOwner || !currentOptions(actor).totalDefense) return;
    await replaceOption(actor, null, ["totalDefense"]);
    ui.notifications.info(`${actor.name} attacks, so Total Defense is over.`);
}

/** How much larger the weapon is than its wielder. Someone without a species counts as Medium. */
const sizeDifference = (actor, item) => compareSizes(getSize(actor) || "Medium", getSize(item));

function isTwoHanded(actor, item) {
    const size = sizeDifference(actor, item);
    if (size === 1) return true;
    return size === 0 && getInheritableAttribute({entity: item, attributeKey: "grip", reduce: "VALUES"}).includes("two handed");
}

function tokenOf(actor) {
    if (actor?.isToken) return actor.token;
    const tokens = canvas.tokens?.placeables.filter(t => !!actor && t.actor === actor) ?? [];
    return (tokens.find(t => t.controlled) ?? tokens[0])?.document;
}

/** How many squares one token has to reach to the other: 1 is adjacent. */
function squaresBetween(a, b) {
    const grid = canvas.grid.size;
    // 0 where the two overlap in this direction, otherwise the squares to go
    const steps = (at, size, other, otherSize) => {
        const gap = Math.round(Math.max(other - (at + size * grid), at - (other + otherSize * grid)) / grid);
        return gap < 0 ? 0 : gap + 1;
    };
    const x = steps(a.x, a.width, b.x, b.width);
    const y = steps(a.y, a.height, b.y, b.height);
    const height = Math.round(Math.abs((a.elevation || 0) - (b.elevation || 0)) / (canvas.grid.distance || 1));
    return Math.max(1, x <= 1 && y <= 1 ? 1 : getDistance({x, y}, {x: 0, y: 0}), height);
}

const canFight = actor => !!actor && !hasStatus(actor, "conditionHelpless", "dead", "unconscious") && !(Number(actor.system?.health?.value) <= 0);

/** Is one of the attacker's allies next to this target? */
function allyIsAdjacent(attacker, target) {
    if (!attacker || !target || !attacker.disposition || attacker.disposition === target.disposition) return false;
    return canvas.tokens.placeables.map(t => t.document).some(other => other !== attacker && other !== target && !other.hidden
        && other.disposition === attacker.disposition && canFight(other.actor) && squaresBetween(other, target) <= 1);
}

function weaponTypesOf(attack) {
    const types = getPossibleProficiencies(attack.operator, attack.item);
    return attack.item.type === "vehicleSystem" ? [...types, "Heavy Weapons"] : types;
}

/** What can be chosen for this attack. */
export function attackOptions(attack, {remembered, fullAttack = false} = {}) {
    const item = attack.item;
    const attacker = attack.operator;
    if (!item || !attacker) return [];
    const vehicleWeapon = item.type === "vehicleSystem";
    const melee = !vehicleWeapon && isMelee(item);
    const die = splitTerms(attack.damageRoll?.terms ?? [])[0]?.terms.find(term => term.faces);
    const current = item.ammunition?.hasAmmunition ? item.ammunition.current ?? [] : [];
    const lightWeapon = melee && (sizeDifference(attacker, item) < 0
        || !!getInheritableAttribute({entity: item, attributeKey: "isLightWeapon", reduce: "OR"}));
    const chosen = remembered ?? currentOptions(attacker);
    const rounds = Math.max(0, ...current.map(ammo => Number(ammo.current) || 0));
    const abilities = attacker.system?.abilities ?? {};
    const targets = [...game.user.targets].map(t => t.document);
    const target = targets.length === 1 ? targets[0] : null;
    const token = tokenOf(attack.actor);
    const sneakAttack = getInheritableAttribute({entity: attacker, attributeKey: "sneakAttack", reduce: "VALUES"}) ?? [];
    return featOptions({
        feats: featNames(attacker),
        bab: Number(attacker.baseAttackBonus) || 0,
        str: Number(abilities.str?.value) || 0,
        dex: Number(abilities.dex?.value) || 0,
        level: Number(attacker.characterLevel) || 0,
        melee,
        ranged: vehicleWeapon || isRanged(item),
        vehicleWeapon,
        light: lightWeapon,
        lightsaber: melee && isLightsaber(item),
        twoHanded: melee && isTwoHanded(attacker, item),
        canGrip: melee && !lightWeapon && !item.isUnarmed && item.type !== "beastAttack" && sizeDifference(attacker, item) === 0,
        gripped: !!chosen.twoHands,
        proficient: vehicleWeapon || !getProficiencyBonus(attacker, getPossibleProficiencies(attacker, item)).length,
        area: attack.targetType.type !== Attack.TARGET_TYPES.SINGLE_TARGET,
        canAutofire: attack.isAutofire || !!item.effects?.some?.(e => e.name === "Autofire"),
        autofire: attack.isAutofire,
        oneTarget: !!target,
        die: die?.faces ?? 0,
        // A weapon with nothing loaded can still be fired here, for tables that don't track ammunition.
        shots: rounds || Infinity,
        fighting: isFighting(attacker),
        fullAttack,
        acrobatics: isTrained(attacker, "acrobatics"),
        sneakDice: sneakAttack.reduce((sum, value) => sum + (parseInt(value) || 0), 0),
        denied: isDeniedDexterity(target?.actor),
        near: !target || !token || squaresBetween(token, target) <= 6,
        allyAdjacent: allyIsAdjacent(token, target),
        prone: hasStatus(attacker, "prone"),
        targetProne: hasStatus(target?.actor, "prone"),
        remembered: chosen
    });
}

/** Evasion helps against area attacks, and a pilot's helps the vehicle. */
export function evadesAreas(actor) {
    if (!["vehicle", "npc-vehicle"].includes(actor.type)) return hasFeat(actor, "Evasion");
    return hasFeat(actor.pilot, "Evasion") || hasFeat(actor.pilot, "Vehicular Evasion");
}

/** What the attacker's talents add when this attack hits. */
export function attackHitEffects(attack, {aimed = false} = {}) {
    const attacker = attack.operator;
    const types = weaponTypesOf(attack);
    const vehicleWeapon = attack.item.type === "vehicleSystem";
    const most = (greater, normal) => hasWeaponTalent(attacker, types, greater) ? 10 : (hasWeaponTalent(attacker, types, normal) ? 5 : 0);
    return hitEffects({
        feats: featNames(attacker),
        devastating: most("greaterDevastatingAttack", "devastatingAttack"),
        penetrating: most("greaterPenetratingAttack", "penetratingAttack"),
        melee: !vehicleWeapon && isMelee(attack.item),
        ranged: vehicleWeapon || isRanged(attack.item),
        aimed
    });
}

export function registerAttackOptions() {
    // An effect that lasts until the next turn has none to wait for once the fight is over.
    Hooks.on("deleteCombat", combat => {
        if (!game.users.activeGM?.isSelf) return;
        for (const combatant of combat.combatants) {
            const ids = optionEffects(combatant.actor).map(e => e.id);
            if (ids.length) combatant.actor.deleteEmbeddedDocuments("ActiveEffect", ids);
        }
    });
    // The dead are out of the fight, however they were marked, and back in it when that is taken back.
    const markDefeated = (effect, defeated) => {
        const actor = effect.parent;
        if (!game.users.activeGM?.isSelf || !effect.statuses?.has("dead") || actor?.documentName !== "Actor") return;
        for (const combat of game.combats) {
            for (const combatant of combat.combatants) {
                if (combatant.actor?.uuid === actor.uuid && combatant.defeated !== defeated) combatant.update({defeated});
            }
        }
    };
    Hooks.on("createActiveEffect", effect => markDefeated(effect, true));
    Hooks.on("deleteActiveEffect", effect => markDefeated(effect, false));
    // Nobody is flat-footed any more once their first turn starts.
    Hooks.on("combatTurnChange", combat => {
        if (!game.users.activeGM?.isSelf || !combat.started) return;
        const actor = combat.combatant?.actor;
        const ids = actor?.effects.filter(e => e.statuses.has("flatFooted") && !e.origin).map(e => e.id) ?? [];
        if (ids.length) actor.deleteEmbeddedDocuments("ActiveEffect", ids);
    });
}
