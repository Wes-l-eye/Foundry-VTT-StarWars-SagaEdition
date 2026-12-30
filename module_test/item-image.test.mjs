import {test} from "node:test";
import assert from "node:assert/strict";
import {existsSync, readdirSync, readFileSync} from "node:fs";
import {defaultItemImage, fromOldPack, itemImage} from "../module/item/item-image.mjs";

const ART = "systems/swse/icon/art";
const BAG = "icons/svg/item-bag.svg";

test("every listed picture exists, and every picture is listed", () => {
    const listed = [...readFileSync("module/item/item-image.mjs", "utf8").matchAll(/^ {4}"(.+\.webp)",?\r?$/gm)].map(m => m[1]);
    const files = readdirSync("icon/art", {recursive: true}).map(f => f.replaceAll("\\", "/")).filter(f => f.endsWith(".webp"));
    assert.deepEqual(listed.sort(), files.sort());
    for (const file of listed) assert.ok(existsSync(`icon/art/${file}`), file);
});

test("an item without a picture gets its own, or one for its kind", () => {
    const image = (type, name, system = {}) => itemImage({type, name, system, img: BAG});
    assert.equal(image("class", "Jedi Knight"), `${ART}/class/jedi-knight.webp`);
    assert.equal(image("weapon", "Blaster", {subtype: "Pistols"}), `${ART}/weapon/categories/pistol.webp`);
    assert.equal(image("equipment", "Medpac", {subtype: "Medical Gear"}), `${ART}/equipment/categories/medical.webp`);
    assert.equal(image("background", "Exiled", {subtype: "event"}), `${ART}/background/categories/event.webp`);
    assert.equal(image("talent", "Block", {talentTree: "Lightsaber Combat Talent Tree"}), `${ART}/talent/categories/combat.webp`);
    assert.equal(image("feat", "Toughness"), `${ART}/Feats.webp`);
});

test("starship maneuvers do not get the Force power picture", () => {
    const power = value => ({type: "forcePower", name: "X", img: BAG, system: {changes: [{key: "rollType", value}]}});
    assert.equal(itemImage(power("Use the Force")), `${ART}/force-powers.webp`);
    assert.equal(itemImage(power("Pilot")), BAG);
});

test("a picture somebody chose is kept", () => {
    for (const img of ["worlds/mine/blaster.webp", "icons/weapons/guns/gun-pistol.webp", "systems/swse/icon/feat/Dodge.png", "modules/other/a.webp"]) {
        assert.equal(itemImage({type: "weapon", name: "Blaster", system: {subtype: "Pistols"}, img}), img);
    }
});

test("items without a fitting picture keep the plain icon", () => {
    assert.equal(itemImage({type: "affiliation", name: "X", img: BAG}), BAG);
    assert.equal(itemImage({type: "weapon", name: "X", system: {subtype: ""}, img: BAG}), BAG);
    assert.equal(itemImage({img: BAG}), BAG); // an update that only sends the picture
    assert.equal(defaultItemImage(undefined), null);
});

test("pictures from the old module point at the system's copy", () => {
    assert.equal(fromOldPack("modules/swse-icon-pack/art/class/jedi.webp"), `${ART}/class/jedi.webp`);
    assert.equal(fromOldPack("modules/swse-icon-pack/art/unknown.webp"), "modules/swse-icon-pack/art/unknown.webp");
    assert.equal(fromOldPack(undefined), undefined);
});
