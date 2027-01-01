import test from 'node:test';
import assert from 'node:assert/strict';
import './setup.mjs';
import {getLocalChangesFilter, withSizeChanges} from '../module/attribute-helper.mjs';
import {meetsPrerequisites} from '../module/prerequisite.mjs';

const keys = changes => changes.map(change => change.key).sort();

test('a character gets what its size changes, once', () => {
    const old = [{key: "sizeIndex", value: 6}];
    const added = withSizeChanges({type: "character"}, old);
    for (const key of ["reflexDefenseBonusScalable", "skillBonusScalable", "damageThresholdSizeModifierScalable", "grappleSizeModifierScalable"]) {
        assert.equal(added.filter(change => change.key === key).length, 1, key);
    }
    assert.deepEqual(keys(withSizeChanges({type: "character"}, added)), keys(added));
    assert.equal(withSizeChanges({type: "vehicle"}, old), old);
    assert.equal(withSizeChanges({type: "weapon"}, old), old);
});

test('each group in an either/or prerequisite gets its own answer', () => {
    const type = requirement => ({type: "TYPE", requirement, text: requirement});
    const and = (...children) => ({type: "AND", text: "group", children});
    const either = (...children) => ({type: "OR", count: 1, text: "either", children});
    const actor = {type: "character", system: {}, items: [], effects: []};
    assert.equal(meetsPrerequisites(actor, either(and(type("vehicle")), and(type("character")))).doesFail, false);
    assert.equal(meetsPrerequisites(actor, either(and(type("character")), and(type("vehicle")))).doesFail, false);
    assert.equal(meetsPrerequisites(actor, either(and(type("vehicle")), and(type("npc")))).doesFail, true);
});

test('a carried item keeps its size to itself', () => {
    const kept = (type, change, flags) => [change].filter(getLocalChangesFilter({type}, flags)).length === 1;
    const asked = ["REQUESTED_BY_ACTOR"];
    assert.equal(kept("equipment", {key: "size", value: "Large"}, asked), false);
    assert.equal(kept("equipment", {key: "size", value: "+1"}, asked), true);
    assert.equal(kept("equipment", {key: "weight", value: "110"}, asked), true);
    assert.equal(kept("equipment", {key: "size", value: "Large"}, []), true);
    assert.equal(kept("trait", {key: "size", value: "Large"}, asked), true);
});
