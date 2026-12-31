import test from 'node:test';
import assert from 'node:assert/strict';
import {countStarshipManeuvers, featCategory, reduceAvailable, startingFeatProvision} from '../module/actor/available-items.mjs';
import {levelHitPoints} from '../module/actor/hit-points.mjs';

const feat = (finalName, system = {}) => ({finalName, system: {possibleProviders: [], ...system}});

test('a feat recorded as a General Feat stays a General Feat', () => {
    // Before, a recorded "General Feats" was overridden by any bonus-feat list the feat is on.
    const available = {"General Feats": 2, "Soldier Bonus Feats": 1};
    const f = feat("Toughness", {activeCategory: "General Feats", possibleProviders: ["General Feats", "Soldier Bonus Feats"]});
    assert.equal(featCategory(f, available), "General Feats");
});

test('a recorded category given as a one-item list is used', () => {
    assert.equal(featCategory(feat("Dodge", {activeCategory: ["Jedi Bonus Feats"]}), {}), "Jedi Bonus Feats");
});

test('an unrecorded feat goes to a bonus pool only while it has picks left', () => {
    const f = feat("Weapon Focus (Pistols)", {possibleProviders: ["General Feats", "Soldier Bonus Feats", "Noble Bonus Feats"]});
    assert.equal(featCategory(f, {"General Feats": 1, "Soldier Bonus Feats": 1}), "Soldier Bonus Feats");
    assert.equal(featCategory(f, {"General Feats": 1}), "General Feats"); // the character has no such bonus feat
    assert.equal(featCategory(f, {"General Feats": 1, "Noble Bonus Feats": 0}), "General Feats");
});

test('specific provisions and starting-feat groups still apply', () => {
    assert.equal(featCategory(feat("Linguist"), {}, {"FEAT:Linguist": "Bothan species feat"}), "Bothan species feat");
    assert.equal(featCategory(feat("Point-Blank Shot"), {"Scoundrel Starting Feats": 3}, {}, {"Scoundrel Starting Feats": ["Point-Blank Shot"]}), "Scoundrel Starting Feats");
    assert.equal(featCategory(feat("Point-Blank Shot"), {}, {}, {"Scoundrel Starting Feats": ["Point-Blank Shot"]}), "General Feats");
});

test('an overspent pool charges the rest to the backup pool', () => {
    // Before, the overflow was dropped, so General Feats looked unspent.
    const available = {"General Feats": 2, "Soldier Bonus Feats": 1};
    reduceAvailable(available, "Soldier Bonus Feats", 1, "General Feats");
    assert.deepEqual(available, {"General Feats": 2});
    reduceAvailable(available, "Soldier Bonus Feats", 1, "General Feats");
    assert.deepEqual(available, {"General Feats": 1});
    reduceAvailable(available, "Jedi Bonus Feats", 1, "General Feats"); // a pool the character doesn't have
    assert.deepEqual(available, {});
    reduceAvailable(available, "General Feats", 1, "General Feats");
    assert.deepEqual(available, {"General Feats": -1}); // one feat too many is still reported
});

test('reduceAvailable without a backup pool', () => {
    const available = {"Jedi Talent Trees": 1, "Force Powers": 2};
    reduceAvailable(available, "Jedi Talent Trees");
    reduceAvailable(available, "Force Powers", 3, "Force Powers");
    assert.deepEqual(available, {"Force Powers": -1});
    reduceAvailable(available, undefined);
    assert.deepEqual(available, {"Force Powers": -1});
});

test('negative Constitution lowers hit points per level, minimum 1', () => {
    assert.equal(levelHitPoints(18, -3), 15); // 1st-level Noble with Con 4
    assert.equal(levelHitPoints(4, -3), 1);
    assert.equal(levelHitPoints("6", -5), 1); // rolled HP can be stored as text
    assert.equal(levelHitPoints(30, 2), 32);
    assert.equal(levelHitPoints(undefined, 0), 1);
});

test('an uploaded class level opens the right starting-feat pool', () => {
    // 1st character level: all of the class's starting feats.
    assert.equal(startingFeatProvision("Scoundrel", {isFirstLevel: true, availableClassFeats: 3, firstLevelOfClass: true}), "Scoundrel Starting Feats:3");
    // Multiclassing: one starting feat. Before, this was never opened on upload, so the feat was charged to General Feats.
    assert.equal(startingFeatProvision("Soldier", {isFirstLevel: false, availableClassFeats: 5, firstLevelOfClass: true}), "Soldier Starting Feats");
    // Later levels of a class, and classes without starting feats, open none.
    assert.equal(startingFeatProvision("Soldier", {isFirstLevel: false, availableClassFeats: 5, firstLevelOfClass: false}), null);
    assert.equal(startingFeatProvision("Jedi Knight", {isFirstLevel: false, availableClassFeats: 0, firstLevelOfClass: true}), null);
});

test('Starship Tactics gives 1 + Wisdom modifier maneuvers each time', () => {
    const maneuver = quantity => ({system: {activeCategory: "Starship Maneuvers", quantity}}), power = {system: {quantity: 1}};
    const left = (tactics, powers, wisdom) => {
        const available = {"Force Powers": 1};
        countStarshipManeuvers(available, {feats: [{name: "Force Training"}, ...Array(tactics).fill({name: "Starship Tactics"})], powers, wisdom});
        assert.equal(available["Force Powers"], 1);
        return available["Starship Maneuvers"];
    };
    assert.equal(left(0, [power], 3), undefined);
    assert.equal(left(1, [], 2), 3);
    assert.equal(left(2, [maneuver(1), power], 2), 5);
    assert.equal(left(1, [], -2), 1);
    assert.equal(left(1, [maneuver(2), maneuver(undefined)], 2), undefined);
    assert.equal(left(0, [maneuver(1)], 0), -1);
});

test('a multiclass starting feat uses its own slot, not a General Feat', () => {
    // Scoundrel 1 / Soldier 3: General Feats 1 + floor(4/3) = 2, and two general feats taken.
    const available = {"General Feats": 2, "Scoundrel Starting Feats": 3, "Soldier Starting Feats": 1, "Soldier Bonus Feats": 1};
    const feats = [
        feat("Point-Blank Shot", {activeCategory: "Scoundrel Starting Feats"}),
        feat("Weapon Proficiency (Pistols)", {activeCategory: "Scoundrel Starting Feats"}),
        feat("Weapon Proficiency (Simple Weapons)", {activeCategory: "Scoundrel Starting Feats"}),
        feat("Armor Proficiency (Light)", {activeCategory: "Soldier Starting Feats"}),
        feat("Weapon Focus (Pistols)", {activeCategory: "Soldier Bonus Feats"}),
        feat("Precise Shot", {activeCategory: "General Feats"}),
        feat("Toughness", {activeCategory: "General Feats"}),
    ];
    for (const f of feats) reduceAvailable(available, featCategory(f, available), 1, "General Feats");
    assert.deepEqual(available, {});
});
