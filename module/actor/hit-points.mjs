// Kept free of imports so it can be used (and tested) without loading the rest of the system.

/**
 * Hit points one class level gives: the level's hit points plus the Constitution modifier.
 * A negative modifier lowers them, but every level gives at least 1 hit point.
 * @param classLevelHealth {number|string} the class level's hit points (1st-level value or rolled)
 * @param conMod {number}
 * @return {number}
 */
export function levelHitPoints(classLevelHealth, conMod) {
    return Math.max(1, (parseInt(classLevelHealth, 10) || 0) + conMod);
}
