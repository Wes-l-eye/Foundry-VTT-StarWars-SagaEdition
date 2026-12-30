import test from "node:test";
import {expect} from "chai";
import {damageEffect, specialKind} from "../module/roll/special-damage.mjs";

const hit = o => {
    const {damage, reached, steps} = damageEffect({health: 40, threshold: 20, ...o});
    return [damage, reached, steps];
};

test("weapons name stun and ion damage in different ways", () => {
    expect(["Stun", "Energy (Stun)", "Energy (Sonic, Stun)", "Energy, Stun"].map(specialKind)).to.eql(Array(4).fill("stun"));
    expect(["Ion", "Energy (Ion)"].map(specialKind)).to.eql(["ion", "ion"]);
    expect(["Energy", "Explosion", "Slashing", "", undefined].map(specialKind)).to.eql(["", "", "", "", ""]);
});

test("ordinary damage counts in full, and one step for reaching the threshold", () => {
    expect(hit({damage: 19})).to.eql([19, false, 0]);
    expect(hit({damage: 20})).to.eql([20, true, 1]);
});

test("stun damage: half against hit points, all of it against the threshold", () => {
    expect(hit({damage: 19, kind: "stun"})).to.eql([9, false, 0]);
    expect(hit({damage: 20, kind: "stun"})).to.eql([10, true, 2]);
    expect(hit({damage: 21, kind: "stun", health: 10})).to.eql([10, true, 5]);
    expect(hit({damage: 19, kind: "stun", health: 10})).to.eql([9, false, 0]);
    expect(hit({damage: 50, kind: "stun", affected: false})).to.eql([0, false, 0]);
});

test("ion damage disables droids and vehicles and only singes others", () => {
    expect(hit({damage: 25, kind: "ion"})).to.eql([12, true, 2]);
    expect(hit({damage: 80, kind: "ion"})).to.eql([40, true, 5]);
    expect(hit({damage: 78, kind: "ion", affected: false})).to.eql([39, false, 0]);
    expect(hit({damage: 80, kind: "ion", affected: false})).to.eql([40, false, 5]);
    expect(hit({damage: 0, kind: "ion", health: 0})).to.eql([0, false, 0]);
});

test("reaching 0 hit points brings somebody down, and kills when the threshold is reached too", () => {
    const fate = o => { const r = damageEffect({health: 10, threshold: 20, ...o}); return [r.fate, r.steps, !!r.spared]; };
    expect(fate({damage: 9})).to.eql(["", 0, false]);
    expect(fate({damage: 10})).to.eql(["unconscious", 5, false]);
    expect(fate({damage: 20})).to.eql(["dead", 5, true]);
    expect(fate({damage: 20, health: 21})).to.eql(["", 1, false]);
    expect(fate({damage: 19, health: 0, down: true})).to.eql(["", 0, false]);
    expect(fate({damage: 20, health: 0, down: true})).to.eql(["dead", 1, false]);
    expect(fate({damage: 0, health: 0})).to.eql(["", 0, false]);
    expect(fate({damage: 60, kind: "stun"})).to.eql(["unconscious", 5, false]);
    expect(fate({damage: 60, kind: "ion", affected: false})).to.eql(["unconscious", 5, false]);
    expect(fate({damage: 60, kind: "stun", affected: false})).to.eql(["", 0, false]);
});
