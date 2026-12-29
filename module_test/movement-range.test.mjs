import {test} from "node:test";
import assert from "node:assert/strict";
import {movementBudget, movementTier} from "../module/token/movement-range.mjs";

const walker = [{type: "Base Speed", value: 6}];

test("one move, two moves, and a run of four times speed", () => {
    const budget = movementBudget("walk", walker);
    assert.deepEqual(budget, {move: 6, double: 12, run: 24});
    assert.deepEqual([6, 7, 12, 13, 24, 25].map(cost => movementTier(cost, budget)),
        ["move", "double", "double", "run", "run", "over"]);
});

test("heavy armor or a heavy load runs at three times speed", () => {
    assert.equal(movementBudget("walk", [{type: "Base Speed", value: 4}], {slowRun: true}).run, 12);
});

test("half speed rounds down, but never to nothing", () => {
    assert.equal(movementBudget("walk", [{type: "Base Speed", value: 4.5}]).move, 4);
    assert.equal(movementBudget("walk", [{type: "Base Speed", value: 0.5}]).move, 1);
    assert.equal(movementBudget("walk", [{type: "Base Speed", value: 0}]).run, 0);
});

test("climbing and swimming without a speed for it are slow, and flying is not possible", () => {
    assert.deepEqual(movementBudget("climb", walker), {move: 1, double: 3, run: 3});
    assert.equal(movementBudget("fly", walker), null);
    const flyer = [...walker, {type: "Fly Speed", value: 9}, {type: "Swim Speed", value: 4}];
    assert.equal(movementBudget("fly", flyer).move, 9);
    assert.equal(movementBudget("swim", flyer).move, 4);
    assert.equal(movementBudget("walk", flyer.reverse()).move, 6);
});

test("nothing is claimed about a creature without a recorded speed", () => {
    for (const action of ["walk", "climb", "fly"]) assert.equal(movementBudget(action, [{type: "Stationary", value: 0}]), null);
});

test("a strained character has one square", () => {
    assert.deepEqual(movementBudget("walk", walker, {strained: true}), {move: 1, double: 1, run: 1});
});
