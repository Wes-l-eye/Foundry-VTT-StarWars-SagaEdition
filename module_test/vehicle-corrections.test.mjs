import {test} from "node:test";
import assert from "node:assert/strict";
import {correctVehicle} from "../module/actor/data/vehicle-corrections.mjs";

const correct = (...items) => {
    const source = {type: "vehicle", items};
    correctVehicle(source);
    return source.items;
};
const values = (item, key) => Object.values(item.system.changes ?? item.system.attributes)
    .filter(c => c.key === key).map(c => c.value);
const damage = (_id, system) => values(correct({_id, system})[0], "damage");

test("a shipped weapon without damage gets it, and a weapon with damage keeps its own", () => {
    assert.deepEqual(damage("TpMgmGDPA4Ypkagk", {attributes: {0: {key: "emplacementPoints", value: "5"}}}), ["9d10x2"]);
    assert.deepEqual(damage("TpMgmGDPA4Ypkagk", {changes: [{key: "damage", value: ""}]}), ["9d10x2"]);
    assert.deepEqual(damage("TpMgmGDPA4Ypkagk", {changes: [{key: "damage", value: "3d10x2"}]}), ["3d10x2"]);
});

test("a shipped value becomes the wiki's, and a value the user typed stays", () => {
    assert.deepEqual(damage("SRAWels3YEWFXp1H", {changes: [{key: "damage", value: "3d10x5"}]}), ["5d10x5"]);
    assert.deepEqual(damage("SRAWels3YEWFXp1H", {changes: [{key: "damage", value: "8d10x5"}]}), ["8d10x5"]);
});

test("the Advanced V-19's template bonuses no longer add to its finished numbers, unless the user set one", () => {
    const bonus = value => values(correct({_id: "0yXwcgSbcehKpIte", type: "trait", name: "Strength",
        system: {changes: [{key: "strengthBonus", value}]}})[0], "strengthBonus");
    assert.deepEqual(bonus("+36"), ["+0"]);
    assert.deepEqual(bonus("+3"), ["+3"]);
});

test("a vehicle with two stat blocks uses the first", () => {
    const block = (hp, dex) => [{key: "hitPointEq", value: hp}, {key: "baseDexterity", value: dex}];
    const [item] = correct({_id: "tR8oVAeL8kbqpSSy", system: {changes: [...block("4500", "0"), ...block("108000", "1")]}});
    assert.deepEqual(values(item, "hitPointEq"), ["4500"]);
    assert.deepEqual(values(item, "baseDexterity"), ["0"]);
    correct(item);
    assert.deepEqual(values(item, "hitPointEq"), ["4500"]);
});

test("a vehicle without a size becomes Colossal once, unless it was given a size", () => {
    const base = () => ({_id: "PwkrvII1CV8ZVtZK", type: "vehicleBaseType", system: {attributes: {3: {key: "crew", value: "2"}}}});
    const [falcon] = correct(base(), {_id: "x", type: "trait", name: "Medium"});
    correct(falcon);
    assert.deepEqual(values(falcon, "size"), ["Colossal"]);
    assert.deepEqual(values(falcon, "reflexDefenseBonus"), ["-10"]);
    assert.deepEqual(values(falcon, "crew"), ["2"]);
    assert.deepEqual(values(correct(base(), {_id: "x", type: "trait", name: "Gargantuan"})[0], "size"), []);
});

test("a larger Colossal size gets its name and its numbers, once", () => {
    const trait = {_id: "J1w4SvxsmmMW4Vh9", type: "trait", name: "Colossal", system: {changes: [], attributes: {
        0: {key: "damageThresholdSizeModifier", value: 50}, 1: {key: "reflexDefenseBonus", value: -10}}}};
    const again = {_id: "KLj5u7pVhwwoqoCe", type: "trait", name: "Colossal", system: {changes: [{key: "reflexDefenseBonus", value: "-10"}]}};
    correct(trait, again);
    assert.equal(trait.name, "Colossal (Station)");
    assert.equal(trait.system.attributes[0].value, "500");
    assert.equal(trait.system.attributes[1].value, -10);
    assert.deepEqual(again.system.changes, []);
});

test("other vehicles, characters and partial updates are left alone", () => {
    assert.equal(correct({_id: "other", type: "trait", name: "Colossal"})[0].name, "Colossal");
    assert.doesNotThrow(() => { correctVehicle({}); correctVehicle(undefined); correct({_id: "SRAWels3YEWFXp1H"}); });
    const source = {type: "character", items: [{_id: "SRAWels3YEWFXp1H", system: {changes: [{key: "damage", value: "3d10x5"}]}}]};
    correctVehicle(source);
    assert.equal(source.items[0].system.changes[0].value, "3d10x5");
});
