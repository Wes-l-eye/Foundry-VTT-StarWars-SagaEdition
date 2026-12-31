/**
 * A partly used pack remembers its share of a full one ("60/100"), because the same power pack holds a different number
 * of shots in each weapon.
 */
export const ROUNDS_LEFT = "roundsLeft";

/**
 * The changes that mark ammunition when it is taken out of a weapon.
 * @param {number} left rounds that were left in the weapon
 * @param {number} capacity rounds the weapon holds
 * @return {{key: string, value: *}[]} none for a full pack
 */
export function ejectedChanges(left, capacity) {
    if (left <= 0) return [{key: "suffix", value: "(Spent)"}, {key: "spent", value: true}];
    if (left >= capacity) return [];
    return [{key: "suffix", value: `(${left}/${capacity})`}, {key: ROUNDS_LEFT, value: `${left}/${capacity}`}];
}

/**
 * What loading a pack gives.
 * @param {{key: string, value: *}[]} changes the pack's changes
 * @param {number} capacity rounds the weapon holds
 * @return {{rounds: number, changes: {key: string, value: *}[]}} the rounds, and the pack's changes without the mark
 */
export function loadRounds(changes, capacity) {
    const mark = changes.find(change => change?.key === ROUNDS_LEFT);
    const [left, of] = `${mark?.value ?? ""}`.split("/").map(Number);
    if (!(left >= 0 && of > 0)) return {rounds: capacity, changes};
    return {
        rounds: Math.min(capacity, Math.max(1, Math.floor(capacity * left / of))),
        changes: changes.filter(change => change !== mark && !(change?.key === "suffix" && change.value === `(${mark.value})`))
    };
}

/**
 * The ammunition in use now. When an attachment or setting that is on names its own, what the weapon itself says no
 * longer counts, unless the setting repeats it.
 * @param {string[]} all everything that applies
 * @param {string[]} own what the weapon itself says
 * @param {string[]} modes what the settings that are on say
 * @return {string[]}
 */
export function ammoInUse(all, own, modes) {
    if (!modes.length) return all;
    const types = list => list.map(text => `${text}`.split(":")[0].toLowerCase());
    const dropped = types(own).filter(type => !types(modes).includes(type));
    return all.filter(text => !dropped.includes(types([text])[0]));
}

/**
 * What a weapon is loaded with: "Power Pack:50", or with the price and weight of a new one, "Slug Clip:10:40:0.2".
 * @param {string} text
 * @return {{type: string, capacity: string}|null} null if it can't be read
 */
export function parseAmmo(text) {
    const [type, capacity] = `${text ?? ""}`.split(":");
    return type && Number(capacity) > 0 ? {type, capacity} : null;
}
