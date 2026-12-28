import test from "node:test";
import {expect} from "chai";
import {attackOutcome, fullAttackModifiers, shareOfDamage, shortFormula, signed, splitTerms} from "../module/roll/roll-parts.mjs";

const n = (number, flavor) => ({number, expression: `${number}`, options: {flavor}});
const d = (number, faces) => ({number, faces, expression: `${number}d${faces}`, options: {}});
const op = operator => ({operator});

test("an attack hits when it equals the defense", () => {
    expect(attackOutcome({total: 15, defense: 15})).to.equal("hit");
    expect(attackOutcome({total: 14, defense: 15})).to.equal("miss");
});

test("a natural 20 hits whatever the defense, and a natural 1 never does", () => {
    expect(attackOutcome({total: 21, defense: 40, autoHit: true, critical: true})).to.equal("critical");
    expect(attackOutcome({total: 30, defense: 10, autoMiss: true})).to.equal("fumble");
});

test("a wider critical range still has to hit", () => {
    expect(attackOutcome({total: 20, defense: 25, critical: true})).to.equal("miss");
    expect(attackOutcome({total: 25, defense: 25, critical: true})).to.equal("critical");
});

test("area attacks: full on a hit, half on a miss of 10 or more, nothing below that, no criticals", () => {
    expect(attackOutcome({total: 18, defense: 15, area: true})).to.equal("hit");
    expect(attackOutcome({total: 12, defense: 15, area: true})).to.equal("half");
    expect(attackOutcome({total: 9, defense: 15, area: true})).to.equal("miss");
    expect(attackOutcome({total: 30, defense: 15, area: true, autoHit: true, critical: true})).to.equal("hit");
});

test("damage buttons round down", () => {
    expect(shareOfDamage(15)).to.equal(15);
    expect(shareOfDamage(15, {type: "half"})).to.equal(7);
    expect(shareOfDamage(15, {type: "double"})).to.equal(30);
    expect(shareOfDamage(15, {outcome: "half"})).to.equal(7);
    expect(shareOfDamage(15, {outcome: "half", type: "half"})).to.equal(3);
    expect(shareOfDamage(15, {outcome: "half", type: "heal"})).to.equal(7);
});

test("full attack penalties add up", () => {
    const sum = list => list.reduce((t, m) => t + m.value, 0);
    const standard = {standardAttack: true}, double = {doubleAttack: true}, triple = {tripleAttack: true};
    expect(sum(fullAttackModifiers([standard]))).to.equal(0);
    expect(sum(fullAttackModifiers([standard, double]))).to.equal(-5);
    expect(sum(fullAttackModifiers([standard, double, triple]))).to.equal(-10);
    expect(sum(fullAttackModifiers([standard, standard]))).to.equal(-10);
    expect(sum(fullAttackModifiers([standard, standard, double], -2))).to.equal(-7);
});

test("a formula adds up its flat bonuses and leaves dice and multipliers alone", () => {
    expect(shortFormula([d(1, 20), op("+"), n(5), op("+"), n(3), op("-"), n(2)])).to.equal("1d20 + 6");
    expect(shortFormula([d(4, 10), op("*"), n(2), op("+"), n(3)])).to.equal("4d10 * 2 + 3");
    expect(shortFormula([d(1, 20), op("-"), n(4)])).to.equal("1d20 - 4");
    expect(splitTerms([d(4, 10), op("*"), n(2), op("+"), n(3)])).to.have.length(2);
    expect(signed(-3)).to.equal("-3");
});
