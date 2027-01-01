/** Talents that change what worn armor does, known by name so that characters made earlier have them too. */
const knows = (actor, name) => [...(actor?.items ?? [])].some(item => item.type === "talent" && item.name === name);

/**
 * The most Dexterity bonus the worn armor leaves, 1000 when nothing limits it. Armor that names no maximum, such as a
 * gauntlet, does not limit it.
 * @param actor {SWSEActor}
 * @param worn {SWSEItem[]} the armor worn
 */
export function maximumDexterity(actor, worn) {
    const limits = worn.map(armor => armor.maximumDexterityBonus).filter(limit => Number.isFinite(limit));
    if (!limits.length) return 1000;
    const mastery = knows(actor, "Armor Mastery (Armor Specialist Talent Tree)")
        && worn.every(armor => armor._parentIsProficientWithArmor());
    return Math.min(...limits) + (mastery ? 1 : 0);
}

/** The Imperial Knights' Armor Mastery does what Improved Armored Defense does. */
export function hasKnightsArmorMastery(actor) {
    return knows(actor, "Armor Mastery (Knight's Armor Talent Tree)");
}
