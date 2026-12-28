/**
 * Active Effect change compatibility for Foundry v14.
 *
 * v14 moved `ActiveEffect#changes` to `ActiveEffect#system.changes` and changed the shape of each change:
 *  - the numeric `mode` became a string `type` ("add", "override", ..., or `custom.<n>` for unknown modes)
 *  - `value` is now JSON-deserialized ("10" is stored as 10, "true" as true, "[1,2]" as an array)
 *
 * The SWSE attribute engine still works in the v13 vocabulary (numeric modes from ACTIVE_EFFECT_MODES and
 * string values, compared with `=== "true"` and the like), and the system's own Item/Actor `system.changes`
 * keep that vocabulary. These helpers translate at the Active Effect boundary only:
 *  - read effect changes with {@link getEffectChanges} (normalized copies, v13 shape, no deprecation warning)
 *  - write effect changes with {@link toEffectChanges} / {@link prepareEffectCreateData}
 */
import {ACTIVE_EFFECT_MODES} from "../common/constants.mjs";

/** v14 change type → SWSE numeric mode. */
export const MODE_BY_TYPE = Object.freeze({
    custom: ACTIVE_EFFECT_MODES.CUSTOM,
    multiply: ACTIVE_EFFECT_MODES.MULTIPLY,
    add: ACTIVE_EFFECT_MODES.ADD,
    downgrade: ACTIVE_EFFECT_MODES.DOWNGRADE,
    upgrade: ACTIVE_EFFECT_MODES.UPGRADE,
    override: ACTIVE_EFFECT_MODES.OVERRIDE,
});

/** SWSE numeric mode → v14 change type. */
export const TYPE_BY_MODE = Object.freeze(Object.fromEntries(
    Object.entries(MODE_BY_TYPE).map(([type, mode]) => [mode, type])));

/**
 * Resolve the SWSE numeric mode of a change in either the v13 (`mode`) or v14 (`type`) shape.
 * Unknown v14 types fall back to ADD, matching how the attribute engine treats a missing mode.
 * @param {object} change
 * @return {number}
 */
export function getChangeMode(change) {
    if (!change) return ACTIVE_EFFECT_MODES.ADD;
    const {type} = change;
    if (typeof type === "string" && type.length > 0) {
        if (type in MODE_BY_TYPE) return MODE_BY_TYPE[type];
        const custom = /^custom\.(\d+)$/.exec(type);
        if (custom) return Number(custom[1]);
    }
    // Read `mode` from own data only: on v14 the core shim getter would log a deprecation warning.
    const mode = Object.getOwnPropertyDescriptor(change, "mode")?.value;
    if (mode !== undefined && mode !== null && mode !== "") {
        const numeric = Number(mode);
        if (Number.isFinite(numeric)) return numeric;
        if (typeof mode === "string" && mode in MODE_BY_TYPE) return MODE_BY_TYPE[mode];
    }
    return ACTIVE_EFFECT_MODES.ADD;
}

/**
 * Resolve the v14 change type for a change in either shape.
 * @param {object} change
 * @return {string}
 */
export function getChangeType(change) {
    if (typeof change?.type === "string" && change.type.length > 0) return change.type;
    const mode = getChangeMode(change);
    return TYPE_BY_MODE[mode] ?? `custom.${mode}`;
}

/**
 * Restore the v13 string form of a deserialized v14 change value.
 * @param {*} value
 * @return {string|*}
 */
export function serializeChangeValue(value) {
    if (value === undefined || value === null) return value;
    if (typeof value === "string") return value;
    if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") return `${value}`;
    try {
        return JSON.stringify(value);
    } catch (e) {
        return `${value}`;
    }
}

/**
 * Copy a change into the v13 shape the SWSE engine reads: numeric `mode`, string `value`.
 * Extra properties (source metadata, phase, priority) are preserved.
 * @param {object} change
 * @return {object|null}
 */
export function normalizeChange(change) {
    if (!change || typeof change !== "object") return null;
    const copy = {};
    for (const [k, v] of Object.entries(change)) {
        if (k === "effect") continue; // back-reference set on prepared copies; not plain data
        copy[k] = v;
    }
    copy.mode = getChangeMode(change);
    copy.value = serializeChangeValue(change.value);
    if (copy.key === undefined) copy.key = "";
    return copy;
}

/**
 * The raw change array of an Active Effect, in whichever shape this Foundry version stores it.
 * Avoids the deprecated v14 `ActiveEffect#changes` getter.
 * @param {ActiveEffect|object} effect
 * @return {object[]}
 */
export function getRawEffectChanges(effect) {
    if (!effect) return [];
    const candidates = [
        effect.system?.changes,
        effect._source?.system?.changes,
        Object.getOwnPropertyDescriptor(effect, "changes")?.value, // plain data objects (create data, CONFIG)
        effect._source?.changes,
    ];
    for (const candidate of candidates) {
        if (Array.isArray(candidate)) return candidate;
        if (candidate && typeof candidate === "object") return Object.values(candidate);
    }
    return [];
}

/**
 * The changes of an Active Effect (or effect-shaped data), normalized to the v13 shape.
 * @param {ActiveEffect|object} effect
 * @return {object[]}
 */
export function getEffectChanges(effect) {
    return getRawEffectChanges(effect).map(normalizeChange).filter(c => !!c);
}

/**
 * Convert SWSE changes (v13 shape) into v14 Active Effect change data.
 * @param {object[]|object} changes
 * @return {{key: string, value: *, type: string, priority: (number|null)}[]}
 */
export function toEffectChanges(changes = []) {
    const list = Array.isArray(changes) ? changes : Object.values(changes || {});
    return list.filter(c => !!c && typeof c === "object").map(change => {
        const priority = Number(change.priority);
        return {
            key: change.key ?? "",
            value: serializeChangeValue(change.value) ?? "",
            type: getChangeType(change),
            priority: Number.isFinite(priority) && change.priority !== "" && change.priority !== null ? priority : null,
        };
    });
}

/**
 * Prepare Active Effect create data: moves a top-level `changes` array (v13 shape) into `system.changes`
 * (v14 shape). Returns a new object; the input (often a shared constant) is not mutated.
 * @param {object} data
 * @return {object}
 */
export function prepareEffectCreateData(data) {
    if (!data || typeof data !== "object") return data;
    const copy = foundry.utils.deepClone(data);
    const hasTopLevel = Object.prototype.hasOwnProperty.call(copy, "changes");
    if (hasTopLevel || copy.system?.changes) {
        const source = hasTopLevel ? copy.changes : copy.system.changes;
        delete copy.changes;
        copy.system = copy.system ?? {};
        copy.system.changes = toEffectChanges(source);
    }
    // `label` (pre-v11) and `icon` (pre-v12) are long gone; keep data valid if old constants still use them.
    if (copy.label && !copy.name) copy.name = copy.label;
    delete copy.label;
    if (copy.icon && !copy.img) copy.img = copy.icon;
    delete copy.icon;
    return copy;
}

/**
 * Build an update for an effect's changes.
 * @param {object[]} changes changes in the v13 shape
 * @return {{"system.changes": object[]}}
 */
export function effectChangesUpdate(changes) {
    return {"system.changes": toEffectChanges(changes)};
}

/**
 * Select options for the SWSE change-mode dropdown, keyed by numeric mode (Item and Actor `system.changes`).
 * Uses SWSE's own labels so the dropdown doesn't depend on core localization keys that v14 reworked.
 * @return {Object<number, string>}
 */
export function changeModeChoices() {
    return Object.entries(ACTIVE_EFFECT_MODES).reduce((obj, [name, mode]) => {
        obj[mode] = game.i18n.localize(`SWSE.ChangeMode.${name}`);
        return obj;
    }, {});
}

/**
 * Select options for an Active Effect change's v14 `type`, with the same labels as {@link changeModeChoices}.
 * @return {Object<string, string>}
 */
export function changeTypeChoices() {
    return Object.entries(ACTIVE_EFFECT_MODES).reduce((obj, [name, mode]) => {
        obj[TYPE_BY_MODE[mode]] = game.i18n.localize(`SWSE.ChangeMode.${name}`);
        return obj;
    }, {});
}
