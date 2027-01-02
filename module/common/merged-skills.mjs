/**
 * House rules that roll several skills into one. Each has its own setting. Nothing a character has stored is changed by
 * them, so they can be turned on and off at any time. No Foundry in here, so it can be tested on its own.
 *
 *   setting  the system setting that turns it on
 *   grouped  the skills it replaces
 *   classes  for a skill that replaces none: the classes that can train it
 */
export const MERGED_SKILLS = {
    "Athletics": {setting: "mergeAthletics", grouped: ["Climb", "Jump", "Swim"], ability: "str", uut: true, acp: true},
    "Agility": {setting: "mergeAgility", grouped: ["Acrobatics", "Jump"], ability: "dex", uut: true, acp: true},
    "Diplomacy": {setting: "mergeDiplomacy", grouped: ["Gather Information", "Persuasion"], ability: "cha", uut: true, acp: false},
    "Knowledge (Force)": {
        setting: "knowledgeForce", grouped: [], ability: "int", uut: true, acp: false,
        classes: ["Jedi", "Noble", "Scoundrel", "Scout", "Soldier", "Technician", "Force Prodigy"]
    }
};

const lower = text => `${text ?? ""}`.trim().toLowerCase();

/**
 * @param isOn {function(string): boolean} whether a setting is on
 * @return {Map<string, object>|undefined} the skills in use at this table. Jump goes to Agility when Athletics wants it too
 */
export function mergedSkillsFor(isOn) {
    const used = Object.entries(MERGED_SKILLS).filter(([, {setting}]) => isOn(setting));
    if (!used.length) return undefined;
    const agile = used.some(([name]) => name === "Agility");
    return new Map(used.map(([name, {setting, ...skill}]) => [name,
        {...skill, grouped: skill.grouped.filter(part => !(name === "Athletics" && agile && part === "Jump"))}]));
}

/** @return {string} the skill that is used for this one: "Athletics" for "Climb" when they are merged, or else the name itself */
export const nameInUse = (name, merged) => [...merged ?? []].find(([, {grouped}]) => grouped?.some(part => lower(part) === lower(name)))?.[0] ?? name;

/**
 * The skills as this table uses them, from what a character has stored. A merged skill that nobody has ticked or unticked
 * yet is trained if one of its parts is.
 */
export function settleSkills(stored, merged) {
    const settled = {...stored};
    for (const name of Object.keys(MERGED_SKILLS)) if (!merged?.has(name)) delete settled[name];
    for (const [name, {grouped = []}] of merged ?? []) {
        const own = stored[name] ?? {};
        settled[name] = {
            ...own, trained: own.trained ?? grouped.some(part => !!stored[part]?.trained),
            parts: {...own.parts, ...Object.fromEntries(grouped.filter(part => stored[part]).map(part => [part, {manualBonus: stored[part].manualBonus || 0}]))}
        };
        for (const part of grouped) delete settled[part];
    }
    return settled;
}

const PART = new RegExp(`^(${Object.keys(MERGED_SKILLS).filter(name => MERGED_SKILLS[name].grouped.length).join("|")}) \\((.+)\\)$`, "i");

/** @return {string} "climb" for "athletics (climb)", which is how the sheet shows one part of a merged skill */
export function partName(title) {
    const [, whole, part] = PART.exec(title) ?? [];
    const found = whole && Object.entries(MERGED_SKILLS).find(([name]) => lower(name) === lower(whole))[1].grouped.find(p => lower(p) === lower(part));
    return found ? lower(found) : title;
}

/** @return {boolean} whether this merged skill replaces that one, both in lower case */
export const isPartOf = (part, whole) => Object.entries(MERGED_SKILLS).some(([name, {grouped}]) => lower(name) === whole && grouped.some(p => lower(p) === part));
