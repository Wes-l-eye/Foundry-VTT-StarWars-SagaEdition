import test from "node:test";
import assert from "node:assert/strict";
import {isBuiltIn, isPremade, powerUses, splitAbilities, splitSkills} from "../module/actor/npc-page.mjs";

test("trained skills come apart from the others, hidden ones and those of the sidebar are left out", () => {
    const {trained, others} = splitSkills({
        Endurance: {value: 9, trained: true, variable: "@Endurance"}, Swim: {value: -1}, Jump: {value: 0}, Secret: {value: 3, hide: true},
        Perception: {value: 4, trained: true}
    });
    assert.deepEqual(trained, [{name: "Endurance", value: "+9", formula: "1d20 +9", variable: "@Endurance", trained: true}]);
    assert.deepEqual(others.map(s => [s.name, s.value]), [["Swim", "-1"], ["Jump", "+0"]]);
});

test("abilities are split by use, and proficiencies become one line", () => {
    const item = (name, usable = false) => ({id: name, name, usable});
    const page = splitAbilities([item("Weapon Proficiency (Rifles)"), item("Rage", true), item("Indomitable"),
        item("Armor Proficiency (Light)"), item("Weapon Proficiency (Rifles)"), item("Devastating Attack (Pistols)")]);
    assert.deepEqual(page.usable.map(i => i.name), ["Rage"]);
    assert.deepEqual(page.passive.map(i => i.name), ["Devastating Attack (Pistols)", "Indomitable"]);
    assert.equal(page.proficiencies, "light armor, rifles");
});

test("a ticked use of a Force power is spent", () => {
    assert.deepEqual(powerUses(2, {0: true, 1: false}), {max: 2, left: 1});
    assert.deepEqual(powerUses(undefined, {3: true}), {max: 1, left: 1});
});

test("premades are known by the compendium they came from", () => {
    assert.equal(isPremade("Compendium.sagaedition.units-cl-1.Actor.P945iS7C3tFFQhH0"), true);
    assert.equal(isPremade("Compendium.sagaedition.vehicles.Actor.P945iS7C3tFFQhH0"), false);
    assert.equal(isPremade("Actor.P945iS7C3tFFQhH0"), false);
    assert.equal(isPremade(null), false);
});

test("traits that are already numbers on the page are left out", () => {
    for (const name of ["Adult", "Medium", "Strength (-2)", "Base Speed (6)", "Natural Armor (+1)", "Conditional Bonus Feat (Skill Focus (Stealth))"]) assert.equal(isBuiltIn(name), true, name);
    for (const name of ["Darkvision", "Force Resistance", "Expert Swimmer", "Great Fortitude", "Increased Speed"]) assert.equal(isBuiltIn(name), false, name);
});
