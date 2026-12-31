/**
 * Cover by the Core Rulebook (p. 157): the attacker picks a corner of its square. When any line from that corner to a
 * corner of the target's square passes through a barrier or a creature's square, the target has cover. A line that only
 * touches an edge doesn't count. Nothing here touches Foundry: walls come in as a function.
 *
 * A box is {x, y, width, height} in pixels. `bottom` and `top` are heights, for creatures that fly over or under.
 */

export const COVER = 5;
export const IMPROVED_COVER = 10;

/** Corners are taken a little inside the square, so that lines along a wall or the edge of a square only touch it. */
const INSET = 0.1;
const CREATURE_INSET = 0.15;

const inset = (box, by) => ({x: box.x + by, y: box.y + by, width: Math.max(box.width - 2 * by, 0), height: Math.max(box.height - 2 * by, 0)});

export function cornersOf(box, grid) {
    const {x, y, width, height} = inset(box, grid * INSET);
    return [{x, y}, {x: x + width, y}, {x, y: y + height}, {x: x + width, y: y + height}];
}

/** The square of a big creature that is nearest to somebody else. In melee either side may pick any of its squares. */
export function nearestSquare(box, other, grid) {
    const pick = (at, size, otherAt, otherSize) => {
        const last = Math.max(Math.ceil(size / grid - 0.01) - 1, 0);
        const wanted = Math.round((otherAt + otherSize / 2 - grid / 2 - at) / grid);
        return at + Math.min(Math.max(wanted, 0), last) * grid;
    };
    return {
        x: pick(box.x, box.width, other.x, other.width), y: pick(box.y, box.height, other.y, other.height),
        width: Math.min(grid, box.width), height: Math.min(grid, box.height)
    };
}

/** Where a line enters and leaves a box, from 0 to 1 along the line, or null when it stays outside. */
export function crossing(a, b, box) {
    let enter = 0, leave = 1;
    for (const [from, to, low, high] of [[a.x, b.x, box.x, box.x + box.width], [a.y, b.y, box.y, box.y + box.height]]) {
        const step = to - from;
        if (!step) {
            if (from <= low || from >= high) return null;
            continue;
        }
        const [first, second] = [(low - from) / step, (high - from) / step].sort((p, q) => p - q);
        enter = Math.max(enter, first);
        leave = Math.min(leave, second);
    }
    return enter < leave ? [enter, leave] : null;
}

const overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/**
 * @param from {object[]} the corners the attacker can choose from; a burst has one, its center
 * @param target {object} the target's box
 * @param attacker {object} the attacker's box, if there is one: whoever shares its space is not in the way
 * @param creatures {object[]} boxes with {bonus}: COVER, or more for somebody who shields better
 * @param grid {number} pixels per square
 * @param adjacent {boolean} an adjacent enemy never has cover, but nobody attacks through a wall
 * @param heights {{from: number, to: number}} where the line starts and ends
 * @param barrier {(a, b) => "high"|"low"|""} what a line runs into
 * @return {{bonus: number, total: boolean, by: "barrier"|"creature"|""}}
 */
export function findCover({from, target, attacker, creatures = [], grid, adjacent = false, heights = {from: 0, to: 0}, barrier}) {
    const to = cornersOf(target, grid);
    const inTheWay = creatures.filter(c => !overlaps(c, target) && !(attacker && overlaps(c, attacker)))
        .map(c => ({...c, ...inset(c, grid * CREATURE_INSET)}));
    let best = null, open = false;
    for (const a of from) {
        let bonus = 0, by = "";
        for (const b of to) {
            const wall = barrier(a, b);
            if (wall !== "high") open = true;
            if (wall && bonus < COVER) [bonus, by] = [COVER, "barrier"];
            for (const creature of inTheWay) {
                if (creature.bonus <= bonus) continue;
                const span = crossing(a, b, creature);
                if (!span) continue;
                const height = share => heights.from + (heights.to - heights.from) * share;
                const [low, high] = [height(span[0]), height(span[1])].sort((p, q) => p - q);
                if (high >= (creature.bottom ?? -Infinity) && low < (creature.top ?? Infinity)) [bonus, by] = [creature.bonus, "creature"];
            }
        }
        if (!best || bonus < best.bonus) best = {bonus, by};
        if (open && (adjacent || !best.bonus)) break;
    }
    if (!open) return {bonus: 0, total: true, by: "barrier"};
    return adjacent || !best ? {bonus: 0, total: false, by: ""} : {...best, total: false};
}
