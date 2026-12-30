import test from "node:test";
import {expect} from "chai";
import {featOptions, resolveOptions} from "../module/roll/feat-options.mjs";

const ALL = ["Power Attack", "Rapid Shot", "Rapid Strike", "Mighty Swing", "Deadeye"];
const base = {feats: ALL, bab: 4, str: 14, dex: 14, melee: false, ranged: false, vehicleWeapon: false, light: false,
    twoHanded: false, proficient: true, area: false, die: 8, shots: Infinity, powerAttack: 0};
const melee = {...base, melee: true}, ranged = {...base, ranged: true};
const ids = a => featOptions(a).map(o => o.id);

test("only the feats that fit the weapon are offered, and only to characters who have them", () => {
    expect(ids(melee)).to.eql(["powerAttack", "rapidStrike", "mightySwing"]);
    expect(ids(ranged)).to.eql(["rapidShot", "deadeye"]);
    expect(ids({...melee, feats: ["Improved Rapid Strike", "Dodge"]})).to.eql([]);
});

test("Power Attack goes up to the base attack bonus and counts double in two hands", () => {
    const one = featOptions(melee), two = featOptions({...melee, twoHanded: true});
    expect(one[0].choices.length).to.equal(4);
    expect(resolveOptions(one, {powerAttack: 3})).to.eql({attack: [{label: "Power Attack", value: "-3"}],
        damage: [{label: "Power Attack", value: "+3", notVehicles: true}], shots: 1});
    expect(resolveOptions(two, {powerAttack: 3}).damage[0].value).to.equal("+6");
    expect(resolveOptions(one, {powerAttack: 9}).attack[0].value).to.equal("-4");
    const grip = featOptions({...melee, canGrip: true});
    expect(resolveOptions(grip, {powerAttack: 3}).damage[0].value).to.equal("+3");
    expect(resolveOptions(grip, {powerAttack: 3, twoHands: true}).damage[0].value).to.equal("+6");
    expect(resolveOptions(one, {powerAttack: 3, twoHands: true}).damage[0].value).to.equal("+3");
    expect(ids({...melee, bab: 0})).to.not.include("powerAttack");
    expect(featOptions({...melee, powerAttack: 9})[0].value).to.equal(4);
});

test("Rapid Shot and Rapid Strike cost 5 without the ability score", () => {
    const penalty = (a, id) => featOptions(a).find(o => o.id === id).attack;
    expect(penalty(ranged, "rapidShot")).to.equal(-2);
    expect(penalty({...ranged, str: 12}, "rapidShot")).to.equal(-5);
    expect(penalty({...ranged, str: 12, vehicleWeapon: true}, "rapidShot")).to.equal(-2);
    expect(penalty(melee, "rapidStrike")).to.equal(-2);
    expect(penalty({...melee, dex: 12}, "rapidStrike")).to.equal(-5);
    expect(penalty({...melee, dex: 12, light: true}, "rapidStrike")).to.equal(-2);
});

test("an extra die is one weapon die, never two, and Rapid Shot takes two shots", () => {
    const both = resolveOptions(featOptions(ranged), {rapidShot: true, deadeye: true});
    expect(both.damage).to.eql([{label: "Rapid Shot", value: "+1d8", notVehicles: false}]);
    expect(both.shots).to.equal(2);
    expect(resolveOptions(featOptions(ranged), {deadeye: true})).to.deep.include({attack: [], shots: 1});
});

test("no extra die without proficiency, enough shots, a single target or a die to add", () => {
    expect(ids({...ranged, proficient: false})).to.eql(["deadeye"]);
    expect(ids({...ranged, shots: 1})).to.eql(["deadeye"]);
    expect(ids({...ranged, area: true})).to.eql([]);
    expect(ids({...melee, die: 0})).to.eql(["powerAttack"]);
});
