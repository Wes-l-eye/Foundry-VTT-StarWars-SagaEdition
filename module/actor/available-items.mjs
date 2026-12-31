// Bookkeeping for the feats, talents and other picks a character has left ("available items").
// Shared by SWSEActor#availableItems (used for the sheet's build warnings) and the character
// data model, so both count the same way. Plain functions so they can be tested without Foundry.

/**
 * Charges `reduceBy` picks to the `type` pool. When that pool runs out and a backup pool is given
 * (General Feats for feats, Force Powers for powers), the rest is charged to the backup pool.
 * Pools that reach exactly 0 are removed, so only pools with picks left (or overspent) remain.
 * @param availableItems {Object<string, number>}
 * @param type {string}
 * @param reduceBy {number}
 * @param backupType {string|null}
 */
export function reduceAvailable(availableItems, type, reduceBy = 1, backupType = null) {
    if (!type && !backupType) return;
    type = type || backupType;

    const before = availableItems[type] || 0;
    if (backupType && type !== backupType && before - reduceBy < 0) {
        // Use what is left in this pool, then charge the overflow to the backup pool.
        const used = Math.max(before, 0);
        availableItems[type] = before - used;
        availableItems[backupType] = (availableItems[backupType] || 0) - (reduceBy - used);
    } else {
        availableItems[type] = before - reduceBy;
    }

    if (availableItems[type] === 0) delete availableItems[type];
    if (backupType && availableItems[backupType] === 0) delete availableItems[backupType];
}

/**
 * Which pool a feat that no other item supplies is charged to.
 * A category recorded on the feat (`system.activeCategory`, set when the feat was added through
 * the sheet or by an import) is used as it is, "General Feats" included. Otherwise the feat is
 * matched to a specifically provided pick, then to a pool that still has picks left among its
 * possible providers, then to a class's starting feats, and finally to General Feats.
 * @param feat {{finalName: string, system: {activeCategory?: string|string[], bonusFeatCategory?: string, possibleProviders?: string[]}}}
 * @param availableItems {Object<string, number>}
 * @param specificProvided {Object<string, string>} "FEAT:<name>" -> pool
 * @param dynamicGroups {Object<string, string[]>} starting-feat pool -> feat names
 * @return {string}
 */
export function featCategory(feat, availableItems, specificProvided = {}, dynamicGroups = {}) {
    let recorded = feat.system.activeCategory || feat.system.bonusFeatCategory; //bonusFeatCategory is the old one
    if (Array.isArray(recorded)) recorded = recorded[0];
    if (recorded) return recorded;

    const specific = specificProvided[`FEAT:${feat.finalName}`];
    if (specific) return specific;

    const bonusFeatCategories = (feat.system.possibleProviders || []).filter((category) => category !== "General Feats");
    if (bonusFeatCategories.length === 1 && (availableItems[bonusFeatCategories[0]] || 0) > 0) {
        return bonusFeatCategories[0];
    }
    const withPicksLeft = bonusFeatCategories.filter((category) => (availableItems[category] || 0) > 0);
    if (withPicksLeft.length > 0) return withPicksLeft[0];

    for (const [group, names] of Object.entries(dynamicGroups)) {
        if (names.includes(feat.finalName) && (availableItems[group] || 0) > 0) return group;
    }
    return "General Feats";
}

/** Starship maneuvers are stored as Force powers, but Starship Tactics gives them, so they use up no Force power. */
export const isStarshipManeuver = item => item?.system?.activeCategory === "Starship Maneuvers";

/**
 * Counts the Starship Maneuvers a character may still pick: each Starship Tactics feat gives 1 + Wisdom modifier, at
 * least 1. Counted from the feat itself, so it also works for feats that characters already have.
 * @param availableItems {Object<string, number>}
 * @param feats {{name: string}[]}
 * @param powers {{system: {activeCategory?: string, quantity?: number}}[]} Force powers and maneuvers
 * @param wisdom {number} Wisdom modifier
 */
export function countStarshipManeuvers(availableItems, {feats, powers, wisdom}) {
    const tactics = feats.filter(feat => /^Starship Tactics\b/.test(feat.name)).length;
    const taken = powers.filter(isStarshipManeuver).reduce((sum, power) => sum + (Number(power.system.quantity) || 1), 0);
    reduceAvailable(availableItems, "Starship Maneuvers", taken - tactics * Math.max(1 + (Number(wisdom) || 0), 1));
}

/**
 * The starting-feat pool a class level opens when a character is uploaded (bulk import).
 * A character's 1st level gets all of the class's starting feats; the first level of a class taken
 * later (multiclassing) gets one starting feat. Later levels, and classes with no starting feats
 * (prestige classes), open none.
 * @param className {string}
 * @param options.isFirstLevel {boolean} this is the character's 1st level
 * @param options.availableClassFeats {number} how many starting feats the class grants at 1st level
 * @param options.firstLevelOfClass {boolean} the character has no level of this class yet
 * @return {string|null} a "provides" value, e.g. "Soldier Starting Feats:5", or null
 */
export function startingFeatProvision(className, {isFirstLevel, availableClassFeats, firstLevelOfClass}) {
    if (!availableClassFeats) return null;
    if (isFirstLevel) return `${className} Starting Feats:${availableClassFeats}`;
    if (firstLevelOfClass) return `${className} Starting Feats`;
    return null;
}
