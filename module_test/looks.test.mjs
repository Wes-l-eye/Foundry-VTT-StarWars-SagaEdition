import test from "node:test";
import assert from "node:assert/strict";
import {bladeTint, endingOf, lookOf, pastTarget, powerLook, powerWorks} from "../module/animation/looks.mjs";

test("the weapon decides the look", () => {
    const file = options => lookOf(options).file;
    assert.match(file({name: "Blaster Pistol", group: "Pistols", damageType: "Energy"}), /lasershot\.red/);
    assert.ok(lookOf({name: "Blaster Pistol", group: "Pistols", damageType: "Energy (Stun)"}).rings);
    assert.match(file({name: "Ion Rifle", group: "Rifles", damageType: "Energy (Ion)"}), /bullet\.03/);
    assert.match(file({name: "Slugthrower Pistol", group: "Pistols", damageType: "Piercing"}), /bullet\.01/);
    assert.match(file({name: "Vibroblade", group: "Advanced Melee Weapons", damageType: "Slashing", melee: true}), /sword\.melee/);
    assert.equal(lookOf({name: "Frag Grenade", group: "Grenades", damageType: "Slashing"}).kind, "blast");
    assert.equal(lookOf({name: "Flame Rifle", group: "Rifles", damageType: "Fire"}).kind, "cone");
});

test("names that could be taken for something else", () => {
    const shot = (name, damageType = "Energy") => lookOf({name, group: "Rifles", damageType});
    assert.match(shot("Ascension Gun").file, /lasershot\.red/);
    assert.match(shot("DEMP 2", "").file, /bullet\.03/);
    assert.ok(shot("Sonic Rifle", "Energy (Sonic)").rings);
    assert.match(shot("Bowcaster").file, /lasershot\.green/);
    assert.ok(shot("Bowcaster", "Stun").rings);
    assert.match(shot("Energy Bow").file, /arrow/);
    assert.match(shot("Grenade Launcher").throws, /launch/);
    assert.equal(lookOf({name: "Land Mine", group: "Mines", damageType: "Energy"}).throws, undefined);
});

test("melee weapons can be thrown", () => {
    assert.match(lookOf({name: "Throwing Knife", group: "Simple Melee Weapons"}).file, /dagger\.throw/);
    const saber = lookOf({name: "Lightsaber", group: "Lightsabers", damageType: "Energy", color: "#00ff00"});
    assert.match(saber.file, /lasersword\.throw/);
    assert.equal(saber.hue, -108);
});

test("every Force power looks like something", () => {
    assert.match(powerLook("Force Lightning").stream, /chain_lightning/);
    assert.ok(powerLook("Farseeing").self);
    assert.ok(powerLook("Ichor Creation", {dark: true}).hue);
    assert.equal(powerWorks([{dc: 15, reached: false}]), false);
    assert.equal(powerWorks([]), true);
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
