import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {skillDetails} from "../module/common/constants.mjs";

const source = readFileSync(new URL("../module/actor/data/templates/skills.mjs", import.meta.url), "utf8");

test("every new character's skills go by the ability that the rules name", () => {
    const stored = [...source.matchAll(/#_skillProperties\("(\w+)", "([^"]+)"\)/g)];
    assert.equal(stored.length, 25);
    for (const [, ability, name] of stored) assert.equal(ability, skillDetails[name].ability, name);
});
