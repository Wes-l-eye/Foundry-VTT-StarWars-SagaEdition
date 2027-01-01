import {painted} from "../common/painted-icons.mjs";
import {iconFor} from "./icon-rules.mjs";

/**
 * Pictures for items that nobody has given one: an item's own (classes, destinies and three species), or the painted
 * icon that fits its name or kind (see icon-rules.mjs).
 */
const ART_BASE = "systems/sagaedition/icon/art";

/** These pictures used to be a separate module, so worlds may still point there. */
const OLD_PACK = /^\/?modules\/swse-icon-pack\/art\//;

/** The plain icons that stand for "no picture chosen", and the ones that stood for a whole kind of item. */
const PLAIN = /^\/?(icons\/svg\/item-bag\.svg|systems\/sagaedition\/icon\/((feat|talent|species|item)\/default\.png|art\/([\w-]+|\w+\/categories\/[\w-]+)\.webp))$/;

/** Feats used to have small pictures of their own, named after them. */
const OLD_FEAT = /^\/?systems\/sagaedition\/icon\/feat\/(.+)\.png$/;

// Every file in icon/art, so nothing is ever pointed at one that isn't there. The ones that stood for a whole kind
// are only kept for old links to them.
const ART_FILES = new Set([
    "Feats.webp",
    "Talents.webp",
    "armor/categories/droid-armor.webp",
    "armor/categories/heavy-armor.webp",
    "armor/categories/light-armor.webp",
    "armor/categories/medium-armor.webp",
    "background/categories/event.webp",
    "background/categories/occupation.webp",
    "background/categories/planet-of-origin.webp",
    "class/ace-pilot.webp",
    "class/aggressive-follower.webp",
    "class/assassin.webp",
    "class/beast.webp",
    "class/bounty-hunter.webp",
    "class/charlatan.webp",
    "class/corporate-agent.webp",
    "class/crime-lord.webp",
    "class/defensive-follower.webp",
    "class/droid-commander.webp",
    "class/elite-trooper.webp",
    "class/enforcer.webp",
    "class/force-adept.webp",
    "class/force-disciple.webp",
    "class/force-prodigy.webp",
    "class/gladiator.webp",
    "class/gunslinger.webp",
    "class/imperial-knight.webp",
    "class/improviser.webp",
    "class/independent-droid.webp",
    "class/infiltrator.webp",
    "class/jedi-knight.webp",
    "class/jedi-master.webp",
    "class/jedi.webp",
    "class/martial-arts-master.webp",
    "class/master-privateer.webp",
    "class/medic.webp",
    "class/melee-duelist.webp",
    "class/military-engineer.webp",
    "class/noble.webp",
    "class/nonheroic.webp",
    "class/officer.webp",
    "class/outlaw.webp",
    "class/pathfinder.webp",
    "class/saboteur.webp",
    "class/scoundrel.webp",
    "class/scout.webp",
    "class/shaper.webp",
    "class/sith-apprentice.webp",
    "class/sith-lord.webp",
    "class/soldier.webp",
    "class/technician.webp",
    "class/utility-follower.webp",
    "class/vanguard.webp",
    "destiny/champion.webp",
    "destiny/corruption.webp",
    "destiny/creation.webp",
    "destiny/destruction.webp",
    "destiny/discovery.webp",
    "destiny/education.webp",
    "destiny/legacy.webp",
    "destiny/liberation.webp",
    "destiny/redemption.webp",
    "destiny/rescue.webp",
    "destiny/starshiplinked.webp",
    "equipment/categories/communications.webp",
    "equipment/categories/computers.webp",
    "equipment/categories/detection.webp",
    "equipment/categories/droid-hardened.webp",
    "equipment/categories/droid-shield.webp",
    "equipment/categories/droid-translator.webp",
    "equipment/categories/general-equipment.webp",
    "equipment/categories/life-support.webp",
    "equipment/categories/medical.webp",
    "equipment/categories/sith-artifact.webp",
    "equipment/categories/survival.webp",
    "equipment/categories/tools.webp",
    "equipment/categories/upgrade-accessory.webp",
    "equipment/categories/weapon-accessory.webp",
    "force-powers.webp",
    "species/bothan.webp",
    "species/human.webp",
    "species/republic-clone.webp",
    "talent/categories/combat.webp",
    "talent/categories/droid.webp",
    "talent/categories/force.webp",
    "talent/categories/general.webp",
    "talent/categories/jedi.webp",
    "talent/categories/military.webp",
    "talent/categories/sith.webp",
    "talent/categories/social.webp",
    "talent/categories/tech.webp",
    "weapon/categories/advanced-melee.webp",
    "weapon/categories/exotic-melee.webp",
    "weapon/categories/exotic-ranged.webp",
    "weapon/categories/explosive.webp",
    "weapon/categories/grenade.webp",
    "weapon/categories/heavy-weapon.webp",
    "weapon/categories/lightsaber.webp",
    "weapon/categories/mine.webp",
    "weapon/categories/pistol.webp",
    "weapon/categories/rifle.webp",
    "weapon/categories/simple-melee.webp",
    "weapon/categories/simple-ranged.webp"
]);

/** The kinds of item with pictures for single entries. */
const OWN_PICTURE = {species: "species", class: "class", destiny: "destiny"};

/** "Jedi Knight" to "jedi-knight". */
function slugify(name) {
    return name.toLowerCase().normalize("NFD").replace(/[^a-z0-9\s]/g, "").trim().replace(/\s+/g, "-");
}

const letters = text => text.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");

/** Whether nobody chose this picture. A feat picture on something with another name was chosen. */
function isPlain(img, name = "") {
    const feat = OLD_FEAT.exec(img ?? "")?.[1];
    return PLAIN.test(img) || (!!feat && letters(decodeURIComponent(feat)) === letters(name));
}

/**
 * The picture for an item without one of its own.
 * @param {{name: string, type: string, system: object}} item
 * @return {string|null} null if none fits
 */
export function defaultItemImage(item) {
    if (!item?.type) return null;
    const file = `${OWN_PICTURE[item.type]}/${slugify(item.name ?? "")}.webp`;
    if (ART_FILES.has(file)) return `${ART_BASE}/${file}`;
    const icon = iconFor(item.type, item.name ?? "", item.system);
    return icon ? painted(icon) : null;
}

/** Point a picture from the old module at the system's copy of it. Anything else is returned as it is. */
export function fromOldPack(img) {
    if (typeof img !== "string" || !OLD_PACK.test(img)) return img;
    const file = img.replace(OLD_PACK, "");
    return ART_FILES.has(file) ? `${ART_BASE}/${file}` : img;
}

/** The picture an item should show: the one somebody chose, or else the one that fits. */
export function itemImage(item) {
    const img = fromOldPack(item.img);
    return isPlain(img, item.name) ? defaultItemImage(item) ?? img : img;
}
