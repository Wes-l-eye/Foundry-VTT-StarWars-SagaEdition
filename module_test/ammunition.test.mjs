import {test} from "node:test";
import assert from "node:assert/strict";
import {ejectedChanges, loadRounds, parseAmmo} from "../module/item/ammunition/rounds.mjs";

test("a partly used pack comes out with the rounds it has left, and goes back in with them", () => {
    const own = {key: "actsAs", value: "Power Pack"};
    const changes = [own, ...ejectedChanges(60, 100)];
    assert.deepEqual(loadRounds(changes, 100), {rounds: 60, changes: [own]});
    assert.equal(loadRounds(changes, 50).rounds, 30);
});

test("the last round is not lost in a smaller weapon", () => {
    assert.equal(loadRounds(ejectedChanges(1, 100), 50).rounds, 1);
});

test("a full pack is not marked, and an empty one is spent", () => {
    assert.deepEqual(ejectedChanges(100, 100), []);
    assert.deepEqual(ejectedChanges(0, 100).map(change => change.key), ["suffix", "spent"]);
    assert.deepEqual(loadRounds([], 50), {rounds: 50, changes: []});
});

test("ammunition with a price and weight is read too", () => {
    assert.deepEqual(parseAmmo("Power Pack:50"), {type: "Power Pack", capacity: "50"});
    assert.deepEqual(parseAmmo("Slug Clip:10:40:0.2"), {type: "Slug Clip", capacity: "10"});
    assert.equal(parseAmmo("Slug Clip"), null);
    assert.equal(parseAmmo(undefined), null);
});
