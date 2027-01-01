import test from "node:test";
import assert from "node:assert/strict";
import {bladeTint, endingOf, lookOf, pastTarget, powerLook} from "../module/animation/looks.mjs";

test("the weapon decides the look", () => {
    const file = options => lookOf(options).file;
    assert.match(file({name: "Blaster Pistol", group: "Pistols", damageType: "Energy"}), /lasershot\.red/);
    assert.ok(lookOf({name: "Blaster Pistol", group: "Pistols", damageType: "Energy (Stun)"}).rings);
    assert.match(file({name: "Ion Rifle", group: "Rifles", damageType: "Energy (Ion)"}), /bullet\.03/);
    assert.match(file({name: "Slugthrower Pistol", group: "Pistols", damageType: "Piercing"}), /bullet\.01/);
    assert.match(file({name: "Vibroblade", group: "Advanced Melee Weapons", damageType: "Slashing", melee: true}), /sword\.melee/);
    assert.equal(lookOf({name: "Frag Grenade", group: "Grenades", damageType: "Slashing"}).kind, "blast");
    assert.equal(lookOf({name: "Flame Rifle", group: "Rifles", damageType: "Fire"}).kind, "cone");
    assert.equal(powerLook("Force Lightning").kind, "stream");
    assert.equal(powerLook("Farseeing"), null);
});

test("a lightsaber shows the color of its blade", () => {
    assert.deepEqual(bladeTint(""), {});
    assert.deepEqual(bladeTint("#ffffff"), {gray: true});
    assert.equal(bladeTint("#00ff00").hue, -108);
    assert.equal(bladeTint("#ff0000").hue, 132);
});

test("the ending follows the card, and stays secret when results are", () => {
    assert.equal(endingOf({outcome: "critical", margin: 3}), "hit");
    assert.equal(endingOf({outcome: "miss", margin: -3, cover: 5}), "covered");
    assert.equal(endingOf({outcome: "miss", margin: -8, cover: 5}), "miss");
    assert.equal(endingOf({outcome: "fumble", margin: -3, cover: 5}), "miss");
    assert.equal(endingOf({outcome: "hit", margin: 3, known: false}), "shown");
    assert.deepEqual(pastTarget({x: 0, y: 0}, {x: 100, y: 0}, {beyond: 50, aside: 10}), {x: 150, y: 10});
});
