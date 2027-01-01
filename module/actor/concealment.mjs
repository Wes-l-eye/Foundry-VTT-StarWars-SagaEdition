import {getInheritableAttribute} from "../attribute-helper.mjs";
import {concealment, isHiddenBy} from "../area/area-rules.mjs";
import {cornersOf, nearestSquare} from "../roll/cover-rules.mjs";
import {squaresBetween, tokenOf} from "./nearby.mjs";

/** Concealment of a target, from the icons on its token and from clouds on the map. The best one counts. */

const has = (actor, name) => !!actor?.items?.some?.(i => ["feat", "talent"].includes(i.type) && i.name === name);

const worn = actor => Number(getInheritableAttribute({entity: actor, attributeKey: "concealment", reduce: "MAX"})) || 0;

const boxOf = token => ({x: token.x, y: token.y, width: token.width * canvas.grid.size, height: token.height * canvas.grid.size});

/** Every region on this floor that hides what is in it. */
function clouds(scene, level) {
    return scene.regions.filter(region => !region.hidden && (!region.levels?.size || region.levels.has(level))).map(region => ({
        region, degree: Math.max(0, ...region.behaviors.filter(b => b.type === "hazard" && !b.disabled).map(b => Number(b.system.conceals) || 0))
    })).filter(cloud => cloud.degree);
}

function fromMap(attacker, target, melee) {
    const token = tokenOf(attacker);
    if (!token || !target || target === token || target.parent !== canvas.scene || !canvas.ready) return 0;
    const grid = canvas.grid.size;
    const near = squaresBetween(token, target) <= 1;
    const [own, box] = [boxOf(token), boxOf(target)];
    const [start, end] = melee ? [nearestSquare(own, box, grid), nearestSquare(box, own, grid)] : [own, box];
    const corners = [cornersOf(start, grid), cornersOf(melee && near ? box : end, grid)];
    return clouds(target.parent, target.level).filter(({region}) => isHiddenBy(...corners, point => region.polygonTree.testPoint(point),
        {adjacentMelee: melee && near, step: grid / 5})).reduce((best, {degree}) => Math.max(best, degree), 0);
}

/** @return {{degree: number, bonus: number, note: string}} */
export function concealmentOf(attacker, target, actor, {melee = false} = {}) {
    const ignores = !melee && has(attacker, "Blind Shot") ? 2 : (has(attacker, "Keen Shot") ? 1 : 0);
    return concealment(Math.max(worn(actor), fromMap(attacker, target, melee)), {always: has(actor, "Total Concealment"), ignores});
}
