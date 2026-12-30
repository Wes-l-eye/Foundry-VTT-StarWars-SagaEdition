/**
 * Pictures for items that nobody has given one: an item's own (classes, destinies), or one for its kind.
 * Items with no fitting picture keep the plain icon.
 */
const ART_BASE = "systems/swse/icon/art";

/** These pictures used to be a separate module, so worlds may still point there. */
const OLD_PACK = /^\/?modules\/swse-icon-pack\/art\//;

/** The plain icons that stand for "no picture chosen". */
const PLAIN = /^\/?(icons\/svg\/item-bag\.svg|systems\/swse\/icon\/(feat|talent|species|item)\/default\.png)$/;

// Every picture there is, so nothing is ever pointed at one that isn't there.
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

// Item types with pictures, and their folders.
const FOLDERS = {
    species: "species", weapon: "weapon", armor: "armor", equipment: "equipment",
    class: "class", talent: "talent", background: "background", destiny: "destiny"
};

// Weapons, armor and equipment: subtype to picture.
const SUBTYPE_TO_CATEGORY = {
    // Weapons (12)
    'Lightsabers':                              'lightsaber',
    'Pistols':                                  'pistol',
    'Rifles':                                   'rifle',
    'Heavy Weapons':                            'heavy-weapon',
    'Grenades':                                 'grenade',
    'Mines':                                    'mine',
    'Explosives':                               'explosive',
    'Advanced Melee Weapons':                   'advanced-melee',
    'Simple Melee Weapons':                     'simple-melee',
    'Simple Ranged Weapons':                    'simple-ranged',
    'Exotic Melee Weapons':                     'exotic-melee',
    'Exotic Ranged Weapons':                    'exotic-ranged',
    // Armor (4)
    'Light Armor':                              'light-armor',
    'Medium Armor':                             'medium-armor',
    'Heavy Armor':                              'heavy-armor',
    'Droid Accessories (Droid Armor)':          'droid-armor',
    // Equipment (14)
    'Communications Devices':                   'communications',
    'Computers and Storage Devices':            'computers',
    'Detection and Surveillance Devices':       'detection',
    'Medical Gear':                             'medical',
    'Life Support':                             'life-support',
    'Survival Gear':                            'survival',
    'Tools':                                    'tools',
    'Sith Artifacts':                           'sith-artifact',
    'Weapon and Armor Accessories':             'weapon-accessory',
    'Equipment':                                'general-equipment',
    'Droid Accessories (Hardened Systems)':     'droid-hardened',
    'Droid Accessories (Shield Generator Systems)': 'droid-shield',
    'Droid Accessories (Translator Units)':     'droid-translator',
    'Armor Upgrade, Equipment Upgrade':         'upgrade-accessory',
};

const BACKGROUND_SUBTYPE_TO_CATEGORY = {
    'occupation':       'occupation',
    'event':            'event',
    'planet of origin': 'planet-of-origin',
};

/** One of nine kinds of talent, from the name of its tree. */
function talentTreeToCategory(treeName) {
    if (!treeName) return 'general';
    const t = treeName.toLowerCase();

    if (t.includes('jedi'))                                          return 'jedi';
    if (t.includes('sith') || t.includes('dark side'))              return 'sith';
    if (t.includes('force') || t.includes('light side') ||
          t.includes('alter') || t.includes('control talent') ||
          t.includes('sense talent') || t.includes('telepath') ||
          t.includes('mystic') || t.includes('shaper of kro') ||
          t.includes('matukai') || t.includes('baran do') ||
          t.includes('aing-tii') || t.includes('chalactan') ||
          t.includes('tyia') || t.includes('white current') ||
          t.includes('korunnai') || t.includes('luka sene') ||
          t.includes('keetael') || t.includes('iron knight'))         return 'force';
    if (t.includes('droid'))                                         return 'droid';
    if (t.includes('combat') || t.includes('warrior') ||
          t.includes('duelist') || t.includes('brawler') ||
          t.includes('melee') || t.includes('gunslinger') ||
          t.includes('pistoleer') || t.includes('martial') ||
          t.includes('lightsaber') || t.includes('unarmed') ||
          t.includes('critical master') || t.includes('gladiator') ||
          t.includes('shockboxer') || t.includes('weapon master') ||
          t.includes('weapon specialist') || t.includes('vanguard') ||
          t.includes('run and gun'))                                   return 'combat';
    if (t.includes('commando') || t.includes('trooper') ||
          t.includes('scout') || t.includes('ranger') ||
          t.includes('pilot') || t.includes('spacer') ||
          t.includes('pathfinder') || t.includes('military') ||
          t.includes('squadron') || t.includes('jumptrooper') ||
          t.includes('republic commando') || t.includes('navy'))      return 'military';
    if (t.includes('tech') || t.includes('mechanic') ||
          t.includes('engineer') || t.includes('slicer') ||
          t.includes('outlaw tech') || t.includes('science') ||
          t.includes('shaper talent') || t.includes('implant') ||
          t.includes('cloner'))                                        return 'tech';
    if (t.includes('noble') || t.includes('senator') ||
          t.includes('influence') || t.includes('leadership') ||
          t.includes('corporate') || t.includes('smuggling') ||
          t.includes('privateer') || t.includes('outlaw') ||
          t.includes('spy') || t.includes('infiltrat') ||
          t.includes('mastermind') || t.includes('espionage') ||
          t.includes('trickery') || t.includes('provocateur') ||
          t.includes('crime') || t.includes('infamy') ||
          t.includes('piracy') || t.includes('procurement') ||
          t.includes('collaborator') || t.includes('ideologue'))      return 'social';

    return 'general';
}

/** "Jedi Knight" to "jedi-knight". */
function slugify(name) {
    return name.toLowerCase().normalize("NFD").replace(/[^a-z0-9\s]/g, "").trim().replace(/\s+/g, "-");
}

/** Starship maneuvers are stored as Force powers too, but are rolled with Pilot or as an attack. */
function isStarshipManeuver(system) {
    return Object.values(system?.changes ?? {}).some(change => change?.key === "rollType" && ["Pilot", "attack"].includes(change.value));
}

function categoryOf({type, system}) {
    switch (type) {
        case "background": return BACKGROUND_SUBTYPE_TO_CATEGORY[system?.subtype];
        case "talent": return talentTreeToCategory(system?.talentTree);
        default: return SUBTYPE_TO_CATEGORY[system?.subtype];
    }
}

/**
 * The picture for an item without one of its own.
 * @param {{name: string, type: string, system: object}} item
 * @return {string|null} null if none fits
 */
export function defaultItemImage(item) {
    if (item?.type === "feat") return `${ART_BASE}/Feats.webp`;
    if (item?.type === "forcePower") return isStarshipManeuver(item.system) ? null : `${ART_BASE}/force-powers.webp`;
    const folder = FOLDERS[item?.type];
    if (!folder) return null;
    const file = [`${folder}/${slugify(item.name ?? "")}.webp`, `${folder}/categories/${categoryOf(item)}.webp`]
        .find(path => ART_FILES.has(path));
    return file ? `${ART_BASE}/${file}` : null;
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
    return PLAIN.test(img) ? defaultItemImage(item) ?? img : img;
}
