import {test} from "node:test";
import assert from "node:assert/strict";
import {isPartOf, MERGED_SKILLS, mergedSkillsFor, nameInUse, partName, settleSkills} from "../module/common/merged-skills.mjs";
import {rerollsFor, skillName} from "../module/ability-use/reroll-rules.mjs";

const using = (...settings) => mergedSkillsFor(setting => settings.includes(setting));
const skill = (trained, manualBonus = 0) => ({trained, manualBonus});
const STORED = {
    Climb: skill(false), Jump: skill(true, 2), Swim: skill(false), Acrobatics: skill(false), Persuasion: skill(false), "Gather Information": skill(false),
    Stealth: skill(true), Athletics: skill(null), Agility: skill(null), Diplomacy: skill(null), "Knowledge (Force)": skill(null)
};

test("without house rules nothing changes, and the merged skills stay out of sight", () => {
    assert.equal(using(), undefined);
    assert.deepEqual(Object.keys(settleSkills(STORED, undefined)), Object.keys(STORED).filter(name => !MERGED_SKILLS[name]));
    assert.equal(nameInUse("Climb", undefined), "Climb");
});

test("each house rule works by itself", () => {
    const athletics = using("mergeAthletics");
    assert.deepEqual([...athletics.keys()], ["Athletics"]);
    assert.equal(nameInUse("climb", athletics), "Athletics");
    assert.equal(nameInUse("Persuasion", athletics), "Persuasion");
    assert.equal(nameInUse("Persuasion", using("mergeDiplomacy")), "Diplomacy");
    const settled = settleSkills(STORED, athletics);
    assert.ok(settled.Athletics && settled.Persuasion && settled.Stealth);
    for (const name of ["Climb", "Jump", "Swim", "Agility", "Diplomacy", "Knowledge (Force)"]) assert.equal(settled[name], undefined, name);
});

test("Jump belongs to one merged skill only", () => {
    const both = using("mergeAthletics", "mergeAgility");
    assert.deepEqual(both.get("Athletics").grouped, ["Climb", "Swim"]);
    assert.equal(nameInUse("Jump", both), "Agility");
    assert.deepEqual(using("mergeAthletics").get("Athletics").grouped, ["Climb", "Jump", "Swim"]);
});

test("training in a part counts until somebody decides otherwise", () => {
    const merged = using("mergeAthletics");
    assert.equal(settleSkills(STORED, merged).Athletics.trained, true);
    assert.equal(settleSkills({...STORED, Athletics: skill(false)}, merged).Athletics.trained, false);
    assert.equal(settleSkills({...STORED, Jump: skill(false), Athletics: skill(true)}, merged).Athletics.trained, true);
    assert.equal(settleSkills(STORED, merged).Athletics.parts.Jump.manualBonus, 2);
    assert.equal(STORED.Jump.trained, true);
});

test("settling twice gives the same", () => {
    const merged = using("mergeAthletics", "mergeDiplomacy");
    const once = settleSkills(STORED, merged);
    assert.deepEqual(settleSkills(once, merged), once);
});

test("a part of a merged skill goes by its own name", () => {
    assert.equal(partName("athletics (climb)"), "climb");
    assert.equal(partName("diplomacy (intimidate)"), "diplomacy (intimidate)");
    assert.equal(skillName("Diplomacy (Gather Information)"), "gather information");
    assert.equal(skillName("K. (Force)"), "knowledge (force)");
    assert.ok(isPartOf("swim", "athletics") && !isPartOf("swim", "agility"));
});

test("rerolls for a part are offered on that part, and on the whole skill with what they are for", () => {
    const gungan = [{id: "a", name: "Expert Swimmer", type: "trait"}];
    const roll = name => ({skill: skillName(name), isSkill: true, used: []});
    assert.equal(rerollsFor(gungan, roll("Swim")).length, 1);
    assert.equal(rerollsFor(gungan, roll("Swim"))[0].when, undefined);
    assert.equal(rerollsFor(gungan, roll("Athletics (Swim)"))[0].when, undefined);
    assert.equal(rerollsFor(gungan, roll("Athletics"))[0].when, "for Swim");
    assert.equal(rerollsFor(gungan, roll("Athletics (Climb)")).length, 0);
});
