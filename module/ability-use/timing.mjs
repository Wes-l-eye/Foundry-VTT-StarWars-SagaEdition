import {ENDINGS, fightOf} from "../active-effect/effect-ending.mjs";

/**
 * When something that an actor starts now is over, as fields for an effect.
 * @param lasting {{ending: string}|{rounds: number}} a key of ENDINGS, or a number of rounds
 * @return {{duration: object, start: object|undefined, counts: object|undefined}} counts: what to count once a fight starts
 */
export function timing(actor, {ending, rounds}) {
    const duration = ending ? {...ENDINGS[ending]} : {value: Math.max(rounds, 1), units: "rounds", expiry: "turnStart"};
    const fight = fightOf(actor);
    if (fight) {
        // "Your next turn" is that of whoever uses it, and may still come this round when it is used as a reaction.
        const own = fight.combatants.find(c => c.actor?.uuid === actor.uuid);
        if (ending?.startsWith("nextTurn") && own.turnNumber > fight.turn) duration.value = 0;
        return {duration, start: {...getDocumentClass("ActiveEffect").getEffectStart(fight), combatant: own.id}};
    }
    if (duration.units !== "rounds") return {duration};
    // Foundry ends this on the first turn of a fight that starts later, so only count from there.
    return {duration: {...duration, ...ENDINGS.encounter}, counts: {...duration}};
}
