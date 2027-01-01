import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {attackSounds, flightOf, powerSounds, SOUNDS} from "../module/animation/heard.mjs";
import {lookOf} from "../module/animation/looks.mjs";

const pistol = lookOf({name: "Blaster Pistol", group: "Pistols", damageType: "Energy"});
const names = options => attackSounds(options).map(s => s.name);

test("a hit, a miss and a shot stopped by cover can be told apart", () => {
    assert.deepEqual(names({look: pistol, endings: ["hit"]}), ["blaster", "hit"]);
    assert.deepEqual(names({look: pistol, endings: ["miss"]}), ["blaster", "miss"]);
    assert.deepEqual(names({look: pistol, endings: ["covered"]}), ["blaster", "miss"]);
    const stun = lookOf({name: "Blaster Pistol", group: "Pistols", damageType: "Energy (Stun)"});
    assert.deepEqual([names({look: stun, endings: ["hit"]}), names({look: stun, endings: ["miss"]})], [["stun"], ["stun", "miss"]]);
});

test("nothing is heard that the card doesn't tell", () => {
    assert.deepEqual(names({look: pistol, endings: ["shown"]}), ["blaster"]);
    assert.deepEqual(names({look: pistol, endings: []}), []);
    assert.deepEqual(names({look: pistol, sourceVisible: false, endings: ["hit"]}), ["hit"]);
    assert.deepEqual(powerSounds("Force Push", {noticed: false}), []);
});

test("a swing lands with its picture, and a missed one is only a swing", () => {
    const saber = lookOf({name: "Lightsaber", group: "Lightsabers", melee: true});
    const [swing, blow] = attackSounds({look: saber, endings: ["hit"]});
    assert.deepEqual([swing.name, swing.at + 520, blow.name], ["saber", blow.at, "saber-hit"]);
    assert.deepEqual(names({look: saber, endings: ["miss"]}), ["saber"]);
});

test("a grenade goes off when it lands", () => {
    const frag = lookOf({name: "Frag Grenade", group: "Grenades"}), smoke = lookOf({name: "Smoke Grenade", group: "Grenades"});
    assert.deepEqual(attackSounds({look: frag, name: "Frag Grenade", flights: [6]}), [{name: "explosion", at: flightOf(6)}]);
    assert.equal(attackSounds({look: smoke, name: "Smoke Grenade", flights: [6]})[0].name, "gas");
    assert.equal(attackSounds({look: frag, name: "Frag Grenade", sourceVisible: false, flights: [6]})[0].at, 0);
});

test("many targets don't pile up", () => {
    assert.equal(attackSounds({look: pistol, endings: Array(9).fill("hit")}).length, 6);
    assert.equal(attackSounds({look: pistol, spray: true, flights: [4], endings: ["hit", "hit"]}).length, 5);
});

test("powers by name, and otherwise by their side", () => {
    assert.equal(powerSounds("Force Lightning")[0].name, "lightning");
    assert.equal(powerSounds("Force Thrust")[0].name, "push");
    assert.equal(powerSounds("Vital Transfer")[0].name, "calm");
    assert.equal(powerSounds("Something New", {dark: true})[0].name, "dark");
    assert.deepEqual(powerSounds("Force Lightning", {works: false}), []);
});

test("every sound that is named has a file, and the other way round", () => {
    const files = fs.readdirSync(new URL("../sound/", import.meta.url)).map(f => f.replace(".ogg", "")).sort();
    assert.deepEqual(files, [...SOUNDS].sort());
    const source = ["heard", "looks"].map(f => fs.readFileSync(new URL(`../module/animation/${f}.mjs`, import.meta.url), "utf8")).join("\n");
    const used = [...source.matchAll(/(?:sound|struck): "([^"]+)"/g)].map(m => m[1]);
    assert.ok(used.length > 20 && used.every(name => SOUNDS.includes(name)), used.join());
});
