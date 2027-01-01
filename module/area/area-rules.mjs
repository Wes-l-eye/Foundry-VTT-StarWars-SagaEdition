/**
 * Areas that stay on the map for a while, such as a cloud of smoke, and what concealment does. Nothing here touches Foundry.
 *
 * What an area does to whoever is in it:
 *   conceals    1 for concealment, 2 for total concealment
 *   attack      attack bonus against `defense`; without it the area always hits
 *   damage      such as "1d6", with `damageType`; `miss`: "half" when a miss still does half
 *   steps       down the condition track on a hit
 *   enters, turn   when it happens: on entering, and at the start of a turn inside
 *   breathing   it has to be inhaled: droids and people with their own air are safe
 *   only        "others" than the one it comes from, or "darkSide" for those with a Dark Side Score
 *   penalty     {changes, text} for whoever took damage, until the area is gone
 */

/** Modifier on the attack roll for each degree of concealment. Several sources don't add up. */
export const CONCEALMENT = [0, -2, -5];

/** By the book each grenade fills its whole burst. `rounds` from the thrower's turn, or `ending`. */
const GRENADES = {
    "smoke grenade": {
        label: "Smoke", rounds: 10, look: "smoke", color: "#8a8f98",
        // The Smoke hazard from the compendium. The step down the track is in the Core Rulebook.
        does: {conceals: 1, attack: 4, defense: "fortitude", damage: "1d6", steps: 1, miss: "half", turn: true, breathing: true}
    },
    "gas grenade": {label: "Gas", ending: "nextTurnEnd", look: "gas", color: "#8fc46a", does: {conceals: 1}}
};

/** @return {object|null} the cloud a grenade leaves behind */
export function cloudOf(name) {
    const key = Object.keys(GRENADES).find(grenade => `${name ?? ""}`.toLowerCase().includes(grenade));
    return key ? GRENADES[key] : null;
}

/* -------------------------------------------- */
/*  Concealment                                 */
/* -------------------------------------------- */

/** Does a straight line pass through the area? Looks at it every few pixels. */
function passes(from, to, inside, step) {
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const count = Math.max(Math.ceil(length / step), 1);
    for (let i = 0; i <= count; i++) {
        if (inside({x: from.x + (to.x - from.x) * i / count, y: from.y + (to.y - from.y) * i / count})) return true;
    }
    return false;
}

/**
 * Core Rulebook p. 156: the attacker picks a corner. The target is concealed when any line from there to one of its corners
 * passes through the area. An adjacent target in melee is concealed only when all of its space is inside.
 * @param from {{x, y}[]} corners of the attacker's square
 * @param to {{x, y}[]} corners of the target's square
 * @param inside {function({x, y}): boolean}
 * @param options.adjacentMelee {boolean}
 * @param options.step {number} pixels between two looks
 */
export function isHiddenBy(from, to, inside, {adjacentMelee = false, step = 20} = {}) {
    if (adjacentMelee) return to.every(inside);
    return from.every(corner => to.some(other => passes(corner, other, inside, step)));
}

/**
 * @param degree {number} 0, 1 or 2
 * @param a.always {boolean} the target's talent turns any concealment into total concealment
 * @param a.ignores {number} the highest degree that the attacker takes no penalty from
 * @return {{degree: number, bonus: number, note: string}}
 */
export function concealment(degree, {always = false, ignores = 0} = {}) {
    degree = degree && always ? 2 : degree;
    if (!degree) return {degree: 0, bonus: 0, note: ""};
    const name = degree === 2 ? "Total concealment" : "Concealment";
    if (degree <= ignores) return {degree, bonus: 0, note: `${name} ignored`};
    const bonus = CONCEALMENT[degree];
    return {degree, bonus, note: `${name}: ${bonus} to hit${degree === 2 ? ", and only when aimed at the right square" : ""}`};
}

/* -------------------------------------------- */
/*  Who is safe                                 */
/* -------------------------------------------- */

const AIR = /\bbreath mask|space ?suit|flight suit|envirosuit|hazard suit|vacuum seal/i;
const AIR_IN_TEXT = /vacuum.sealed|(?:protect\w*|immun\w*)[^.]{0,80}(?:atmospher|vacuum|inhaled)/i;

/** @param gear {{name: string, text: string}[]} what somebody wears, and what is built into it */
export const hasOwnAir = gear => gear.some(({name, text}) => AIR.test(name ?? "") || AIR_IN_TEXT.test(`${text ?? ""}`.replace(/<[^>]*>/g, " ")));

/** What one attack of an area comes to. */
export function areaHit({attack, miss}, total, defense) {
    if (!Number.isFinite(attack)) return {hit: true, share: 1};
    const hit = total >= defense;
    return {hit, share: hit ? 1 : (miss === "half" ? 0.5 : 0)};
}
