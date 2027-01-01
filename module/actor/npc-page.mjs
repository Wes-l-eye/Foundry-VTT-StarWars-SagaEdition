/** What goes where on the NPC sheet. Uses nothing of Foundry's, so it can be tested on its own. */

const PROFICIENCY = /^(Weapon|Exotic Weapon|Armor) Proficiency\s*\((.+)\)$/i;

/** Traits that only hold a number the page already shows, or a note about where something came from. */
const BUILT_IN = [
    /^(child|young adult|adult|middle age|old|venerable)$/i,
    /^(fine|diminutive|tiny|small|medium|large|huge|gargantuan|colossal)( \(.+\))?$/i,
    /^(strength|dexterity|constitution|intelligence|wisdom|charisma) \([+-]?\d+\)$/i,
    /\bspeed \(\d+\)$/i, /^natural armor \(/i, /^(conditional )?bonus feat\b/i, /^droid default\b/i,
    /^(homebrew content|untested)$/i
];
export const isBuiltIn = name => BUILT_IN.some(pattern => pattern.test(`${name}`.trim()));

/** @param source {string} the uuid of the compendium entry a character came from */
export const isPremade = source => /^Compendium\.sagaedition\.units[^.]*\./.test(source ?? "");

const IN_SIDEBAR = ["initiative", "perception"];

/** Trained skills first on the page; the others are there when you need them. */
export function splitSkills(skills) {
    const all = Object.entries(skills ?? {}).filter(([name, skill]) => skill && !skill.hide && !IN_SIDEBAR.includes(name.toLowerCase())).map(([name, skill]) => {
        const bonus = Number(skill.value) || 0;
        const value = bonus < 0 ? `${bonus}` : `+${bonus}`;
        return {name, value, formula: `1d20 ${value}`, variable: skill.variable, trained: !!skill.trained};
    });
    return {trained: all.filter(s => s.trained), others: all.filter(s => !s.trained)};
}

/**
 * Feats, talents and traits by what you do with them.
 * @param items {{id: string, name: string, img: string, usable: boolean, count: string, used: boolean}[]}
 */
export function splitAbilities(items) {
    const sorted = [...items].sort((a, b) => a.name.localeCompare(b.name));
    const proficiencies = [];
    const rest = [];
    for (const item of sorted) {
        const found = item.usable ? null : PROFICIENCY.exec(item.name.trim());
        if (found) proficiencies.push(/^armor/i.test(found[1]) ? `${found[2]} armor`.toLowerCase() : found[2].toLowerCase());
        else rest.push(item);
    }
    return {
        usable: rest.filter(i => i.usable), passive: rest.filter(i => !i.usable),
        proficiencies: [...new Set(proficiencies)].join(", ")
    };
}

/** How much of a Force power is left: a use is a checkbox that is ticked once it is spent. */
export function powerUses(quantity, uses) {
    const max = Math.max(Number(quantity) || 1, 1);
    const spent = Object.entries(uses ?? {}).filter(([n, used]) => used && Number(n) < max).length;
    return {max, left: max - spent};
}
