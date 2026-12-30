import test from "node:test";
import {expect} from "chai";
import {secondWind} from "../module/roll/second-wind.mjs";

const base = {names: [], health: 20, max: 60, con: 14, level: 5, usedThisFight: false, unconscious: false};
const wind = (o = {}) => secondWind({...base, ...o});

test("a second wind heals a quarter of the maximum or the Constitution score", () => {
    expect(wind().heal).to.equal(15);
    expect(wind({max: 40}).heal).to.equal(14);
    expect(wind({max: 43, con: 0}).heal).to.equal(10);
});

test("feats and species add to it", () => {
    expect(wind({names: ["Hardy"]}).heal).to.equal(25);
    expect(wind({names: ["Sturdy"]}).heal).to.equal(22);
    expect(wind({names: ["Resurgent Vitality"]}).heal).to.equal(19);
    expect(wind({names: ["Resurgent Vitality"], con: 8}).heal).to.equal(17);
    expect(wind({names: ["Recovering Surge", "Tested in Battle"]}).steps).to.equal(3);
    expect(wind({names: ["Resurgence"]}).notes).to.eql(["Also use Resurgence"]);
});

test("when the rules do not allow it", () => {
    expect(wind({health: 30}).reasons).to.eql([]);
    expect(wind({health: 31}).reasons).to.eql(["is above half hit points"]);
    expect(wind({health: 31, names: ["Vitality Surge"]}).reasons).to.eql([]);
    expect(wind({usedThisFight: true}).reasons).to.have.length(1);
    expect(wind({usedThisFight: true, names: ["Unstoppable Combatant"]}).reasons).to.eql([]);
    expect(wind({unconscious: true}).reasons).to.eql(["is unconscious"]);
    expect(wind({unconscious: true, names: ["Inborn Resilience"]})).to.include({steps: 3});
});
