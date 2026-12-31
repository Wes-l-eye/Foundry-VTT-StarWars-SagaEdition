import test from 'node:test';
import assert from 'node:assert/strict';
import {capitalShipPenalty, knownSize, SMALL_GRAPPLE_PENALTY} from '../module/actor/size.mjs';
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
