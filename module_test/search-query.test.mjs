import {test} from "node:test";
import assert from "node:assert/strict";
import {prerequisiteQuery, splitSearch} from "../module/compendium/search-query.mjs";

test("a bonus is found with or without its plus, as a whole number", () => {
    const finds = (typed, text) => prerequisiteQuery(typed).test(text);
    assert.ok(finds("Base Attack Bonus +5", "Dodge and Base Attack Bonus 5"));
    assert.ok(finds("base attack bonus +5", "Base Attack Bonus +5"));
    assert.ok(finds("+5", "Base Attack Bonus 5"));
    assert.ok(finds("Base Attack Bonus 5", "Base Attack Bonus 5"));
    assert.ok(!finds("Base Attack Bonus +1", "Base Attack Bonus 10"));
    assert.ok(!finds("+5", "Dexterity 15"));
});

test("other punctuation is only text", () => {
    assert.ok(prerequisiteQuery("Focus (Acro").test("Skill Focus (Acrobatics)"));
    assert.ok(!prerequisiteQuery("a.c").test("abc"));
    assert.ok(prerequisiteQuery("").test("anything"));
});

test("filters are split off, and negative numbers are text", () => {
    assert.deepEqual(splitSearch("weapon -type:feat focus"), {filters: ["-type:feat"], text: "weapon focus"});
    assert.deepEqual(splitSearch("-5"), {filters: [], text: "-5"});
});
