import {test} from "node:test";
import assert from "node:assert/strict";
import {fillMissingDamage, keepTypedTens, migrateMounts, mountStation} from "../module/actor/data/legacy.mjs";

const weapon = (id, extra = {}) => ({_id: id, type: "vehicleSystem", system: {subtype: "Weapon Systems", ...extra}});
const vehicle = (equippedIds, items) => ({type: "vehicle", system: {equippedIds}, items});

test("shipped vehicles mount their weapons at the listed stations", () => {
    const source = vehicle([
        {id: "a", type: "pilotInstalled", slot: 0}, {id: "b", type: "gunnerInstalled", slot: 1},
        {id: "c", type: "Installed", slot: 0}, {id: "d", type: "installed", slot: 0}, {id: "gone", type: "installed"}
    ], [weapon("a"), weapon("b"), weapon("c"), {_id: "d", system: {subtype: "Movement Systems"}}, weapon("e")]);
    migrateMounts(source);
    assert.deepEqual(source.items.map(i => i.system.equipped),
        ["pilotInstalled", "gunnerInstalled1", "gunnerInstalled0", "installed", undefined]);
});

test("a weapon that was unmounted or moved stays as it is", () => {
    const source = vehicle([{id: "a", type: "pilotInstalled"}, {id: "b", type: "pilotInstalled"}],
        [weapon("a", {equipped: null}), weapon("b", {equipped: "gunnerInstalled0"})]);
    migrateMounts(source);
    assert.deepEqual(source.items.map(i => i.system.equipped), [null, "gunnerInstalled0"]);
});

test("partial updates and other actors are left alone", () => {
    assert.doesNotThrow(() => { migrateMounts({}); migrateMounts({system: {equippedIds: []}}); });
    const source = {...vehicle([{id: "a", type: "pilotInstalled"}], [weapon("a")]), type: "character"};
    migrateMounts(source);
    assert.equal(source.items[0].system.equipped, undefined);
});

test("stations are named as crew links name them", () => {
    assert.deepEqual(mountStation("gunnerInstalled2"), {position: "Gunner", slot: 2});
    assert.deepEqual(mountStation("copilotInstalled"), {position: "Copilot", slot: 0});
    assert.equal(mountStation("installed"), undefined);
    assert.equal(mountStation(null), undefined);
});

const typed = (attributeGenerationType, int) => {
    const system = {attributeGenerationType, abilities: {int}};
    keepTypedTens(system);
    return system.abilities.int.base;
};

test("a typed score of 10 is final, whichever way the base was stored", () => {
    assert.equal(typed("Manual", {manual: "10", base: 10}), null);
    assert.equal(typed("Manual", {manual: "10"}), null);
});

test("other scores and other ways to generate them are untouched", () => {
    assert.equal(typed("Manual", {manual: "14", base: 10}), 10);
    assert.equal(typed("Manual", {manual: "-", base: 10}), 10);
    assert.equal(typed("Point Buy", {manual: "10", base: 10}), 10);
});

test("a shipped weapon without damage gets it, and a weapon with damage keeps its own", () => {
    const damage = system => {
        const source = {type: "vehicle", items: [{_id: "TpMgmGDPA4Ypkagk", system}]};
        fillMissingDamage(source);
        return Object.values(system.changes ?? system.attributes).filter(c => c.key === "damage").map(c => c.value);
    };
    assert.deepEqual(damage({attributes: {0: {key: "emplacementPoints", value: "5"}}}), ["9d10x2"]);
    assert.deepEqual(damage({changes: [{key: "damage", value: ""}]}), ["9d10x2"]);
    assert.deepEqual(damage({changes: [{key: "damage", value: "3d10x2"}]}), ["3d10x2"]);
});
