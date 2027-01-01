import {describe, it} from "node:test";
import {expect} from "chai";
import {areaHit, cloudOf, concealment, hasOwnAir, isHiddenBy} from "../module/area/area-rules.mjs";
import {boostOf} from "../module/ability-use/boosts.mjs";

const corners = (x, y) => [{x: x + 10, y: y + 10}, {x: x + 90, y: y + 10}, {x: x + 10, y: y + 90}, {x: x + 90, y: y + 90}];
const cloud = (x, y, radius) => point => Math.hypot(point.x - x, point.y - y) <= radius;

describe("lasting areas", () => {
    it("knows which grenades leave a cloud, also when launched", () => {
        expect(cloudOf("Smoke Grenade").rounds).to.equal(10);
        expect(cloudOf("Grenade Launcher (Gas Grenade)").ending).to.equal("nextTurnEnd");
        expect(cloudOf("Frag Grenade")).to.equal(null);
    });
    it("conceals whoever is inside, behind, or shot at from inside", () => {
        const smoke = cloud(600, 50, 200);
        expect(isHiddenBy(corners(0, 0), corners(550, 0), smoke)).to.equal(true);
        expect(isHiddenBy(corners(0, 0), corners(1200, 0), smoke)).to.equal(true);
        expect(isHiddenBy(corners(550, 0), corners(1200, 0), smoke)).to.equal(true);
        expect(isHiddenBy(corners(0, 0), corners(200, 0), smoke)).to.equal(false);
        expect(isHiddenBy(corners(0, 900), corners(1200, 900), smoke)).to.equal(false);
    });
    it("lets the attacker pick the corner with a clear line", () => {
        const wall = ({y}) => y > 80;
        expect(isHiddenBy(corners(0, 0), [{x: 500, y: 10}, {x: 500, y: 60}], wall)).to.equal(false);
    });
    it("conceals an adjacent target in melee only when all of it is inside", () => {
        const edge = ({x}) => x > 150;
        expect(isHiddenBy(corners(0, 0), corners(100, 0), edge, {adjacentMelee: true})).to.equal(false);
        expect(isHiddenBy(corners(0, 0), corners(200, 0), edge, {adjacentMelee: true})).to.equal(true);
    });
    it("takes 2 or 5 off the attack", () => {
        expect(concealment(0).bonus).to.equal(0);
        expect(concealment(1).bonus).to.equal(-2);
        expect(concealment(2).bonus).to.equal(-5);
        expect(concealment(1, {always: true}).bonus).to.equal(-5);
        expect(concealment(1, {ignores: 1})).to.include({bonus: 0, note: "Concealment ignored"});
        expect(concealment(2, {ignores: 1}).bonus).to.equal(-5);
    });
    it("knows who brings their own air", () => {
        expect(hasOwnAir([{name: "Breath Mask"}])).to.equal(true);
        expect(hasOwnAir([{name: "Clone Armor", text: "<p>providing protection from <i>atmospheric</i> conditions and vacuums</p>"}])).to.equal(true);
        expect(hasOwnAir([{name: "Blast Vest", text: "Protects against shrapnel."}])).to.equal(false);
    });
    it("hits, half hits or always hits", () => {
        expect(areaHit({attack: 4, miss: "half"}, 15, 15)).to.deep.equal({hit: true, share: 1});
        expect(areaHit({attack: 4, miss: "half"}, 14, 15)).to.deep.equal({hit: false, share: 0.5});
        expect(areaHit({attack: 4, miss: ""}, 14, 15).share).to.equal(0);
        expect(areaHit({attack: null}).share).to.equal(1);
    });
    it("reads a Force power's area from its result", () => {
        const storm = boostOf({type: "forcePower", name: "Force Storm"}, {text: "covers a 4x4 square area. deals 2d6 points of Acid damage", spent: true}).area;
        expect(storm.squares).to.equal(4);
        expect(storm.does.damage).to.equal("4d6");
        const hatred = boostOf({type: "forcePower", name: "Hatred"}, {text: "takes 3d6 points of Force damage"});
        expect(hatred.area.does.damage).to.equal("3d6");
        expect(hatred.ending).to.equal("nextTurnEnd");
    });
});
