console.log("Starting actor tests ")

import test from 'node:test';
import {expect} from 'chai';
import SWSEActor from '../module/actor/actor.mjs';

test('SWSEActor instantiation', () => {
    const actor = new SWSEActor({
        name: "Test Character",
        system: {
            abilities: {
                str: { value: 10 },
                dex: { value: 12 },
                con: { value: 14 },
                int: { value: 8 },
                wis: { value: 13 },
                cha: { value: 15 }
            }
        }
    });
    expect(actor.name).to.equal("Test Character");
    expect(actor.system.abilities.str.value).to.equal(10);
});

test('SWSEActor levelSummary and firstAid', async () => {
    const actor = new SWSEActor({
        name: "Test Character",
        system: {}
    });
    actor.itemTypes.class = [{
        levelsTaken: [1, 2, 3],
        id: "class-id",
        name: "Jedi",
        canRerollHealth: () => false,
        classLevelHealth: () => 10
    }];
    
    expect(actor.levelSummary).to.equal(3);
    expect(actor.firstAid.perDay).to.equal(1);
});

test('SWSEActor forcePoints calculation at higher level', async () => {
    const actor = new SWSEActor({
        name: "Test Character",
        system: {
            forcePoints: 5
        }
    });
    // Level 15
    actor.itemTypes.class = [{
        levelsTaken: Array.from({length: 15}, (_, i) => i + 1),
        id: "class-id",
        name: "Jedi",
        canRerollHealth: () => false,
        classLevelHealth: () => 10
    }];
    
    const fp = actor.forcePoints;
    expect(fp.quantity).to.equal(5);
    expect(fp.roll).to.equal("3d6kh"); // Level 15 -> 3d6
});

test('the heaviest worn armor counts, whatever the order', () => {
    const heaviest = (...types) => Object.getOwnPropertyDescriptor(SWSEActor.prototype, "heaviestArmorType").get
        .call({equipped: [{type: "weapon", armorType: "Heavy"}, ...types.map(armorType => ({type: "armor", armorType}))]});
    expect(heaviest()).to.equal("");
    expect(heaviest("Light")).to.equal("Light");
    expect(heaviest("Medium")).to.equal("Medium");
    expect(heaviest("Medium", "Light")).to.equal("Medium");
    expect(heaviest("Heavy", "Medium")).to.equal("Heavy");
    expect(heaviest("Light", "Medium", "Heavy")).to.equal("Heavy");
    expect(heaviest("NA")).to.equal("");
});

test('armor and a heavy load slow only once between them', () => {
    global.game = {...global.game, settings: {get: () => true}};
    const speed = (value, armorType, carriedWeight = 0, type = "Walking") => {
        const actor = Object.create(SWSEActor.prototype, {
            carriedWeight: {value: carriedWeight}, heavyLoad: {value: 50}, strainCapacity: {value: 100}, maximumCapacity: {value: 200}
        });
        return actor.applyWeightSpeedPenalty(actor.applyArmorSpeedPenalty({type, value}, armorType), armorType).value;
    };
    expect(speed(6, "Medium")).to.equal(4);
    expect(speed(6, "", 60)).to.equal(4);
    expect(speed(6, "Light", 60)).to.equal(4);
    expect(speed(6, "Medium", 60)).to.equal(4);
    expect(speed(6, "Heavy", 60)).to.equal(4);
    expect(speed(6, "Heavy", 60, "Fly Speed")).to.equal(0);
    expect(speed(6, "Heavy", 120)).to.equal(1);
});

test('a load counts from the limits in the rules', () => {
    let on = true;
    global.game = {...global.game, settings: {get: () => on}};
    const actor = (carried, str = 10, size = 1) => Object.create(SWSEActor.prototype, {
        carriedWeight: {value: carried},
        weight: {value: {heavyLoad: str * str / 4 * size, strainCapacity: str * str / 2 * size, maximumCapacity: str * str * size}}
    });
    const state = a => [a.hasHeavyLoad, a.isStrained, a.isOverloaded];
    expect(state(actor(24.9))).to.deep.equal([false, false, false]);
    expect(state(actor(25))).to.deep.equal([true, false, false]);
    expect(state(actor(50))).to.deep.equal([true, false, false]);
    expect(state(actor(50.1))).to.deep.equal([true, true, false]);
    expect(state(actor(100))).to.deep.equal([true, true, false]);
    expect(state(actor(100.1))).to.deep.equal([true, true, true]);
    expect(state(actor(0, 0))).to.deep.equal([false, false, false]);
    const speed = (carried, type = "Walking", value = 6) => actor(carried).applyWeightSpeedPenalty({type, value}).value;
    expect([speed(10), speed(30), speed(60), speed(101)]).to.deep.equal([6, 4, 1, 0]);
    expect(speed(60, "Fly Speed")).to.equal(0);
    expect(speed(60, "Stationary", 0)).to.equal(0);
    on = false;
    expect(state(actor(500))).to.deep.equal([false, false, false]);
    expect(speed(500)).to.equal(6);
});

test('Juggernaut and Gossam Commando Training keep armor from lowering speed', () => {
    const slowing = (heaviestArmorType, name, proficient = true) => {
        const actor = Object.create(SWSEActor.prototype, {
            heaviestArmorType: {value: heaviestArmorType},
            equipped: {value: [{type: "armor", _parentIsProficientWithArmor: () => proficient}, {type: "weapon"}]},
            items: {value: name ? [{type: name === "Juggernaut" ? "talent" : "feat", name}] : []}
        });
        return actor.slowingArmorType;
    };
    expect(slowing("Medium")).to.equal("Medium");
    expect(slowing("Medium", "Juggernaut")).to.equal("");
    expect(slowing("Heavy", "Juggernaut")).to.equal("");
    expect(slowing("Heavy", "Juggernaut", false)).to.equal("Heavy");
    expect(slowing("Heavy", "Gossam Commando Training")).to.equal("");
    expect(slowing("Medium", "Gossam Commando Training")).to.equal("Medium");
});

test('Mobile Armor only helps in medium and heavy armor, and only on the ground', () => {
    const mobile = (armorType, name = "Mobile Armor") => Object.create(SWSEActor.prototype, {equipped: {value: [{type: "weapon"}, {type: "armor", armorType, effects: [{name}]}]}});
    expect(mobile("Medium").wearsMobileArmor).to.equal(true);
    expect(mobile("Heavy").wearsMobileArmor).to.equal(true);
    expect(mobile("Light").wearsMobileArmor).to.equal(false);
    expect(mobile("Heavy", "Agile Armor").wearsMobileArmor).to.equal(false);
    const speed = (type, value) => mobile("Heavy").applySpeedBonus({type, value}, 1).value;
    expect([speed("Base Speed", 4), speed("Fly Speed", 4), speed("Stationary", 0)]).to.deep.equal([5, 4, 0]);
});
