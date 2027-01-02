import {test} from "node:test";
import assert from "node:assert/strict";
import {boostOptions} from "../module/ability-use/boosts.mjs";
import {itemBonuses, itemRerolls} from "../module/ability-use/item-rolls.mjs";
import {rerollsFor} from "../module/ability-use/reroll-rules.mjs";

const item = (rolls, name = "My Trait") => ({id: name, name, type: "trait", flags: {sagaedition: {rolls}}});
const offers = (rerolls, roll) => {
    const own = item({rerolls});
    return rerollsFor([{...own, rerolls: itemRerolls(own)}], {skill: "persuasion", isSkill: true, power: null, failed: null, ...roll});
};

test("a reroll that the item brings along", () => {
    const [offer] = offers([{on: ["Persuasion"], keep: "better", per: "day", when: "to give an order"}]);
    assert.deepEqual([offer.keep, offer.per, offer.when, offer.name], ["better", "day", "to give an order", "My Trait"]);
    assert.equal(offers([{on: ["persuasion"]}])[0].keep, "new");
    assert.equal(offers([{on: ["stealth"]}]).length, 0);
    assert.equal(offers([{on: "persuasion", failed: true}], {failed: false}).length, 0);
});

test("nonsense on an item does no harm", () => {
    for (const rolls of [undefined, null, 3, {}, {rerolls: "x", bonuses: {}}, {rerolls: [null, {}, {on: [4]}], bonuses: [null, {on: "stealth"}, {value: 2}]}]) {
        assert.deepEqual(itemRerolls(item(rolls)), []);
        assert.deepEqual(itemBonuses([item(rolls)], "stealth"), []);
    }
    assert.deepEqual(itemRerolls({}), []);
});

test("a bonus that only counts sometimes has to be ticked", () => {
    const options = boosts => boostOptions(boosts, {kind: "skill"});
    const sometimes = item({bonuses: [{on: ["stealth", "knowledge"], value: 2, when: "in the Sinks"}]});
    const [option] = options(itemBonuses([sometimes], "stealth"));
    assert.deepEqual([option.checked, option.note, option.attack[0].value], [false, "in the Sinks", "+2"]);
    assert.equal(itemBonuses([sometimes], "knowledge (tactics)").length, 1);
    assert.equal(itemBonuses([sometimes], "pilot").length, 0);
    assert.equal(itemBonuses([sometimes], null).length, 0);
    assert.equal(options(itemBonuses([item({bonuses: [{on: "any", value: 1}]})], "pilot"))[0].checked, true);
});

test("a bonus while the ability is in use", () => {
    const running = item({bonuses: [{on: "attack", value: 1, ongoing: true}]});
    assert.equal(itemBonuses([running], null).length, 0);
    assert.equal(boostOptions(itemBonuses([running], null, () => true), {kind: "attack"})[0].checked, true);
});
