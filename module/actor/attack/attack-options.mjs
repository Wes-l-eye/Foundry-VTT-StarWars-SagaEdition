import {Attack} from "./attack.mjs";
import {getPossibleProficiencies, getProficiencyBonus, isMelee, isRanged} from "../attack-handler.mjs";
import {compareSizes, getSize} from "../size.mjs";
import {getInheritableAttribute} from "../../attribute-helper.mjs";
import {ENDINGS} from "../../active-effect/effect-ending.mjs";
import {featOptions} from "../../roll/feat-options.mjs";
import {splitTerms} from "../../roll/roll-parts.mjs";

const FLAG = "attackOption";

const powerAttackEffects = actor => actor?.effects?.filter(e => e.flags?.swse?.[FLAG] === "powerAttack") ?? [];

const isFighting = actor => !!game.combat?.started && game.combat.combatants.some(c => c.actor?.uuid === actor?.uuid);

/** @return {{amount: number, twoHands: boolean}} the Power Attack chosen earlier this round */
function currentPowerAttack(actor) {
    const effect = isFighting(actor) ? powerAttackEffects(actor).find(e => !e.disabled && !e.duration?.expired) : null;
    return {amount: Number(effect?.flags.swse.amount) || 0, twoHands: !!effect?.flags.swse.twoHands};
}

/**
 * Power Attack counts for every melee attack until the attacker's next turn starts. During a fight it is kept as an
 * effect that changes nothing by itself, so everyone can see it and it ends on time.
 */
export async function rememberPowerAttack(actor, {amount, twoHands}) {
    if (!isFighting(actor) || !actor.isOwner) return;
    const current = currentPowerAttack(actor);
    if (amount === current.amount && (!amount || twoHands === current.twoHands)) return;
    const old = powerAttackEffects(actor).map(e => e.id);
    if (old.length) await actor.deleteEmbeddedDocuments("ActiveEffect", old);
    if (!amount) return;
    await actor.createEmbeddedDocuments("ActiveEffect", [{
        name: `Power Attack (-${amount})`,
        img: "icons/svg/sword.svg",
        description: `<p>-${amount} on melee attacks and more melee damage until the start of the next turn.</p>`,
        duration: {...ENDINGS.nextTurnStart},
        flags: {swse: {[FLAG]: "powerAttack", amount, twoHands}}
    }]);
}

/** How much larger the weapon is than its wielder. Someone without a species counts as Medium. */
const sizeDifference = (actor, item) => compareSizes(getSize(actor) || "Medium", getSize(item));

function isTwoHanded(actor, item) {
    const size = sizeDifference(actor, item);
    if (size === 1) return true;
    return size === 0 && getInheritableAttribute({entity: item, attributeKey: "grip", reduce: "VALUES"}).includes("two handed");
}

/** The feats that can be used with this attack. */
export function attackOptions(attack, {powerAttack} = {}) {
    const item = attack.item;
    const attacker = attack.operator;
    if (!item || !attacker) return [];
    const vehicleWeapon = item.type === "vehicleSystem";
    const melee = !vehicleWeapon && isMelee(item);
    const die = splitTerms(attack.damageRoll?.terms ?? [])[0]?.terms.find(term => term.faces);
    const current = item.ammunition?.hasAmmunition ? item.ammunition.current ?? [] : [];
    const lightWeapon = melee && (sizeDifference(attacker, item) < 0
        || !!getInheritableAttribute({entity: item, attributeKey: "isLightWeapon", reduce: "OR"}));
    const remembered = powerAttack ?? currentPowerAttack(attacker);
    const rounds = Math.max(0, ...current.map(ammo => Number(ammo.current) || 0));
    const abilities = attacker.system?.abilities ?? {};
    return featOptions({
        feats: (attacker.items ?? []).filter(i => i.type === "feat").map(i => i.name),
        bab: Number(attacker.baseAttackBonus) || 0,
        str: Number(abilities.str?.value) || 0,
        dex: Number(abilities.dex?.value) || 0,
        melee,
        ranged: vehicleWeapon || isRanged(item),
        vehicleWeapon,
        light: lightWeapon,
        twoHanded: melee && isTwoHanded(attacker, item),
        canGrip: melee && !lightWeapon && !item.isUnarmed && item.type !== "beastAttack" && sizeDifference(attacker, item) === 0,
        gripped: remembered.twoHands,
        proficient: vehicleWeapon || !getProficiencyBonus(attacker, getPossibleProficiencies(attacker, item)).length,
        area: attack.targetType.type !== Attack.TARGET_TYPES.SINGLE_TARGET,
        die: die?.faces ?? 0,
        // A weapon with nothing loaded can still be fired here, for tables that don't track ammunition.
        shots: rounds || Infinity,
        powerAttack: remembered.amount
    });
}

export function registerAttackOptions() {
    // An effect that lasts until the next turn has none to wait for once the fight is over.
    Hooks.on("deleteCombat", combat => {
        if (!game.users.activeGM?.isSelf) return;
        for (const combatant of combat.combatants) {
            const ids = powerAttackEffects(combatant.actor).map(e => e.id);
            if (ids.length) combatant.actor.deleteEmbeddedDocuments("ActiveEffect", ids);
        }
    });
}
