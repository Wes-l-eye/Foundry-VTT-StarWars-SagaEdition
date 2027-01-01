import test from 'node:test';
import assert from 'node:assert/strict';
import {hasKnightsArmorMastery, maximumDexterity} from '../module/actor/armor-talents.mjs';

const armor = (maximumDexterityBonus, proficient = true) => ({maximumDexterityBonus, _parentIsProficientWithArmor: () => proficient});
const actor = (...talents) => ({items: talents.map(name => ({type: "talent", name}))});
const MASTERY = "Armor Mastery (Armor Specialist Talent Tree)";

test('the tightest armor limits Dexterity, a gauntlet without a maximum does not', () => {
    assert.equal(maximumDexterity(actor(), []), 1000);
    assert.equal(maximumDexterity(actor(), [armor(undefined)]), 1000);
    assert.equal(maximumDexterity(actor(), [armor(undefined), armor(3)]), 3);
    assert.equal(maximumDexterity(actor(), [armor(0), armor(3)]), 0);
});

test('Armor Mastery raises the maximum by 1 for the proficient', () => {
    assert.equal(maximumDexterity(actor(MASTERY), [armor(2)]), 3);
    assert.equal(maximumDexterity(actor(MASTERY), [armor(2, false)]), 2);
    assert.equal(maximumDexterity(actor(MASTERY), []), 1000);
});

test("the two talents called Armor Mastery are told apart", () => {
    assert.equal(hasKnightsArmorMastery(actor(MASTERY)), false);
    assert.equal(hasKnightsArmorMastery(actor("Armor Mastery (Knight's Armor Talent Tree)")), true);
});
