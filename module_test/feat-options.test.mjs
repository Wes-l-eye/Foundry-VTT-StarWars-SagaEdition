import test from "node:test";
import {expect} from "chai";
import {amountLabel, defaultChoices, featOptions, hitEffects, resolveOptions, settleChoices, stepsTaken} from "../module/roll/feat-options.mjs";

const ALL = ["Power Attack", "Rapid Shot", "Rapid Strike", "Mighty Swing", "Deadeye"];
const base = {feats: ALL, bab: 4, str: 14, dex: 14, level: 7, melee: false, ranged: false, vehicleWeapon: false, light: false,
    twoHanded: false, proficient: true, area: false, die: 8, shots: Infinity};
const melee = {...base, melee: true}, ranged = {...base, ranged: true};
const ids = a => featOptions(a).map(o => o.id);
const get = (a, id) => featOptions(a).find(o => o.id === id);
const penalty = (a, id) => get(a, id).attack.reduce((sum, part) => sum + Number(part.value), 0);
const pick = (a, chosen) => resolveOptions(featOptions(a), chosen);

test("only the feats that fit the weapon are offered, and only to characters who have them", () => {
    expect(ids(melee)).to.eql(["charge", "rapidStrike", "mightySwing", "powerAttack"]);
    expect(ids(ranged)).to.eql(["aim", "intoMelee", "rapidShot", "deadeye"]);
    expect(ids({...melee, feats: ["Improved Rapid Strike", "Dodge"]})).to.eql(["charge"]);
});

test("Power Attack goes up to the base attack bonus and counts double in two hands", () => {
    const two = {...melee, twoHanded: true}, grip = {...melee, canGrip: true};
    expect(get(melee, "powerAttack").choices.length).to.equal(4);
    const three = pick(melee, {powerAttack: 3});
    expect(three.attack).to.eql([{label: "Power Attack", value: "-3"}]);
    expect(three.damage).to.eql([{label: "Power Attack", value: "+3", notVehicles: true}]);
    expect(pick(two, {powerAttack: 3}).damage[0].value).to.equal("+6");
    expect(pick(melee, {powerAttack: 9}).attack[0].value).to.equal("-4");
    expect(pick(grip, {powerAttack: 3}).damage[0].value).to.equal("+3");
    expect(pick(grip, {powerAttack: 3, twoHands: true}).damage[0].value).to.equal("+6");
    expect(pick(melee, {powerAttack: 3, twoHands: true}).damage[0].value).to.equal("+3");
    expect(ids({...melee, bab: 0})).to.not.include("powerAttack");
    expect(get({...melee, remembered: {powerAttack: 9}}, "powerAttack").value).to.equal(4);
    expect(amountLabel(get(grip, "powerAttack"), 2, {twoHands: true})).to.equal("-2 attack, +4 damage");
});

test("Rapid Shot and Rapid Strike cost 5 without the ability score", () => {
    expect(penalty(ranged, "rapidShot")).to.equal(-2);
    expect(penalty({...ranged, str: 12}, "rapidShot")).to.equal(-5);
    expect(penalty({...ranged, str: 12, vehicleWeapon: true}, "rapidShot")).to.equal(-2);
    expect(penalty(melee, "rapidStrike")).to.equal(-2);
    expect(penalty({...melee, dex: 12}, "rapidStrike")).to.equal(-5);
    expect(penalty({...melee, dex: 12, light: true}, "rapidStrike")).to.equal(-2);
});

test("an extra die is one weapon die, never two, and Rapid Shot takes two shots", () => {
    const both = pick(ranged, {rapidShot: true, deadeye: true, aim: true});
    expect(both.damage).to.eql([{label: "Rapid Shot", value: "+1d8", notVehicles: false}]);
    expect(both.shots).to.equal(2);
    expect(pick(ranged, {deadeye: true})).to.deep.include({attack: [], shots: 1});
});

test("no extra die without proficiency, enough shots, a single target or a die to add", () => {
    expect(ids({...ranged, proficient: false})).to.not.include("rapidShot");
    expect(ids({...ranged, shots: 1})).to.not.include("rapidShot");
    expect(ids({...ranged, area: true})).to.eql([]);
    expect(ids({...melee, die: 0})).to.eql(["charge", "powerAttack"]);
});

test("Burst Fire costs five shots, and works from the autofire setting on one target", () => {
    const gun = {...ranged, feats: ["Burst Fire"], canAutofire: true};
    expect(penalty(gun, "burstFire")).to.equal(-5);
    expect(penalty({...gun, str: 10}, "burstFire")).to.equal(-10);
    expect(penalty({...gun, str: 10, vehicleWeapon: true}, "burstFire")).to.equal(-5);
    expect(pick(gun, {burstFire: true})).to.deep.include({shots: 5, singleTarget: true, damage: [{label: "Burst Fire", value: "+2d8", notVehicles: false}]});
    expect(ids({...gun, shots: 4})).to.not.include("burstFire");
    expect(ids({...gun, canAutofire: false})).to.not.include("burstFire");
    const auto = {...gun, area: true, autofire: true, oneTarget: true};
    // The setting itself already takes 5 from the attack.
    expect(ids(auto)).to.eql(["burstFire"]);
    expect(penalty(auto, "burstFire")).to.equal(0);
    expect(penalty({...auto, str: 10}, "burstFire")).to.equal(-5);
    expect(ids({...auto, oneTarget: false})).to.eql([]);
});

test("Improved Rapid Strike needs a light weapon or a lightsaber", () => {
    const feats = ["Rapid Strike", "Improved Rapid Strike"];
    expect(ids({...melee, feats})).to.not.include("improvedRapidStrike");
    expect(penalty({...melee, feats, light: true}, "improvedRapidStrike")).to.equal(-5);
    expect(penalty({...melee, feats, lightsaber: true, dex: 12}, "improvedRapidStrike")).to.equal(-10);
    expect(pick({...melee, feats, light: true}, {improvedRapidStrike: true}).damage[0].value).to.equal("+2d8");
});

test("a charge gives +2 and costs 2 Reflex Defense; Powerful Charge adds 2 and half the level", () => {
    expect(pick(melee, {charge: true})).to.deep.include({attack: [{label: "Charge", value: "+2"}], damage: []});
    expect(pick(melee, {charge: true}).lasting[0]).to.include({id: "charge", reflex: -2});
    const powerful = pick({...melee, feats: ["Powerful Charge"]}, {charge: true});
    expect(powerful.attack.map(p => p.value)).to.eql(["+2", "+2"]);
    expect(powerful.damage[0].value).to.equal("+3");
    expect(ids({...melee, fullAttack: true})).to.not.include("charge");
    const fire = pick({...ranged, feats: ["Charging Fire", "Dodge"]}, {charge: true});
    expect(fire.attack).to.eql([]);
    expect(fire.lasting[0].reflex).to.equal(-1);
});

test("Careful Shot, Deadeye and charging depend on aiming", () => {
    expect(pick({...ranged, feats: ["Careful Shot"]}, {aim: true})).to.deep.include({attack: [{label: "Careful Shot", value: "+1"}], ignoresCover: true});
    const options = featOptions({...ranged, feats: ["Deadeye", "Charging Fire", "Rapid Shot"]});
    expect(settleChoices(options, {deadeye: true, charge: true, rapidShot: true}, "deadeye"))
        .to.eql({deadeye: true, aim: true, charge: false, rapidShot: false});
    expect(settleChoices(options, {deadeye: true, aim: false}, "aim").deadeye).to.equal(false);
    expect(settleChoices(options, {deadeye: true, aim: true, charge: true}, "charge")).to.include({deadeye: false, aim: false, charge: true});
});

test("shooting next to an ally costs 5 unless the shooter has Precise Shot", () => {
    expect(penalty(ranged, "intoMelee")).to.equal(-5);
    expect(get({...ranged, allyAdjacent: true}, "intoMelee").checked).to.equal(true);
    expect(ids({...ranged, feats: ["Precise Shot"]})).to.eql(["aim"]);
});

test("Sneak Attack adds its dice, already chosen against a flat-footed target that is close enough", () => {
    const sneak = {...ranged, feats: [], sneakDice: 3};
    expect(get(sneak, "denied").checked).to.equal(false);
    expect(get({...sneak, denied: true, near: true}, "denied").checked).to.equal(true);
    expect(get({...sneak, denied: true, near: false}, "denied").checked).to.equal(false);
    expect(pick(sneak, {denied: true})).to.deep.include({deniesDexterity: true, damage: [{label: "Sneak Attack", value: "+3d6", notVehicles: false}]});
    expect(ids({...ranged, feats: []})).to.not.include("denied");
});

test("defending lasts, needs a fight, and only one way counts", () => {
    const fight = {...melee, feats: ["Melee Defense"], fighting: true, bab: 7};
    expect(ids({...fight, fighting: false})).to.eql(["charge"]);
    expect(get(fight, "meleeDefense").choices.length).to.equal(5);
    expect(pick(fight, {fightDefensively: true}).lasting[0].reflex).to.equal(2);
    expect(pick({...fight, acrobatics: true}, {fightDefensively: true}).lasting[0].reflex).to.equal(5);
    expect(pick(fight, {meleeDefense: 3}).lasting[0]).to.include({amount: 3, reflex: 3});
    const options = featOptions(fight);
    expect(settleChoices(options, {fightDefensively: true, meleeDefense: 3}, "fightDefensively").meleeDefense).to.equal(0);
    expect(settleChoices(options, {fightDefensively: true, meleeDefense: 3}, "meleeDefense").fightDefensively).to.equal(false);
    expect(ids({...fight, fullAttack: true})).to.eql([]);
    expect(ids({...fight, fullAttack: true, remembered: {meleeDefense: 2}})).to.eql(["meleeDefense"]);
});

test("Power Blast costs 5 more without the Strength, and adds nothing to an area attack", () => {
    const blast = {...ranged, feats: ["Power Blast"]};
    expect(amountLabel(get(blast, "powerBlast"), 2)).to.equal("-2 attack, +2 damage");
    expect(amountLabel(get({...blast, str: 10}, "powerBlast"), 2)).to.equal("-7 attack, +2 damage");
    expect(ids({...blast, area: true})).to.eql([]);
    expect(pick({...blast, area: true, remembered: {powerBlast: 2}}, {powerBlast: 2})).to.deep.include({damage: [], attack: [{label: "Power Blast", value: "-2"}]});
});

test("without the window, what was chosen earlier and what the map shows still count", () => {
    const options = featOptions({...ranged, feats: ["Skirmisher"], allyAdjacent: true, remembered: {skirmisher: true}});
    expect(defaultChoices(options)).to.include({aim: false, intoMelee: true, skirmisher: true, twoHands: false});
});

test("talents move the target down the condition track when their condition is met", () => {
    const feats = ["Dastardly Strike", "Stunning Strike", "Hunter's Mark"];
    expect(hitEffects({feats, melee: true, devastating: 5}).steps.map(s => s.label)).to.eql(["Dastardly Strike", "Stunning Strike"]);
    expect(hitEffects({feats, ranged: true, aimed: true}).steps.map(s => s.label)).to.eql(["Dastardly Strike", "Hunter's Mark"]);
    const {steps} = hitEffects({feats, melee: true, ranged: true, aimed: true});
    expect(stepsTaken(steps, {denied: true, damage: 0})).to.eql(["Dastardly Strike"]);
    expect(stepsTaken(steps, {damage: 4})).to.eql(["Hunter's Mark"]);
    expect(stepsTaken(steps, {damage: 30, beatsThreshold: true})).to.eql(["Stunning Strike", "Hunter's Mark"]);
});

const withFeats = (a, ...feats) => ({...a, feats});

test("Trigger Work and Controlled Burst take their penalties down", () => {
    expect(penalty(withFeats(ranged, "Rapid Shot", "Trigger Work"), "rapidShot")).to.equal(0);
    const burst = {...withFeats(ranged, "Burst Fire", "Controlled Burst"), canAutofire: true};
    expect(penalty(burst, "burstFire")).to.equal(-2);
    expect(get({...burst, autofire: true}, "controlledBurst").attack[0].value).to.equal("+3");
    expect(ids(burst)).to.not.include("controlledBurst");
});

test("Channel Aggression goes by the levels of the Force classes, at most 10, and costs a Force Point", () => {
    const facts = levels => ({classLevel: name => levels[name] ?? 0});
    const a = {...withFeats(melee, "Channel Aggression"), facts: facts({"Force Adept": 4, "Force Disciple": 2, "Sith Lord": 5})};
    expect(get(a, "channelAggression").damage[0].value).to.equal("+6d6");
    expect(pick(a, {channelAggression: true}).force).to.equal(true);
    expect(pick(a, {}).force).to.equal(false);
    expect(ids({...a, facts: facts({"Sith Lord": 5})})).to.not.include("channelAggression");
});

test("talents of the target make it harder to hit", () => {
    const at = (...targetFeats) => ({...ranged, level: 5, facts: {targetFeats, targetLevel: 5}});
    expect(get(at("Inspire Fear I", "Inspire Fear II"), "inspireFear").attack[0].value).to.equal("-2");
    expect(ids({...at("Inspire Fear I"), level: 6})).to.not.include("inspireFear");
    expect(get(at("Elusive Target"), "elusiveTarget").checked).to.equal(false);
    expect(get({...at("Elusive Target"), allyAdjacent: true}, "elusiveTarget").checked).to.equal(true);
    expect(ids({...at("Elusive Target"), area: true})).to.not.include("elusiveTarget");
    expect(ids(at("Mobility"))).to.not.include("mobility");
});

test("System Hit only counts against vehicles, and the other steps only against people", () => {
    const {steps} = hitEffects({...withFeats(ranged, "System Hit", "Debilitating Shot"), aimed: true});
    const hit = {damage: 10, beatsThreshold: true};
    expect(stepsTaken(steps, hit)).to.eql(["Debilitating Shot"]);
    expect(stepsTaken(steps, {...hit, vehicle: true})).to.eql(["System Hit"]);
});
