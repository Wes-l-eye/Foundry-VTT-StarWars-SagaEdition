/** How a second wind works for one character. Nothing here touches the interface or Foundry. */

const REMINDERS = ["Forceful Recovery", "Impetuous Move", "Regenerative Healing", "Resurgence", "Aggressive Surge", "Fast Healing"];

/**
 * @param a.names {string[]} the character's feats, talents and species traits
 * @param a.health {number}
 * @param a.max {number} maximum hit points
 * @param a.con {number} Constitution score, 0 for droids
 * @param a.level {number} character level
 * @param a.usedThisFight {boolean}
 * @param a.unconscious {boolean}
 * @return {{heal: number, steps: number, dice: boolean, reasons: string[], notes: string[]}} steps: up the condition
 *     track; dice: Force Recovery adds a roll; reasons: why the rules would not allow it now
 */
export function secondWind(a) {
    const has = name => a.names.some(n => `${n}`.trim().toLowerCase() === name.toLowerCase());
    const awake = !a.unconscious || has("Inborn Resilience");
    const reasons = [];
    if (a.health > a.max / 2 && !has("Vitality Surge")) reasons.push("is above half hit points");
    if (a.usedThisFight && !has("Unstoppable Combatant")) reasons.push("already caught one in this fight");
    if (!awake) reasons.push("is unconscious");

    const conBonus = Math.floor(((a.con || 10) - 10) / 2);
    const heal = Math.max(Math.floor(a.max / 4), a.con || 0)
        + (has("Hardy") ? 5 + a.level : 0)
        + (has("Sturdy") ? 5 + Math.floor(a.level / 2) : 0)
        + (has("Resurgent Vitality") ? Math.max(2 * conBonus, 2) : 0);
    const steps = (has("Recovering Surge") ? 1 : 0) + (has("Tested in Battle") ? 2 : 0)
        + (a.unconscious && has("Inborn Resilience") ? 3 : 0);
    return {heal, steps, dice: has("Force Recovery"), reasons, notes: REMINDERS.filter(has).map(name => `Also use ${name}`)};
}
