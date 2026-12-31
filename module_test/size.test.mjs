import test from 'node:test';
import assert from 'node:assert/strict';
import {capitalShipPenalty, fallbackSize, getSize, knownSize, SMALL_GRAPPLE_PENALTY} from '../module/actor/size.mjs';
import {isBuiltIntoDroid} from '../module/actor/weightDelegate.mjs';
import {isStarshipManeuver} from '../module/actor/available-items.mjs';
import {getDistance} from '../module/common/util.mjs';

test('capital ships take -20 against anything smaller than Colossal', () => {
    for (const attacker of ["Colossal (Frigate)", "Colossal (Cruiser)", "Colossal (Station)"]) {
        assert.equal(capitalShipPenalty({attacker, target: "Gargantuan"}), -20);
        assert.equal(capitalShipPenalty({attacker, target: "Medium"}), -20);
        assert.equal(capitalShipPenalty({attacker, target: "Colossal"}), 0);
        assert.equal(capitalShipPenalty({attacker, target: "Colossal (Cruiser)"}), 0);
        assert.equal(capitalShipPenalty({attacker, target: "Huge", pointDefense: true}), 0);
        assert.equal(capitalShipPenalty({attacker, target: undefined}), 0);
    }
});

test('other attackers take no such penalty', () => {
    for (const attacker of ["Colossal", "Gargantuan", "Medium", undefined]) assert.equal(capitalShipPenalty({attacker, target: "Huge"}), 0);
});

test('a size nobody chose is not taken for Fine', () => {
    const actor = (names, index, name, system = {}) => ({items: names.map(n => ({name: n})), size: {sizeIndex: index, name}, system});
    assert.equal(knownSize(actor([], 0, "Fine")), undefined);
    assert.equal(knownSize(actor(["Small"], 3, "Small")), "Small");
    assert.equal(knownSize(actor(["Colossal"], 9, "Colossal (Frigate)")), "Colossal (Frigate)");
    assert.equal(knownSize(actor(["Fine"], 0, "Fine")), "Fine");
    assert.equal(knownSize(actor([], 0, "Fine", {size: "Medium"})), "Medium");
});

test('a character without a size trait has the size written down for it, or is Medium', () => {
    const actor = (type, size, ...items) => ({type, system: {size}, items: items.map(name => ({type: "trait", name}))});
    assert.equal(fallbackSize(actor("character", "Large")), "Large");
    assert.equal(fallbackSize(actor("character", "")), "Medium");
    assert.equal(fallbackSize(actor("character", undefined)), "Medium");
    assert.equal(fallbackSize(actor("character", "Fine")), "Medium");
    assert.equal(fallbackSize(actor("character", "Large", "Squad")), "Medium");
    assert.equal(fallbackSize(actor("vehicle", "Medium")), undefined);
    assert.equal(fallbackSize(undefined), undefined);
    assert.equal(getSize(actor("character", "Large", "Tiny")), "Tiny");
    assert.equal(getSize({...actor("character", ""), size: {name: "Small"}}), "Small");
});

test('the parts of a droid are not its load', () => {
    const item = (type, weight) => ({type, system: {changes: [{key: "cost", value: "5"}, {key: "weight", value: weight}]}});
    assert.equal(isBuiltIntoDroid(item("droid system", "5 Kilograms")), true);
    assert.equal(isBuiltIntoDroid(item("armor", "(8 x Cost Factor) kg")), true);
    assert.equal(isBuiltIntoDroid({type: "equipment", system: {changes: {a: {key: "weight", value: "(40 x Cost Factor) kg"}}}}), true);
    assert.equal(isBuiltIntoDroid(item("armor", "16 Kilograms")), false);
    assert.equal(isBuiltIntoDroid({type: "weapon", system: {}}), false);
});

test('only small sizes have a grapple penalty', () => {
    assert.deepEqual(SMALL_GRAPPLE_PENALTY, {Small: -5, Tiny: -10, Diminutive: -15, Fine: -20});
});

test('every diagonal counts as 2 squares', () => {
    const from = {x: 0.5, y: 0.5};
    assert.equal(getDistance(from, {x: 4.5, y: 0.5}), 4);
    assert.equal(getDistance(from, {x: 3.5, y: 3.5}), 6);
    assert.equal(getDistance(from, {x: -4.5, y: 2.5}), 7);
});

test('starship maneuvers are told apart from Force powers', () => {
    assert.equal(isStarshipManeuver({system: {activeCategory: "Starship Maneuvers"}}), true);
    assert.equal(isStarshipManeuver({system: {}}), false);
});
