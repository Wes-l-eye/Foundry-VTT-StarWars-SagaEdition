import {test} from "node:test";
import assert from "node:assert/strict";
import {splitPercentages} from "../module/common/percentages.mjs";

const total = (base, values) => {
    const {flat, applyPercentages} = splitPercentages(values);
    return applyPercentages(flat.reduce((sum, value) => sum + Number(value), base));
};

test("a percentage takes a share of the total, rounded down, and never that many points", () => {
    assert.equal(total(46, ["-25%"]), 34);
    assert.equal(total(46, ["-50%"]), 23);
});

test("other values are added first, and nothing changes without values", () => {
    assert.equal(total(40, ["6", "-25%", -2]), 33);
    assert.equal(total(46, []), 46);
    assert.equal(total(46, ["-5"]), 41);
});

test("an Advanced Vehicle's hit points round up", () => {
    assert.equal(splitPercentages(["90", "+25%"], Math.ceil).applyPercentages(90), 113);
});

test("a factor with decimals is a percentage too, and a whole one is left to the caller", () => {
    assert.equal(total(46, ["*0.75"]), 34);
    assert.deepEqual(splitPercentages(["*2"]).flat, ["*2"]);
});
