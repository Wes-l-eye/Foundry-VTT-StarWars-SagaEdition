import {test} from "node:test";
import assert from "node:assert/strict";
import {ammoInUse, ejectedChanges, loadRounds, parseAmmo} from "../module/item/ammunition/rounds.mjs";

test("a partly used pack comes out with the rounds it has left, and goes back in with them", () => {
    const own = {key: "actsAs", value: "Power Pack"};
    const changes = [own, ...ejectedChanges(60, 100)];
    assert.deepEqual(loadRounds(changes, 100), {rounds: 60, changes: [own]});
    assert.equal(loadRounds(changes, 50).rounds, 30);
});

test("an attachment that is on uses its own ammunition", () => {
    const own = ["Power Pack:60", "gas canister:300"];
    assert.deepEqual(ammoInUse(own, own, []), own);
    assert.deepEqual(ammoInUse([...own, "PEP Cartridge:15:100:0.5"], own, ["PEP Cartridge:15:100:0.5"]), ["PEP Cartridge:15:100:0.5"]);
    const rifle = ["Power Pack:60", "Gas Canister:300"];
    assert.deepEqual(ammoInUse([...own, ...rifle], own, rifle), [...own, ...rifle]);
    assert.deepEqual(ammoInUse([...own, "Shell:1", "Grenade:4"], own, ["Shell:1"]), ["Shell:1", "Grenade:4"]);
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
