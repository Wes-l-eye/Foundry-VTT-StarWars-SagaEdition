import {test} from "node:test";
import assert from "node:assert/strict";
import {rerollsFor, skillName} from "../module/ability-use/reroll-rules.mjs";

const item = (name, type = "talent", more = {}) => ({id: name, name, type, ...more});
const check = (skill, more = {}) => ({skill, isSkill: true, power: null, failed: null, natural: 9, ...more});
const attack = (more = {}) => ({skill: null, weapon: {name: "blaster pistol"}, failed: null, natural: 9, ...more});
const keeps = (items, roll) => rerollsFor(items, roll).map(o => `${o.name}: ${o.keep}`);

test("the names of skills as the sheet and vehicles show them", () => {
    assert.equal(skillName("K. (life Sciences)"), "knowledge (life sciences)");
    assert.equal(skillName("Knowledge (Tactics) (Commander)"), "knowledge (tactics)");
    assert.equal(skillName("Pilot (Copilot)"), "pilot");
    assert.equal(skillName("Pilot"), "pilot");
});

test("only for the skill it is about, and only for who has it", () => {
    assert.deepEqual(keeps([item("Improved Stealth")], check("stealth")), ["Improved Stealth: new"]);
    assert.deepEqual(keeps([item("Improved Stealth")], check("perception")), []);
    assert.deepEqual(keeps([item("Improved Stealth")], attack()), []);
    assert.deepEqual(keeps([], check("stealth")), []);
    assert.deepEqual(keeps([item("Deductive Reasoning", "trait")], check("knowledge (tactics)")), ["Deductive Reasoning: new"]);
});

test("names with where they are from in brackets", () => {
    assert.equal(keeps([item("Notorious (Infamy Talent Tree)")], check("persuasion")).length, 1);
    assert.equal(keeps([item("Heightened Awareness (Near-Human)", "trait")], check("perception")).length, 1);
    assert.equal(keeps([item("Blend In (Master of Intrigue Talent Tree)"), item("Deceptive", "trait")], check("stealth")).length, 0);
    assert.equal(keeps([item("Recall")], check("knowledge (tactics)", {trained: true})).length, 0, "the talent Recall is something else");
    assert.equal(keeps([item("Recall", "feat")], check("knowledge (tactics)", {trained: true})).length, 1);
});

test("feats that always keep the better result", () => {
    assert.deepEqual(keeps([item("Heightened Awareness", "trait"), item("Hunter\u2019s Instincts", "feat")], check("perception")), ["Heightened Awareness: better"]);
    assert.deepEqual(keeps([item("Tinkerer", "trait"), item("Savant", "talent", {choices: ["Mechanics"]})], check("mechanics")), ["Tinkerer: better"]);
    assert.deepEqual(keeps([item("Tinkerer", "trait"), item("Savant", "talent", {choices: ["Perception"]})], check("mechanics")), ["Tinkerer: new"]);
});

test("a reroll of one skill used for another", () => {
    const [offer] = rerollsFor([item("Acute Senses"), item("Force Perception")], check("use the force"));
    assert.equal(offer.through, "Force Perception");
    assert.deepEqual(keeps([item("Force Perception")], check("use the force")), []);
    assert.deepEqual(keeps([item("Knack"), item("Force Perception")], check("use the force")), ["Knack: better"]);
});

test("any skill, with exceptions", () => {
    const drive = item("Competitive Drive");
    assert.equal(keeps([drive], check("persuasion", {ability: "cha"})).length, 1);
    assert.equal(keeps([drive], check("use the force", {ability: "cha"})).length, 0);
    assert.equal(keeps([drive], check("stealth", {ability: "dex"})).length, 0);
    assert.equal(keeps([item("Knack")], {...check("strength"), isSkill: false}).length, 0);
    assert.equal(keeps([item("Strength Surge (Near-Human)", "trait")], {...check("strength"), isSkill: false}).length, 1);
    assert.deepEqual(keeps([item("Heuristic Mastery")], check("pilot", {trained: true})), ["Heuristic Mastery: better"]);
    assert.deepEqual(keeps([item("Heuristic Mastery")], check("pilot", {trained: false})), ["Heuristic Mastery: new", "Heuristic Mastery: better"]);
});

test("Force powers by descriptor and by name", () => {
    const power = (name, ...tags) => check("use the force", {power: {name, tags, fear: false}});
    assert.equal(keeps([item("Dark Side Adept")], power("force lightning", "dark side")).length, 1);
    assert.equal(keeps([item("Dark Side Adept")], power("surge")).length, 0);
    assert.equal(keeps([item("Dark Side Adept")], check("use the force")).length, 0);
    assert.equal(keeps([item("Kinetic Might")], power("force slam")).length, 1);
    assert.equal(keeps([item("Keen Force Sense", "trait")], power("surge")).length, 0);
    assert.equal(keeps([item("Soresu")], check("use the force", {defending: true})).length, 1);
    assert.equal(keeps([item("Soresu")], check("use the force")).length, 0);
});

test("only after a failure, when that is known", () => {
    const gambit = item("Desperate Gambit", "feat");
    assert.equal(keeps([gambit], attack({failed: true})).length, 1);
    assert.equal(keeps([gambit], attack({failed: null})).length, 1);
    assert.equal(keeps([gambit], attack({failed: false})).length, 0);
    assert.equal(keeps([item("Determination", "trait")], check("climb", {natural: 1})).length, 1);
    assert.equal(keeps([item("Determination", "trait")], check("climb", {natural: 2})).length, 0);
});

test("attacks by weapon, once each", () => {
    assert.equal(keeps([item("Gunnery Specialist", "feat")], attack()).length, 0);
    assert.equal(keeps([item("Gunnery Specialist", "feat")], attack({weapon: {name: "laser cannon", vehicle: true}})).length, 1);
    assert.equal(keeps([item("Concealed Weapon Expert")], attack({weapon: {name: "hold-out blaster pistol"}})).length, 1);
    assert.equal(keeps([item("Lucky Shot")], attack({used: ["Lucky Shot"]})).length, 0);
    assert.equal(keeps([item("Instinctive Attack", "feat")], attack()).length, 0);
    assert.equal(keeps([item("Instinctive Attack", "feat")], attack({forcePoint: true})).length, 1);
    assert.equal(keeps([item("Juyo")], attack()).length, 0);
    assert.equal(keeps([item("Juyo", "talent", {active: true})], attack()).length, 1);
});
