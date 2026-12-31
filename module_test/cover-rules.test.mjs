import test from "node:test";
import assert from "node:assert/strict";
import {cornersOf, findCover, nearestSquare} from "../module/roll/cover-rules.mjs";
import {attackOutcome} from "../module/roll/roll-parts.mjs";

const G = 100;
const box = (x, y, size = 1, more = {}) => ({x: x * G, y: y * G, width: size * G, height: size * G, ...more});
const person = (x, y, more) => box(x, y, 1, {bonus: 5, bottom: 0, top: 1.5, ...more});

/** A wall is [x1, y1, x2, y2, "high"|"low"] in squares. */
const walls = (...list) => (a, b) => {
    const side = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    const hits = list.filter(([x1, y1, x2, y2]) => {
        const c = {x: x1 * G, y: y1 * G}, d = {x: x2 * G, y: y2 * G};
        return side(a, b, c) * side(a, b, d) <= 0 && side(c, d, a) * side(c, d, b) <= 0;
    }).map(w => w[4] ?? "high");
    return hits.includes("high") ? "high" : (hits[0] ?? "");
};
const find = (from, to, {creatures = [], barrier = walls(), ...more} = {}) =>
    findCover({from: cornersOf(from, G), attacker: from, target: to, creatures, grid: G, barrier, heights: {from: .75, to: .75}, ...more});
const bonus = (...args) => find(...args).bonus;

test("nothing in the way is no cover", () => {
    assert.deepEqual(find(box(0, 0), box(5, 3)), {bonus: 0, total: false, by: ""});
});

test("somebody in a straight line gives cover, somebody whose square is only touched doesn't", () => {
    assert.deepEqual(find(box(0, 0), box(4, 0), {creatures: [person(2, 0)]}), {bonus: 5, total: false, by: "creature"});
    assert.equal(bonus(box(0, 0), box(4, 0), {creatures: [person(2, 1)]}), 0);
    assert.equal(bonus(box(0, 0), box(3, 3), {creatures: [person(2, 1)]}), 0);
});

test("more people in the way don't give more, a better shield does", () => {
    assert.equal(bonus(box(0, 0), box(5, 0), {creatures: [person(2, 0), person(3, 0)]}), 5);
    assert.equal(bonus(box(0, 0), box(5, 0), {creatures: [person(2, 0), person(3, 0, {bonus: 10})]}), 10);
});

test("the attacker picks the best corner", () => {
    // A wall that starts low enough can be shot past from the upper corners.
    assert.equal(bonus(box(0, 0), box(4, 0), {barrier: walls([2, 0.2, 2, 3])}), 5);
    assert.equal(bonus(box(0, 0), box(4, 0), {barrier: walls([2, 1, 2, 3])}), 0);
    assert.equal(bonus(box(0, 0), box(4, 2), {barrier: walls([1, 1, 1, 3])}), 0);
});

test("a wall along the line gives nothing", () => {
    assert.equal(bonus(box(0, 0), box(5, 0), {barrier: walls([0, 1, 6, 1])}), 0);
});

test("completely behind a high wall is total cover, behind a low one it isn't", () => {
    assert.equal(find(box(0, 0), box(4, 0), {barrier: walls([2, -9, 2, 9])}).total, true);
    assert.deepEqual(find(box(0, 0), box(4, 0), {barrier: walls([2, -9, 2, 9, "low"])}), {bonus: 5, total: false, by: "barrier"});
});

test("an adjacent enemy never has cover, but nobody attacks through a wall", () => {
    const adjacent = true;
    assert.equal(bonus(box(0, 0), box(1, 0), {adjacent, barrier: walls([1, 0.5, 1, 3])}), 0);
    assert.equal(find(box(0, 0), box(1, 0), {adjacent, barrier: walls([1, -3, 1, 3])}).total, true);
});

test("whoever shares a space, or flies above the line, is not in the way", () => {
    assert.equal(bonus(box(0, 0), box(4, 0, 2), {creatures: [person(4, 1), person(0, 0)]}), 0);
    assert.equal(bonus(box(0, 0), box(4, 0), {creatures: [person(2, 0, {bottom: 6, top: 7.5})]}), 0);
    // Shooting up at somebody ten squares high passes over the head of a person halfway.
    assert.equal(bonus(box(0, 0), box(4, 0), {creatures: [person(2, 0)], heights: {from: .75, to: 15}}), 0);
});

test("in melee a big creature uses its nearest square", () => {
    assert.deepEqual(nearestSquare(box(0, 0, 3), box(5, 1), G), box(2, 1));
    assert.deepEqual(nearestSquare(box(0, 0), box(5, 1), G), box(0, 0));
});

test("total cover can't be hit, and Advantageous Cover stops every area attack", () => {
    assert.equal(attackOutcome({total: 40, defense: 10, autoHit: true, outOfReach: true}), "miss");
    assert.equal(attackOutcome({total: 40, defense: 10, area: true, cover: true, safeInCover: true}), "miss");
    assert.equal(attackOutcome({total: 40, defense: 10, area: true, safeInCover: true}), "hit");
    assert.equal(attackOutcome({total: 40, defense: 10, cover: true, safeInCover: true}), "hit");
});
