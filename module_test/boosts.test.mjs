import test from "node:test";
import assert from "node:assert/strict";
import {boostOf, boostOptions, changesByName, hasBoost, multiattackRelief} from "../module/ability-use/boosts.mjs";

const power = (name, text, spent) => boostOf({type: "forcePower", name}, {text, spent});
const talent = (name, context) => boostOf({type: "talent", name}, context);
const attack = (boosts, extra) => boostOptions(boosts, {kind: "attack", melee: true, ...extra});

test("Battle Strike reads its dice from the result", () => {
    const text = "Gain a +1 Force bonus on your next attack roll and deal an additional 2d6 points of damage if the attack hits.";
    assert.deepEqual(power("Battle Strike", text).give, {attack: 1, damage: "2d6", type: "Force", next: true});
    assert.equal(power("Battle Strike", text, true).give.damage, "4d6");
});

test("Dark Rage and Surge", () => {
    const rage = "You gain a +4 Rage bonus on melee attack rolls and melee damage rolls until the end of your turn.";
    assert.equal(power("Dark Rage", rage).give.attack, 4);
    assert.equal(power("Dark Rage", rage).ending, "thisTurn");
    assert.equal(power("Dark Rage", rage, true).ending, "encounter");
    const surge = "You gain a +20 Force bonus on Jump checks and your speed increases by 4 squares until the start of your next turn.";
    assert.deepEqual(power("Surge", surge).give.changes.map(c => c.value), ["jump:20", "4"]);
    assert.deepEqual(power("Surge", surge, true).give.changes.map(c => c.value), ["jump:30", "6"]);
});

test("the talent Surge is not the Force power", () => assert.equal(hasBoost({type: "talent", name: "Surge"}), false));

test("Dreadful Rage makes a Rage stronger", () => {
    assert.equal(boostOf({type: "trait", name: "Rage"}).give.attack, 2);
    assert.equal(boostOf({type: "trait", name: "Rage"}, {has: n => n === "Dreadful Rage"}).give.damage, "5");
});

test("Distant Command keeps Born Leader going out of sight", () => {
    assert.equal(talent("Born Leader").holds, true);
    assert.equal(talent("Born Leader", {has: n => n === "Distant Command"}).holds, false);
});

test("bonuses of one type don't add up, others do", () => {
    const [meditation, leader, confidence] = attack([
        {id: "a", name: "Battle Meditation", give: {attack: 1, type: "insight"}},
        {id: "b", name: "Born Leader", give: {attack: 1, type: "insight"}},
        {id: "c", name: "Inspire Confidence", give: {attack: 1, type: "morale"}}
    ]);
    assert.equal(meditation.label, "Battle Meditation");
    assert.equal(leader.label, "Inspire Confidence");
    assert.equal(confidence, undefined);
});

test("a smaller bonus of the same type still gives its dice", () => {
    const options = attack([
        {id: "a", name: "Concentration", give: {attack: 5, type: "Force", next: true}},
        {id: "b", name: "Battle Strike", give: {attack: 1, damage: "2d6", type: "Force", next: true}}
    ]);
    assert.deepEqual(options.map(o => [o.attack.length, o.damage.length]), [[1, 0], [0, 1]]);
});

test("Rage only counts in melee, and only the best one", () => {
    const boosts = [{id: "a", name: "Rage", give: {attack: 2, damage: "2", type: "Rage", when: "melee"}},
        {id: "b", name: "Dark Rage", give: {attack: 6, damage: "6", type: "Rage", when: "melee"}}];
    assert.deepEqual(attack(boosts).map(o => o.label), ["Dark Rage"]);
    assert.deepEqual(attack(boosts, {melee: false}), []);
});

test("Disruptive takes away morale and insight, Outmaneuver only for attacks", () => {
    const inspired = {id: "a", name: "Inspire Confidence", give: {attack: 1, skill: 1, type: "morale"}};
    const skill = boosts => boostOptions(boosts, {kind: "skill"});
    assert.equal(skill([inspired]).length, 1);
    assert.equal(skill([inspired, {id: "b", name: "x", give: {suppress: ["morale", "insight"]}}]).length, 0);
    const outmaneuver = {id: "b", name: "x", give: {suppress: ["competence", "insight", "morale"], attackOnly: true}};
    assert.equal(skill([inspired, outmaneuver]).length, 1);
    assert.equal(attack([inspired, outmaneuver]).length, 0);
});

test("a boost against one opponent", () => {
    const target = hits => attack([{id: "a", name: "Hunter's Target", against: "Vost", hits, give: {damage: "3"}}]);
    assert.equal(target(true)[0].checked, true);
    assert.equal(target(false).length, 0);
    assert.equal(target(null)[0].checked, false);
    assert.match(target(null)[0].note, /against Vost/);
});

test("no class level gives no damage", () => {
    assert.deepEqual(attack([{id: "a", name: "Hunter's Target", give: talent("Hunter's Target").give}]), []);
});

test("changes by name leave a character's own changes alone", () => {
    assert.equal(changesByName({type: "feat", name: "Strong in the Force", system: {}})[0].value, "8");
    assert.deepEqual(changesByName({type: "feat", name: "Strong in the Force", system: {changes: [{key: "forceDieSize", value: 8}]}}), []);
    assert.deepEqual(changesByName({type: "weapon", name: "Expert Grappler"}), []);
});

test("Multiattack Proficiency by weapon, and never more than the penalty", () => {
    const talents = ["Multiattack Proficiency (Pistols)", "Multiattack Proficiency (Pistols)", "Multiattack Proficiency (Rifles) (Carbineer Talent Tree)"];
    assert.equal(multiattackRelief(talents, ["Blaster Pistol", "Pistols"], -5), 4);
    assert.equal(multiattackRelief(talents, ["Rifles"], -10), 2);
    assert.equal(multiattackRelief(talents, ["Pistols"], -2), 2);
    assert.equal(multiattackRelief(talents, ["Lightsabers"], -5), 0);
});
