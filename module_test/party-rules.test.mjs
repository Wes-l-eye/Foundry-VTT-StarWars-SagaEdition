import {describe, it} from "node:test";
import {expect} from "chai";
import {isSameItem, placesAround, restFor, skillTable, splitCredits} from "../module/party/party-rules.mjs";

describe("splitting credits", () => {
    it("keeps what can't be shared", () => expect(splitCredits(1003, 4)).to.deep.equal({each: 250, rest: 3}));
    it("gives nothing when there is too little or nobody", () => {
        expect(splitCredits(3, 4)).to.deep.equal({each: 0, rest: 3});
        expect(splitCredits(100, 0)).to.deep.equal({each: 0, rest: 100});
    });
});

describe("the skill table", () => {
    const table = skillTable([
        {id: "a", skills: [{label: "Stealth", value: 5, trained: true}, {label: "Pilot", value: -1}]},
        {id: "b", skills: [{label: "Stealth", value: 5}, {label: "Pilot", value: 2}, {label: "Knowledge (Tactics)", value: 3}]}
    ]);
    it("sorts the skills", () => expect(table.map(r => r.key)).to.deep.equal(["knowledge (tactics)", "pilot", "stealth"]));
    it("marks the best, also when it is shared", () => {
        expect(table[1].cells.map(c => c.best)).to.deep.equal([false, true]);
        expect(table[2].cells.map(c => c.best)).to.deep.equal([true, true]);
    });
    it("leaves a gap for a skill somebody doesn't have", () => expect(table[0].cells[0]).to.deep.equal({id: "a", none: true}));
    it("compares nobody in a party of one", () =>
        expect(skillTable([{id: "a", skills: [{label: "Pilot", value: 3}]}])[0].cells[0].best).to.equal(false));
});

describe("eight hours of rest", () => {
    const hurt = {health: 10, max: 40, level: 6, steps: 2};
    it("heals the character level and the condition", () => expect(restFor(hurt)).to.deep.equal({rests: true, heal: 6, steps: 2}));
    it("never heals past full", () => expect(restFor({...hurt, health: 38}).heal).to.equal(2));
    it("does not heal droids, who do recover", () => expect(restFor({...hurt, droid: true})).to.deep.equal({rests: true, heal: 0, steps: 2}));
    it("does nothing for a persistent condition", () => expect(restFor({...hurt, persistent: true})).to.deep.equal({rests: true, heal: 0, steps: 0}));
    it("heals everything with the house rule", () => {
        expect(restFor(hurt, true).heal).to.equal(30);
        expect(restFor({...hurt, droid: true}, true).heal).to.equal(30);
    });
    it("does not wake the dead", () => expect(restFor({...hurt, dead: true}, true).rests).to.equal(false));
});

describe("places around the party", () => {
    const near = ([x, y]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [x + a, y + b]);
    const keyOf = p => p.join();
    it("starts with its own place and goes outwards", () => {
        const found = placesAround({start: [0, 0], count: 5, neighbours: near, keyOf, isFree: () => true});
        expect(found[0]).to.deep.equal([0, 0]);
        expect(found.slice(1).every(([x, y]) => Math.abs(x) + Math.abs(y) === 1)).to.equal(true);
    });
    it("walks past somebody but not through a wall", () => {
        const found = placesAround({start: [0, 0], count: 3, keyOf, isFree: ([x]) => x !== 1,
            neighbours: p => near(p).filter(([x, y]) => y === 0 && x >= 0 && x <= 2)});
        expect(found).to.deep.equal([[0, 0], [2, 0]]);
    });
});

describe("piles of the same item", () => {
    const pack = {type: "equipment", name: "Medpac", img: "a.webp", system: {quantity: 2, equipped: "equipped", cost: 1, b: {c: 1, d: 2}}, effects: []};
    it("ignores the number, the order of fields and whether it is worn", () =>
        expect(isSameItem(pack, {...pack, _id: "x", system: {b: {d: 2, c: 1}, cost: 1, quantity: 9}})).to.equal(true));
    it("keeps different things apart", () => expect(isSameItem(pack, {...pack, system: {...pack.system, cost: 2}})).to.equal(false));
});
