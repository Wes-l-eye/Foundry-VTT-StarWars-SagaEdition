/**
 * Helpers for looking inside a roll: splitting it into its modifiers, leaving some of them out, and working out what
 * the result means. Nothing here touches the interface.
 */

const isSign = term => term?.operator === "+" || term?.operator === "-";

/** Read a term's flavor, whether it was built by the system or restored from a chat message. */
const flavorOf = term => term?.options?.flavor || term?.flavor || "";

/**
 * Split terms into the pieces that are added together. A multiplied piece ("4d10 * 2") stays in one part.
 * @param terms {RollTerm[]}
 * @return {{sign: string, operator: RollTerm|null, terms: RollTerm[]}[]}
 */
export function splitTerms(terms) {
    const parts = [];
    let part = {sign: "+", operator: null, terms: []};
    for (const term of terms) {
        if (isSign(term)) {
            if (part.terms.length) parts.push(part);
            part = {sign: term.operator, operator: term, terms: []};
        } else {
            part.terms.push(term);
        }
    }
    if (part.terms.length) parts.push(part);
    return parts;
}

/** The reverse of splitTerms. */
export function joinParts(parts) {
    return parts.flatMap((part, i) => {
        if (i === 0 && part.sign !== "-") return part.terms;
        const operator = part.operator ?? new foundry.dice.terms.OperatorTerm({operator: part.sign});
        return [operator, ...part.terms];
    });
}

const prerequisitesOf = part => part.terms.flatMap(term => term.options?.prerequisites ?? []);

/** Does this part of the roll apply at the given range? */
export function meetsPrerequisites(part, {range} = {}) {
    return prerequisitesOf(part).every(p =>
        `${p.type}`.toLowerCase() !== "range" || `${p.requirement}`.toLowerCase() === `${range ?? ""}`.toLowerCase());
}

/**
 * List what a roll is made of. The first part (the d20, or the weapon's own dice) is the base.
 * @return {{index: number, label: string, value: string, amount: number|null, base: boolean, condition: string}[]}
 */
export function describeParts(roll) {
    return splitTerms(roll?.terms ?? []).map((part, index) => {
        const text = part.terms.map(term => term.operator ? term.operator : term.expression).join("");
        const single = part.terms.length === 1 ? part.terms[0].number : null;
        const isDice = part.terms.some(term => term.faces);
        const amount = !isDice && Number.isFinite(single) ? (part.sign === "-" ? -single : single) : null;
        return {
            index,
            label: part.terms.map(flavorOf).find(f => !!f) ?? "",
            value: `${index === 0 && part.sign === "+" ? "" : part.sign}${text}`,
            amount,
            base: index === 0,
            condition: prerequisitesOf(part).map(p => p.requirement).join(", ")
        };
    });
}

/** "1d20 + 12": the dice as they are, and every flat bonus added up. */
export function shortFormula(terms) {
    let flat = 0;
    const dice = [];
    for (const part of splitTerms(terms)) {
        const single = part.terms.length === 1 ? part.terms[0] : null;
        if (single && !single.faces && Number.isFinite(single.number)) {
            flat += part.sign === "-" ? -single.number : single.number;
            continue;
        }
        const text = part.terms.map(term => term.operator ? ` ${term.operator} ` : term.expression).join("");
        dice.push(dice.length ? `${part.sign} ${text}` : (part.sign === "-" ? `-${text}` : text));
    }
    if (!dice.length) return `${flat}`;
    if (flat) dice.push(`${flat < 0 ? "-" : "+"} ${Math.abs(flat)}`);
    return dice.join(" ");
}

/** The multiplier a weapon's own damage carries: 2 for "4d10x2", 1 for most weapons. */
export function weaponMultiplier(terms) {
    const [base] = splitTerms(terms ?? []);
    return (base?.terms ?? []).reduce((total, term, i, all) =>
        all[i - 1]?.operator === "*" && Number.isFinite(term.number) && !term.faces ? total * term.number : total, 1);
}

/** Multiply one part: a flat bonus becomes the multiplied number, dice get a "* 2" behind them. */
export function multiplyPart(part, multiplier) {
    if (multiplier === 1) return part;
    const [first] = part.terms;
    if (part.terms.length === 1 && !first.faces && Number.isFinite(first.number)) {
        first.number *= multiplier;
        return part;
    }
    const {NumericTerm, OperatorTerm} = foundry.dice.terms;
    return {...part, terms: [...part.terms, new OperatorTerm({operator: "*"}),
        new NumericTerm({number: multiplier, options: {flavor: "multiplier"}})]};
}

/**
 * Vehicle weapons deal (weapon + half heroic level + bonuses) x multiplier, so everything added to the weapon's own
 * "4d10 * 2" is multiplied as well. Every bonus stays a separate part, already multiplied, so that it can be left out.
 * @param {RollTerm[]} terms flat bonuses are changed in place
 * @return {RollTerm[]}
 */
export function multiplyBonuses(terms) {
    const multiplier = weaponMultiplier(terms);
    if (multiplier === 1) return terms;
    return joinParts(splitTerms(terms).map((part, i) => i ? multiplyPart(part, multiplier) : part));
}

/** The formula without bonuses that only count in some situations, such as at close range. */
export function plainFormula(roll) {
    return shortFormula(joinParts(splitTerms(roll.terms).filter(part => meetsPrerequisites(part, {range: ""}))));
}

export function signed(number) {
    return number < 0 ? `-${Math.abs(number)}` : `+${number}`;
}

/** The face that counts on the d20, also when two were rolled and one was dropped. */
export function naturalD20(roll) {
    const die = roll?.terms?.find(term => term.faces === 20);
    if (!die) return undefined;
    return (die.results.find(r => r.active !== false && !r.discarded) ?? die.results[0])?.result;
}

export const OUTCOMES = {
    critical: {label: "Critical Hit", css: "critical-success", hits: true, share: 1},
    hit: {label: "Hit", css: "success", hits: true, share: 1},
    evaded: {label: "Hit, Half Damage", css: "partial", hits: true, share: 0.5},
    half: {label: "Half Damage", css: "partial", hits: true, share: 0.5},
    miss: {label: "Miss", css: "failure", hits: false, share: 0},
    fumble: {label: "Automatic Miss", css: "critical-failure", hits: false, share: 0}
};

/**
 * What an attack does to one target.
 * @param total {number} the attack roll at this target's range
 * @param defense {number} Reflex Defense
 * @param autoHit {boolean} natural 20
 * @param autoMiss {boolean} natural 1, or a weapon that fails on more than that
 * @param critical {boolean} the die shows a critical threat
 * @param area {boolean} area attacks cannot be critical hits, and deal half damage on a near miss
 * @param evasion {boolean} takes half damage from an area attack that hits, and none from one that misses
 * @param cover {boolean} takes no damage from an area attack that misses
 * @param outOfReach {boolean} total cover: nothing gets there
 * @param safeInCover {boolean} with cover, not even an area attack that hits does damage
 * @param harmlessMiss {boolean} the same, for somebody without cybernetics whom an ion area attack misses
 * @return {keyof OUTCOMES}
 */
export function attackOutcome({total, defense, autoHit = false, autoMiss = false, critical = false, area = false,
    evasion = false, cover = false, harmlessMiss = false, outOfReach = false, safeInCover = false}) {
    if (outOfReach || (area && cover && safeInCover)) return "miss";
    const beats = !autoMiss && (autoHit || total >= defense);
    if (area) {
        if (beats && (autoHit || total >= 10)) return evasion ? "evaded" : "hit";
        return total >= 10 && !evasion && !cover && !harmlessMiss ? "half" : (autoMiss ? "fumble" : "miss");
    }
    if (beats) return critical ? "critical" : "hit";
    return autoMiss ? "fumble" : "miss";
}

/** Damage for one target after the attack's outcome and the button that was pressed. Always rounds down. */
export function shareOfDamage(total, {outcome = "hit", type = "damage"} = {}) {
    const byOutcome = Math.floor(total * (OUTCOMES[outcome]?.share || 1));
    if (type === "half") return Math.floor(byOutcome / 2);
    if (type === "double") return byOutcome * 2;
    return byOutcome;
}

/** The penalties every attack of a full attack takes, from the attacks that were chosen. */
export function fullAttackModifiers(options, dualWeaponModifier = -10, others = []) {
    const count = key => options.filter(o => o?.[key]).length;
    const modifiers = [];
    if (count("doubleAttack")) modifiers.push({value: -5, source: "Double Attack", type: "attack"});
    if (count("tripleAttack")) modifiers.push({value: -5, source: "Triple Attack", type: "attack"});
    if (count("standardAttack") > 1 || (count("standardAttack") && count("beastAttack"))) {
        modifiers.push({value: dualWeaponModifier, source: "Two Weapons", type: "attack"});
    }
    if (modifiers.length) {
        for (const value of others) modifiers.push({value, source: "Multiple Attacks", type: "attack"});
    }
    return modifiers.filter(m => Number(m.value) !== 0);
}

/**
 * Roll the dice of an evaluated roll again and keep everything else.
 * @param options.lowest {boolean} only the die that shows the least
 * @return {Promise<Roll>} a new roll
 */
export async function rerollDice(roll, {lowest = false} = {}) {
    const {Die, RollTerm} = foundry.dice.terms;
    const terms = roll.terms.map(term => {
        const copy = RollTerm.fromData(foundry.utils.deepClone(term.toJSON()));
        copy._evaluated = true;
        return copy;
    });
    if (lowest) {
        const shown = terms.filter(t => t.faces).flatMap(term => term.results.filter(r => r.active !== false && !r.discarded).map(result => ({term, result})));
        // Of two that show the same, the bigger die has more to gain.
        const [least] = shown.sort((a, b) => a.result.result - b.result.result || b.term.faces - a.term.faces);
        if (least) {
            const die = await new Die({number: 1, faces: least.term.faces}).evaluate();
            Object.assign(least.result, {active: false, rerolled: true});
            least.term.results.push({result: die.total, active: true});
        }
        return Roll.fromTerms(terms);
    }
    for (const [i, term] of terms.entries()) {
        if (!term.faces) continue;
        terms[i] = await new Die({number: term.number, faces: term.faces, modifiers: [...term.modifiers], options: {...term.options}}).evaluate();
    }
    return Roll.fromTerms(terms);
}

/** @return {number} how many dice count in an evaluated roll */
export const diceIn = roll => roll.terms.filter(t => t.faces).reduce((sum, t) => sum + t.results.filter(r => r.active !== false && !r.discarded).length, 0);

/** Copy evaluated terms, optionally swapping the d20, so that the original roll stays as it was. */
export function copyRoll(roll, {d20, extra = []} = {}) {
    const {RollTerm} = foundry.dice.terms;
    const terms = roll.terms.map(term => {
        if (d20 && term.faces === 20) return d20;
        const copy = RollTerm.fromData(foundry.utils.deepClone(term.toJSON()));
        copy._evaluated = true;
        return copy;
    });
    for (const term of extra) {
        term._evaluated = true;
        terms.push(term);
    }
    return Roll.fromTerms(terms);
}
