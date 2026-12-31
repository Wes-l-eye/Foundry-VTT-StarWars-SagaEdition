import {getDistance} from "../common/util.mjs";
import {hasStatus} from "./situation.mjs";

/** Who is where on the map. All of this looks at the map that is open. */

/** The token an actor acts with on this map, or undefined. */
export function tokenOf(actor) {
    if (actor?.isToken) return actor.token;
    const tokens = canvas.tokens?.placeables.filter(t => !!actor && t.actor === actor) ?? [];
    return (tokens.find(t => t.controlled) ?? tokens[0])?.document;
}

/** How many squares one token has to reach to the other: 1 is adjacent. */
export function squaresBetween(a, b) {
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

export const canFight = actor => !!actor && !hasStatus(actor, "conditionHelpless", "dead", "unconscious") && !(Number(actor.system?.health?.value) <= 0);

const centerOf = token => ({
    x: token.x + token.width * canvas.grid.size / 2, y: token.y + token.height * canvas.grid.size / 2, elevation: token.elevation || 0
});

/** Is there a clear line from the middle of one token to the middle of the other? */
export const inSight = (a, b) => !CONFIG.Canvas.polygonBackends.sight.testCollision(centerOf(a), centerOf(b), {type: "sight", mode: "any"});

const {FRIENDLY, HOSTILE} = CONST.TOKEN_DISPOSITIONS ?? {};
const isPerson = actor => ["character", "npc"].includes(actor?.type);

/** @return {TokenDocument[]} the characters on this map that are allies or enemies of this token */
export function others(token, side) {
    const wanted = side === "allies" ? token.disposition : {[FRIENDLY]: HOSTILE, [HOSTILE]: FRIENDLY}[token.disposition];
    if (!wanted) return [];
    return token.parent.tokens.filter(other => other !== token && !other.hidden && other.disposition === wanted
        && isPerson(other.actor) && other.actor !== token.actor && canFight(other.actor));
}
