import test from "node:test";
import assert from "node:assert/strict";
import {boostOptions, changesByName} from "../module/ability-use/boosts.mjs";
import {commandCover, extraReduction, nearbyAttack, nearbySkill, zealous} from "../module/ability-use/nearby-rules.mjs";

const who = (feats = [], more = {}) => ({name: "Somebody", squares: 1, sight: true, level: 5, heroic: 5, dark: 0, feats, specialties: [], ...more});
const attack = facts => boostOptions(nearbyAttack({self: who(), ...facts}), {kind: "attack", melee: true})
    .map(o => [o.label, o.attack[0]?.value, o.damage[0]?.value, o.checked]);
const skill = (name, facts) => boostOptions(nearbySkill(name, {self: who(), ...facts}), {kind: "skill"}).map(o => [o.label, o.attack[0].value]);

test("Comrades in Arms counts up to 3 squares away", () => {
    const self = who(["Comrades in Arms"]);
    assert.deepEqual(attack({self, allies: [who([], {squares: 3})]}), [["Comrades in Arms", "+1", undefined, true]]);
    assert.deepEqual(attack({self, allies: [who([], {squares: 4})]}), []);
    assert.deepEqual(attack({self}), []);
});

test("two circumstance bonuses don't add up", () => {
    const self = who(["Comrades in Arms", "Separatist Military Training"]);
    assert.deepEqual(attack({self, allies: [who()]}).map(o => o[0]), ["Comrades in Arms"]);
});

test("Separatist Military Training is for one attack on your own turn", () => {
    const self = who(["Separatist Military Training"]);
    const allies = [who()];
    assert.equal(attack({self, allies, turn: true}).length, 1);
    assert.equal(attack({self, allies, turn: null}).length, 1);
    assert.equal(attack({self, allies, turn: false}).length, 0);
    assert.equal(attack({self, allies, turn: true, first: false}).length, 0);
    assert.equal(attack({self, allies: [who([], {squares: 2})], turn: true}).length, 0);
});

test("Sith Reverence wants an ally in sight who is at least as dark", () => {
    const self = who(["Sith Reverence"], {dark: 4});
    assert.equal(attack({self, allies: [who([], {squares: 20, dark: 4})]}).length, 1);
    assert.equal(attack({self, allies: [who([], {squares: 20, dark: 3})]}).length, 0);
    assert.equal(attack({self, allies: [who([], {squares: 20, dark: 9, sight: false})]}).length, 0);
    assert.equal(attack({self, allies: [who([], {squares: 21, dark: 9})]}).length, 0);
});

test("Forewarn Allies only outside your own turn, and not for whoever has it", () => {
    const allies = [who(["Forewarn Allies"], {name: "Rae", squares: 12})];
    assert.deepEqual(attack({allies, turn: false}), [["Forewarn Allies (Rae)", "+2", "+2", true]]);
    assert.equal(attack({allies, turn: true}).length, 0);
    assert.equal(attack({allies, turn: null}).length, 0);
    assert.equal(attack({self: who(["Forewarn Allies"]), turn: false}).length, 0);
});

test("fear of those near", () => {
    const savage = who(["Savage Reputation"], {squares: 6});
    assert.deepEqual(attack({enemies: [savage, savage]}), [["Savage Reputation", "-1", undefined, true]]);
    assert.equal(attack({enemies: [{...savage, squares: 7}]}).length, 0);
    assert.equal(attack({enemies: [savage], self: who([], {fearless: true})}).length, 0);
    const target = who(["Fearsome"], {heroic: 5});
    assert.deepEqual(attack({target}), [["Fearsome", "-1", undefined, true]]);
    assert.equal(attack({target, self: who([], {level: 6})}).length, 0);
    assert.equal(attack({enemies: [target]}).length, 0);
});

test("a team feat is +3 on the sheet and the rest in the roll, up to +7", () => {
    const self = who(["Medical Team"]), trained = true;
    const friends = n => Array.from({length: n}, () => who(["Medical Team"], {squares: 12}));
    assert.deepEqual(skill("treat injury", {self, trained}), []);
    assert.deepEqual(skill("treat injury", {self, trained, allies: [...friends(2), who(), who(["Medical Team"], {squares: 13})]}), [["Medical Team", "+2"]]);
    assert.deepEqual(skill("treat injury", {self, trained, allies: friends(9)}), [["Medical Team", "+4"]]);
    assert.deepEqual(skill("stealth", {self, trained, allies: friends(2)}), []);
    assert.deepEqual(skill("treat injury", {self, allies: friends(2)}), []);
    assert.deepEqual(changesByName({type: "feat", name: "Medical Team"}).map(c => [c.key, c.value]), [["skillBonus", "treat injury:3"]]);
});

test("another competence bonus doesn't add up with a team feat", () => {
    const team = nearbySkill("stealth", {self: who(["Covert Operatives"]), trained: true});
    const option = give => boostOptions([...team, {id: "x", name: "Other", give}], {kind: "skill"}).map(o => o.attack[0].value);
    assert.deepEqual(option({skill: 5, type: "competence"}), ["+2"]);
    assert.deepEqual(option({skill: 2, type: "competence"}), []);
    assert.deepEqual(option({skill: 2, type: "morale"}), ["+2"]);
});

test("Mission Specialist helps allies who aren't trained", () => {
    const allies = [who(["Mission Specialist"], {name: "Nala", squares: 12, specialties: ["treat injury", "use the force"]})];
    assert.deepEqual(skill("treat injury", {allies}), [["Mission Specialist (Nala)", "+2"]]);
    assert.deepEqual(skill("treat injury", {allies, trained: true}), []);
    assert.deepEqual(skill("stealth", {allies}), []);
    assert.deepEqual(skill("use the force", {allies}), []);
    assert.equal(skill("use the force", {allies, self: who(["Force Sensitivity"])}).length, 1);
});

test("Darkness Dweller makes sneaking harder, once", () => {
    const enemies = [who(["Darkness Dweller"], {squares: 10}), who(["Darkness Dweller"])];
    assert.deepEqual(skill("stealth", {enemies}), [["Darkness Dweller", "-2"]]);
    assert.deepEqual(skill("perception", {enemies}), []);
});

test("Command Cover", () => {
    const allies = [who(), who(), who(), who([], {squares: 2})];
    assert.equal(commandCover({allies, levels: 1}), 0);
    assert.equal(commandCover({allies, levels: 4}), 2);
    assert.equal(commandCover({allies, levels: 10}), 3);
    assert.equal(commandCover({allies: Array(8).fill(who()), levels: 12}), 5);
    assert.equal(commandCover({levels: 10}), 0);
});

test("Strength in Numbers and Inspire Zeal", () => {
    const self = who(["Strength in Numbers"]);
    assert.equal(extraReduction({self, allies: [who([], {squares: 10})]}), 2);
    assert.equal(extraReduction({self, allies: [who([], {squares: 11})]}), 0);
    assert.equal(extraReduction({}), 0);
    assert.equal(zealous({allies: [who(["Inspire Zeal"], {name: "M", squares: 30})]}), "M");
    assert.equal(zealous({allies: [who(["Inspire Zeal"], {sight: false})]}), "");
    assert.equal(zealous({}), "");
});
