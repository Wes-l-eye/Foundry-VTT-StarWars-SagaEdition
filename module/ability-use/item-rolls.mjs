/**
 * What an item says about rolls itself, for feats, talents and traits that a module or a GM has made up. Those of the
 * books go by their name, in reroll-rules.mjs, boosts.mjs and nearby-rules.mjs. No Foundry in here, so it can be tested
 * on its own.
 *
 * flags.sagaedition.rolls = {
 *   rerolls: [{on: ["persuasion"], keep: "better", per: "day", when: "to give an order"}],
 *   bonuses: [{on: ["stealth", "survival"], value: 2, when: "in the Sinks"}]
 * }
 *   on       skills in lower case. "knowledge" is all of them, "any" is every skill check, "attack" an attack
 *   when     what the character must be doing. The system can't know that, so a bonus with it has to be ticked
 *   keep     "better", "new" (the default) or "worse"
 *   per      "encounter" or "day". The description has to say so too ("once per encounter"), the count comes from there
 *   failed   only after a failure
 *   type     of a bonus, such as "morale". Of one type only the best counts
 *   ongoing  only while the ability is in use
 */

const KEEPS = ["better", "new", "worse"];
const LIMITS = ["encounter", "day", "round", "turn"];

const list = value => Array.isArray(value) ? value : [];
const skills = on => [on].flat().filter(s => typeof s === "string" && s).map(s => s.toLowerCase());
const words = value => typeof value === "string" ? value : "";
const rollsOf = item => item?.flags?.sagaedition?.rolls;

/** @return {object[]} in the shape of the entries in reroll-rules.mjs */
export const itemRerolls = item => list(rollsOf(item)?.rerolls).map(r => ({
    on: skills(r?.on), keep: KEEPS.includes(r?.keep) ? r.keep : "new",
    ...(words(r?.when) ? {when: r.when} : {}), ...(LIMITS.includes(r?.per) ? {per: r.per} : {}),
    ...(r?.failed ? {failed: true} : {}), ...(r?.ongoing ? {ongoing: true} : {})
})).filter(r => r.on.length);

/**
 * @param items {{id: string, name: string, flags: object}[]}
 * @param skill {string|null} the plain name of the skill in lower case, or null for an attack
 * @param isActive {function(object): boolean} whether an item is in use
 * @return {object[]} in the shape that boostOptions of boosts.mjs takes
 */
export const itemBonuses = (items, skill, isActive = () => false) => items.flatMap(item => list(rollsOf(item)?.bonuses).map((b, index) => {
    const on = skills(b?.on);
    const value = Number(b?.value) || 0;
    const fits = skill === null ? on.includes("attack")
        : on.some(s => s === "any" || s === skill || (s === "knowledge" && skill.startsWith("knowledge")));
    if (!value || !fits || (b.ongoing && !isActive(item))) return null;
    return {
        id: `item-${item.id}-${index}`, name: item.name, note: words(b.when), ask: !!words(b.when),
        give: {[skill === null ? "attack" : "skill"]: value, type: words(b.type)}
    };
}).filter(b => !!b));
