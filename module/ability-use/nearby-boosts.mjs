import {darkSideOf} from "../actor/situation.mjs";
import {inSight, others, squaresBetween, tokenOf} from "../actor/nearby.mjs";
import {commandCover, extraReduction, nearbyAttack, nearbySkill, zealous} from "./nearby-rules.mjs";
import {skillName} from "./reroll-rules.mjs";
import {findSkill} from "../party/party-check.mjs";

/** Looks at the open map for everything in nearby-rules.mjs. Without a token on it, nobody is near. */

const levelsIn = (actor, ...names) => Math.max(0, ...names.map(name => actor.items.filter(i => i.type === "class" && i.name === name)
    .reduce((sum, i) => sum + (i.system.levelsTaken?.length || 0), 0)));

/** Droids have no feelings to work on, and some creatures are immune. */
export function isFearless(actor) {
    return !!actor?.isDroid || (actor?.system?.defense?.situationalBonuses ?? []).some(text => /immunity:.*(mind-affecting|fear)/i.test(`${text}`));
}

function describe(actor) {
    const items = actor.items.filter(i => ["feat", "talent", "trait"].includes(i.type));
    return {
        feats: items.map(i => i.name),
        specialties: items.filter(i => i.name === "Mission Specialist").flatMap(i => Object.values(i.system.selectedChoices ?? {})).map(skillName),
        level: Number(actor.characterLevel) || 0, heroic: Number(actor.heroicLevel) || 0, dark: darkSideOf(actor), fearless: isFearless(actor)
    };
}

const seen = (token, other) => ({
    ...describe(other.actor), name: other.name, squares: squaresBetween(token, other), get sight() { return inSight(token, other); }
});

/** @return {object|null} */
function around(actor, {enemies = false} = {}) {
    const token = canvas?.ready && actor ? tokenOf(actor) : null;
    if (!token) return null;
    return {
        token, self: describe(actor), allies: others(token, "allies").map(t => seen(token, t)),
        enemies: enemies ? others(token, "enemies").map(t => seen(token, t)) : []
    };
}

export function attackNear(actor, targets, {first}) {
    const near = around(actor, {enemies: true});
    if (!near) return [];
    const target = targets.length === 1 && targets[0].actor && targets[0] !== near.token && targets[0].parent === near.token.parent ? seen(near.token, targets[0]) : null;
    const fight = game.combats.find(c => c.started && c.combatants.some(combatant => combatant.actor?.uuid === actor.uuid));
    return nearbyAttack({...near, target, first, turn: fight ? fight.combatant?.actor?.uuid === actor.uuid : null});
}

export function skillNear(actor, title) {
    const near = around(actor, {enemies: true});
    if (!near) return [];
    const skill = skillName(title);
    const data = Object.entries(actor.system?.skills ?? {}).find(([key, value]) => [key, value?.label].some(name => skillName(name) === skill))?.[1] ?? findSkill(actor, skill);
    return nearbySkill(skill, {...near, trained: !!data?.trained});
}

/** @return {number} the cover bonus that Command Cover gives right now */
export function commandCoverOf(actor) {
    const levels = actor?.items ? levelsIn(actor, "Crime Lord", "Officer") : 0;
    return levels > 1 ? commandCover({...around(actor), levels}) : 0;
}

export function reductionNear(actor) {
    return actor?.items?.some(i => i.name === "Strength in Numbers") ? extraReduction(around(actor) ?? {}) : 0;
}

export const zealousAlly = actor => zealous(around(actor) ?? {});
