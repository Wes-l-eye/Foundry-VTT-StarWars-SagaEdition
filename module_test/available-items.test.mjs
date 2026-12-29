import test from 'node:test';
import assert from 'node:assert/strict';
import {featCategory, reduceAvailable} from '../module/actor/available-items.mjs';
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
