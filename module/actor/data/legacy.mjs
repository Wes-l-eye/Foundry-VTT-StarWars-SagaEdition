/** Where a mounted vehicle system sits: "gunnerInstalled1" is weapon mounts for Gunner 1. */
const MOUNT = /^(pilot|copilot|commander|systemOperator|engineer|gunner)Installed(\d*)$/;
const POSITION_NAMES = {
    pilot: "Pilot", copilot: "Copilot", commander: "Commander", systemOperator: "System Operator",
    engineer: "Engineer", gunner: "Gunner"
};

/**
 * @param {string} equipped an item's system.equipped
 * @return {{position: string, slot: number}|undefined} the crew station that uses it, as crew links name it
 */
export function mountStation(equipped) {
    const match = MOUNT.exec(equipped ?? "");
    if (!match) return undefined;
    return {position: POSITION_NAMES[match[1]], slot: Number(match[2] || 0)};
}

/**
 * Vehicles used to keep what is mounted where in a list on the vehicle, `system.equippedIds`; now each item says so
 * itself in `system.equipped`. Every shipped vehicle still has only the list. An item that was unmounted since has
 * `equipped: null`, so only items that never had a value are filled in.
 * @param {object} source an actor's source data, changed in place
 */
export function migrateMounts(source) {
    const mounts = source?.system?.equippedIds;
    if (!mounts || !Array.isArray(source.items)) return;
    if (!["vehicle", "npc-vehicle"].includes(source.type)) return;
    for (const mount of Object.values(mounts)) {
        const item = source.items.find(i => i._id === mount?.id);
        if (!item?.system || item.system.equipped !== undefined || !mount.type) continue;
        const isWeapon = item.system.subtype?.toLowerCase() === "weapon systems";
        if (mount.type === "gunnerInstalled") item.system.equipped = `gunnerInstalled${mount.slot || 0}`;
        // A weapon without a station goes to the first gunner; anything else is simply installed.
        else if (mount.type === "Installed") item.system.equipped = isWeapon ? "gunnerInstalled0" : "installed";
        else item.system.equipped = mount.type;
    }
}

/**
 * With typed scores, `manual` is the final score. A 10 there looks like an untouched default, which would add the
 * species adjustment a second time; having no base says that it was typed. Only for data that is being converted.
 * @param {object} system a character's source system data, changed in place
 */
export function keepTypedTens(system) {
    if (system.attributeGenerationType !== "Manual") return;
    for (const ability of Object.values(system.abilities)) {
        if (Number(ability?.manual) === 10 && Number(ability.base ?? 10) === 10) ability.base = null;
    }
}

/** Weapons on shipped vehicles that were saved without their damage, by item id. Values are from the SWSE wiki. */
const MISSING_DAMAGE = {
    TpMgmGDPA4Ypkagk: "9d10x2", // Arquitens-Class Command Cruiser, concussion missile launcher
    ZWLT10lah8qBdXcA: "5d10x2", // The Mynock, medium laser cannon
    U8OWkhRcPBiLETDf: "6d10x2", // The Mynock, heavy laser cannon
    Cf51mq7EsDjasDjj: "6d10x2", // The Mynock, quad laser cannon
    QW3wPuLjS4WvPQDH: "4d10x2", // Dark Squadron TIE Fighter, laser cannon
    "0gcFzi30RffpzH1A": "6d10x2", // Dark Squadron TIE Fighter, laser cannon with Burst Fire
    lGlSiiLRSOLrQgrz: "6d10x2" // The Grinning Liar, medium laser cannon
};

/**
 * Fill in damage that a shipped vehicle's weapon lacks. Embedded items keep their id when a vehicle is imported, so
 * this also repairs vehicles that are already in a world. A weapon that has damage is left alone.
 * @param {object} source an actor's source data, changed in place
 */
export function fillMissingDamage(source) {
    if (!["vehicle", "npc-vehicle"].includes(source?.type) || !Array.isArray(source.items)) return;
    for (const item of source.items) {
        const value = MISSING_DAMAGE[item?._id];
        if (!value || !item.system) continue;
        const list = item.system.changes ?? item.system.attributes ?? (item.system.changes = []);
        const existing = Object.values(list).find(change => change?.key === "damage");
        if (`${existing?.value ?? ""}`.trim()) continue;
        if (existing) existing.value = value;
        else if (Array.isArray(list)) list.push({key: "damage", value, mode: 2});
        else list[Object.keys(list).length] = {key: "damage", value, mode: 2};
    }
}
