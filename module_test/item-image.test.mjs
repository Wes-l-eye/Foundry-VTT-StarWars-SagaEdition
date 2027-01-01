import {test} from "node:test";
import assert from "node:assert/strict";
import {existsSync, readdirSync, readFileSync} from "node:fs";
import {defaultItemImage, fromOldPack, itemImage} from "../module/item/item-image.mjs";
import {allRuleIcons} from "../module/item/icon-rules.mjs";
import {ATTACK_OPTION_ICONS, paintStatusEffects, STATUS_ICONS} from "../module/common/painted-icons.mjs";
import {pictureVehicle} from "../module/actor/data/vehicle-picture.mjs";

const ART = "systems/sagaedition/icon/art";
const BAG = "icons/svg/item-bag.svg";

test("every listed picture exists, and every picture is listed", () => {
    const listed = [...readFileSync("module/item/item-image.mjs", "utf8").matchAll(/^ {4}"(.+\.webp)",?\r?$/gm)].map(m => m[1]);
    const files = readdirSync("icon/art", {recursive: true}).map(f => f.replaceAll("\\", "/")).filter(f => f.endsWith(".webp"));
    assert.deepEqual(listed.sort(), files.sort());
    for (const file of listed) assert.ok(existsSync(`icon/art/${file}`), file);
});

const icon = name => `systems/sagaedition/icon/painted/${name}.webp`;

test("every painted icon that is named exists, and every one that exists is used", () => {
    const named = new Set([...allRuleIcons(), ...Object.values(STATUS_ICONS), ...Object.values(ATTACK_OPTION_ICONS), "second-wind"]);
    const files = readdirSync("icon/painted").map(f => f.replace(".webp", ""));
    assert.deepEqual([...named].sort(), files.sort());
});

test("an item without a picture gets its own, or one that fits its name or kind", () => {
    const image = (type, name, system = {}) => itemImage({type, name, system, img: BAG});
    assert.equal(image("class", "Jedi Knight"), `${ART}/class/jedi-knight.webp`);
    assert.equal(image("species", "Human"), `${ART}/species/human.webp`);
    assert.equal(image("weapon", "Blaster", {subtype: "Pistols"}), icon("blaster-pistol"));
    assert.equal(image("weapon", "E-Web Repeating Blaster", {subtype: "Heavy Weapons"}), icon("repeater"));
    assert.equal(image("equipment", "Medpac", {subtype: "Medical Gear"}), icon("medpac"));
    assert.equal(image("equipment", "Shield Generator (SR 10)"), icon("shield-generator"));
    assert.equal(image("background", "Exiled", {subtype: "event"}), icon("exile"));
    assert.equal(image("talent", "Block", {talentTree: "Lightsaber Combat Talent Tree"}), icon("block"));
    assert.equal(image("talent", "Oafish", {talentTree: "Outsider Talent Tree"}), icon("exile"));
    assert.equal(image("talent", "Notorious (Infamy Talent Tree)", {talentTree: "Infamy Talent Tree"}), image("talent", "Notorious", {talentTree: "Infamy Talent Tree"}));
    assert.equal(image("feat", "Toughness"), icon("tough"));
    assert.equal(image("language", "Basic"), icon("language"));
});

test("starship maneuvers do not get a Force power's picture", () => {
    const power = (name, value) => itemImage({type: "forcePower", name, img: BAG, system: {changes: [{key: "rollType", value}]}});
    assert.equal(power("Force Lightning", "Use the Force"), icon("lightning"));
    assert.equal(power("Target Lock", "Pilot"), icon("target-lock"));
});

test("a picture somebody chose is kept", () => {
    for (const img of ["worlds/mine/blaster.webp", "icons/weapons/guns/gun-pistol.webp", "systems/sagaedition/icon/feat/Dodge.png", "modules/other/a.webp", `${ART}/class/jedi.webp`, icon("holocron")]) {
        assert.equal(itemImage({type: "weapon", name: "Blaster", system: {subtype: "Pistols"}, img}), img);
    }
});

test("the pictures of the older versions are replaced", () => {
    for (const img of [`${ART}/weapon/categories/pistol.webp`, "modules/swse-icon-pack/art/weapon/categories/pistol.webp", "systems/sagaedition/icon/item/default.png"]) {
        assert.equal(itemImage({type: "weapon", name: "Blaster", system: {subtype: "Pistols"}, img}), icon("blaster-pistol"));
    }
    assert.equal(itemImage({type: "feat", name: "Dodge", img: `${ART}/Feats.webp`}), icon("dodge"));
    assert.equal(itemImage({type: "feat", name: "K'tara Training", img: "systems/sagaedition/icon/feat/K_tara%20Training.png"}), icon("martial-arts"));
});

test("items of an unknown kind keep the plain icon", () => {
    assert.equal(itemImage({type: "something", name: "X", img: BAG}), BAG);
    assert.equal(itemImage({img: BAG}), BAG); // an update that only sends the picture
    assert.equal(defaultItemImage(undefined), null);
});

test("vehicles without a picture get one for their kind, also on their tokens", () => {
    const nobody = "icons/svg/mystery-man.svg";
    const ship = {type: "vehicle", name: "TIE Bomber", img: nobody, prototypeToken: {texture: {src: "mine.webp"}}};
    pictureVehicle(ship);
    assert.equal(ship.img, icon("bomber"));
    assert.equal(ship.prototypeToken.texture.src, "mine.webp");
    const person = {type: "character", name: "TIE Pilot", img: nobody};
    pictureVehicle(person);
    assert.equal(person.img, nobody);
});

test("conditions are painted, except the skull that covers a whole token", () => {
    const list = [{id: "prone", img: "a.svg"}, {id: "dead", img: "icons/svg/skull.svg"}];
    paintStatusEffects(list);
    assert.deepEqual(list.map(e => e.img), [icon("prone"), "icons/svg/skull.svg"]);
});

test("pictures from the old module point at the system's copy", () => {
    assert.equal(fromOldPack("modules/swse-icon-pack/art/class/jedi.webp"), `${ART}/class/jedi.webp`);
    assert.equal(fromOldPack("modules/swse-icon-pack/art/unknown.webp"), "modules/swse-icon-pack/art/unknown.webp");
    assert.equal(fromOldPack(undefined), undefined);
});
