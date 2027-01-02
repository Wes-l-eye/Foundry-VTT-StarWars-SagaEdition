import {boostOptions} from "./boosts.mjs";
import {itemBonuses} from "./item-rolls.mjs";
import {attackNear, skillNear} from "./nearby-boosts.mjs";
import {skillName} from "./reroll-rules.mjs";
import {partName} from "../common/merged-skills.mjs";
import {findSkill} from "../party/party-check.mjs";

/** What is going on for a character right now, for the windows before a roll. See boosts.mjs for what it gives. */

const isActive = effect => !effect.disabled && !effect.duration?.expired;

const giving = actor => (actor?.effects ?? []).filter(e => isActive(e) && e.flags?.sagaedition?.gives);

const uuidsOf = actors => new Set(actors.filter(a => !!a).map(a => a.uuid));

/**
 * @param actor {SWSEActor} whoever rolls
 * @param targets {SWSEActor[]} what is aimed at, for bonuses against one opponent
 */
function boostsOf(actor, targets = []) {
    const aimed = uuidsOf(targets);
    return giving(actor).map(effect => {
        const {gives, against} = effect.flags.sagaedition;
        return {id: effect.id, name: effect.name, give: gives, against: against?.name,
            hits: against ? (aimed.size ? aimed.has(against.actor) : null) : undefined};
    });
}

/** What the character's own abilities say about rolls, see item-rolls.mjs. `skill` is null for an attack. */
function fromItems(actor, skill) {
    const items = (actor?.items ?? []).filter(i => ["feat", "talent", "trait"].includes(i.type));
    return itemBonuses(items, skill, item => actor.effects.some(e => isActive(e) && e.flags?.sagaedition?.ongoing === item.uuid));
}

export const attackBoosts = (actor, targets, {melee, unarmed, first = true}) =>
    boostOptions([...boostsOf(actor, targets.map(t => t.actor)), ...attackNear(actor, targets, {first}), ...fromItems(actor, null)], {kind: "attack", melee, unarmed});

/** Bonuses on skill checks. Anything else that is rolled gets none. */
export function skillBoosts(actor, title) {
    const name = `${title ?? ""}`.trim().toLowerCase();
    const isSkill = name === "use the force"
        || !!findSkill(actor, name) || !!findSkill(actor, partName(name));
    return isSkill ? boostOptions([...boostsOf(actor), ...skillNear(actor, title), ...fromItems(actor, skillName(title))], {kind: "skill"}) : [];
}

/** Some bonuses are for one roll only. */
export async function useUpBoosts(actor, options, chosen) {
    const ids = options.filter(o => o.usedUp && chosen[o.id] && actor.effects.has(o.boost)).map(o => o.boost);
    if (ids.length && actor.isOwner) await actor.deleteEmbeddedDocuments("ActiveEffect", ids);
}

/** What raises somebody's Reflex Defense against this attacker only. A pilot's Dodge counts for the vehicle. */
export function guardsAgainst(actor, attackers, denied = false) {
    const from = uuidsOf(attackers);
    return [actor, actor?.pilot].flatMap(giving).map(effect => ({effect, ...effect.flags.sagaedition}))
        .filter(({gives, against}) => gives.reflex && against && from.has(against.actor) && !(gives.dodge && denied))
        .map(({effect, gives}) => ({label: effect.name, value: Number(gives.reflex) || 0}));
}

/** Damage reduction against energy from effects. The best one counts. */
export const energyResistance = actor => Math.max(0, ...giving(actor).map(e => Number(e.flags.sagaedition.gives.resist) || 0));
