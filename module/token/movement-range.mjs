/**
 * How far a token gets with its actions. Kept free of Foundry so that it can be tested on its own.
 * Running needs a straight line and nothing here checks that: the colours are a guide, not a limit.
 */

/** @typedef {{move: number, double: number, run: number}} Budget squares for one move, two moves and a full-round run */

const MODES = {
    fly: /\bfly/i,
    swim: /\bswim/i,
    climb: /\bclimb/i,
    burrow: /\bburrow/i
};
// "Stationary" stands in for a creature whose speed was never written down.
const NOT_WALKING = [...Object.values(MODES), /^stationary$/i];

const whole = value => value > 0 ? Math.max(1, Math.floor(value)) : 0;

/** The speed for a way of moving, or undefined when the creature has none of its own. */
export function speedFor(action, speeds) {
    if (MODES[action]) return speeds.find(speed => MODES[action].test(speed.type))?.value;
    return speeds.find(speed => !NOT_WALKING.some(mode => mode.test(speed.type)))?.value;
}

/**
 * @param {string} action            Foundry's movement action
 * @param {{type: string, value: number}[]} speeds
 * @param {object} [options]
 * @param {boolean} [options.slowRun]  heavy armor or a heavy load: running is three times speed instead of four
 * @param {boolean} [options.strained] carrying so much that one square is all there is
 * @return {Budget|null} null when the rules give no distance for this way of moving
 */
export function movementBudget(action, speeds, {slowRun = false, strained = false} = {}) {
    if (!["walk", "jump", "fly", "swim", "climb", "burrow"].includes(action)) return null;
    const own = speedFor(action, speeds);
    if (strained && own) return {move: 1, double: 1, run: 1};
    if (own !== undefined) {
        const move = whole(own);
        return {move, double: move * 2, run: move * (slowRun ? 3 : 4)};
    }
    if (action === "climb" || action === "swim") {
        // Without a speed for it: a quarter of your speed as a move action, half as a full-round action.
        const speed = speedFor("walk", speeds);
        if (speed === undefined) return null;
        const move = whole(speed / 4);
        const full = Math.max(move, whole(speed / 2));
        return {move, double: full, run: full};
    }
    return null;
}

/** @return {"move"|"double"|"run"|"over"} */
export function movementTier(cost, budget) {
    if (cost <= budget.move) return "move";
    if (cost <= budget.double) return "double";
    if (cost <= budget.run) return "run";
    return "over";
}
