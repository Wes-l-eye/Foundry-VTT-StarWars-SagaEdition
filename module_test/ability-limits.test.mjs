import test from "node:test";
import assert from "node:assert/strict";
import {lastingOf, limitOf, optionsOf} from "../module/ability-use/limits.mjs";

test("a plain limit", () => {
    assert.deepEqual(limitOf("<p>Once per encounter, you can reroll.</p>"), {per: "encounter", max: 1, formula: null});
    assert.equal(limitOf("You can use this Talent once per day.").per, "day");
    assert.equal(limitOf("You can use your claw twice per encounter.").max, 2);
});

test("a limit split by a link is still found", () => {
    assert.equal(limitOf('As a <a href="x">Reaction</a> once&nbsp;per <a href="y">encounter</a>, you can').per, "encounter");
});

test("limits that are about something else", () => {
    assert.equal(limitOf("This affects any given target only once per encounter."), null);
    assert.equal(limitOf("You can catch your Second Wind a total of three times per day."), null);
    assert.equal(limitOf("can make a check once per day to remove the effect"), null);
    assert.equal(limitOf("only once per day per Droid"), null);
    assert.equal(limitOf("Once per turn, you can move."), null);
});

test("uses that depend on an ability", () => {
    assert.deepEqual(limitOf("a number of times per encounter equal to your Dexterity modifier (minimum 1)"),
        {per: "encounter", max: null, formula: {ability: "dex"}});
    assert.equal(limitOf("a number of times per encounter equal to one-half their Class Level").formula, null);
});

test("actions that each have their own use", () => {
    const named = "You can use each of the following Actions once per encounter:<ul><li><strong>Escape:</strong> Move.</li><li><b>Luck:</b> Reroll.</li></ul>";
    assert.deepEqual(optionsOf(named).map(o => o.name), ["Escape", "Luck"]);
    assert.equal(optionsOf(named)[0].text, "Move.");
    const plain = optionsOf("each of the following actions once per encounter:<ul><li>Your mount can attack as a swift action instead of a standard action.</li></ul>");
    assert.equal(plain[0].name, "Your mount can attack as a swift action instead…");
    assert.deepEqual(optionsOf("<ul><li>Something else</li></ul>"), []);
});

test("how long something lasts, and for whom", () => {
    assert.deepEqual(lastingOf("You gain +5 to Will Defense until the end of the encounter."), {ending: "encounter", self: true});
    assert.deepEqual(lastingOf("The target takes -2 until the end of your next turn."), {ending: "nextTurnEnd", self: false});
    assert.deepEqual(lastingOf("You gain +2 until the start of your next turn."), {ending: "nextTurnStart", self: true});
    assert.deepEqual(lastingOf("A fit of Rage lasts for a number of rounds equal to 5 + the being's Constitution modifier."), {rounds: 5, ability: "con", self: true});
    assert.equal(lastingOf("Reroll the check."), null);
});
