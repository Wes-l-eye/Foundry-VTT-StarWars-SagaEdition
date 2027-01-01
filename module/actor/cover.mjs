import {COVER, IMPROVED_COVER, cornersOf, findCover, nearestSquare} from "../roll/cover-rules.mjs";
import {canFight, squaresBetween, tokenOf} from "./nearby.mjs";
import {commandCoverOf} from "../ability-use/nearby-boosts.mjs";
import {coverBonus, hasStatus} from "./situation.mjs";

/** What the map says about cover: walls, windows, low walls, closed doors and everybody who stands in the way. */

const IN_THE_WAY = ["character", "npc", "vehicle", "npc-vehicle"];
const has = (actor, name) => !!actor?.items?.some?.(i => ["feat", "talent"].includes(i.type) && i.name === name);

function boxOf(token) {
    const grid = canvas.grid.size;
    const bottom = token.elevation || 0;
    const squares = Math.max(token.depth || 0, token.width, token.height, 1);
    return {x: token.x, y: token.y, width: token.width * grid, height: token.height * grid, bottom, top: bottom + squares * canvas.grid.distance};
}

/** Lines run at chest height. */
const chest = box => Math.min(box.bottom + canvas.grid.distance / 2, (box.bottom + box.top) / 2);

/**
 * What stops movement stops a shot. What can be seen over or through, such as a window or a low wall, is a low barrier: it
 * gives cover, but never hides somebody completely, and an attacker right behind it shoots over it.
 */
function barrierTest(level, elevation, attacker) {
    const reach = canvas.grid.size * 1.05;
    const near = p => !!attacker && p.x >= attacker.x - reach && p.x <= attacker.x + attacker.width + reach
        && p.y >= attacker.y - reach && p.y <= attacker.y + attacker.height + reach;
    return (a, b) => {
        const hits = CONFIG.Canvas.polygonBackends.move.testCollision({...a, elevation: elevation.from}, {...b, elevation: elevation.to},
            {type: "move", mode: "all", ...(level ? {level} : {})});
        let low = false;
        for (const hit of hits) {
            for (const edge of hit.edges) {
                if (edge.sight === CONST.EDGE_SENSE_TYPES.NORMAL) return "high";
                low ||= !near(hit);
            }
        }
        return low ? "low" : "";
    };
}

/**
 * The cover one target has against an attack, from the icons on its token and from the map. The best one counts.
 * @param attacker {SWSEActor}
 * @param target {TokenDocument|undefined}
 * @param actor {SWSEActor} the target
 * @param options.melee {boolean}
 * @param options.burst {{x, y}|undefined} the center of a grenade's burst: that is where its blast comes from
 * @return {{bonus: number, total: boolean, extra: number, fromAllies: boolean}} extra: what is not
 *     part of its Reflex Defense yet. fromAllies: it is only a bonus from Command Cover, which stops no blast
 */
export function coverOf(attacker, target, actor, {melee = false, burst} = {}) {
    const worn = coverBonus(actor);
    if (hasStatus(actor, "totalCover")) return {bonus: worn, total: true, extra: 0};
    const found = game.settings.get("sagaedition", "coverFromMap") ? mapCover(attacker, target, {melee, burst}) : {bonus: 0, total: false};
    const lent = commandCoverOf(actor);
    const real = Math.max(worn, found.bonus);
    const bonus = Math.max(real, lent);
    return {bonus, total: found.total, extra: bonus - worn, fromAllies: !real && lent > 0};
}

function mapCover(attacker, target, {melee, burst}) {
    const token = tokenOf(attacker);
    const none = {bonus: 0, total: false};
    if (!target || target.parent !== canvas.scene || !canvas.ready || target === token || (!token && !burst)) return none;
    const grid = canvas.grid.size;
    const own = burst ? null : boxOf(token);
    const box = boxOf(target);
    const heights = {from: burst ? chest(box) : chest(own), to: chest(box)};
    // In melee a big creature uses whichever of its squares is best, and so does whoever attacks it.
    const [start, end] = melee && own ? [nearestSquare(own, box, grid), nearestSquare(box, own, grid)] : [own, box];
    // Someone with the feat Sniper shoots past people.
    const creatures = !melee && !burst && has(attacker, "Sniper") ? [] : target.parent.tokens
        .filter(t => t !== token && t !== target && !t.hidden && (!token || t.level === token.level) && IN_THE_WAY.includes(t.actor?.type) && canFight(t.actor))
        .map(t => ({...boxOf(t), bonus: shields(t, target) ? IMPROVED_COVER : COVER}));
    const level = target.parent.levels?.get?.((token ?? target).level);
    return findCover({
        from: burst ? [burst] : cornersOf(start, grid), target: end, attacker: own, creatures, grid, heights,
        adjacent: !burst && squaresBetween(token, target) <= 1,
        barrier: barrierTest(level, heights, own)
    });
}

/** The talent Phalanx makes somebody a better shield for allies within 3 squares. */
const shields = (token, target) => token.disposition === target.disposition && has(token.actor, "Phalanx") && squaresBetween(token, target) <= 3;
