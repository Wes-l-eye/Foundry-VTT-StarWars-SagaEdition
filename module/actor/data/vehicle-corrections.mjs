/**
 * Corrections to the vehicles in the shipped compendium, so that they match the SWSE wiki (swse.fandom.com). Items keep
 * their id when a vehicle is imported, so the same corrections reach vehicles that are already in a world.
 */
const words = text => new Set(text.split(" "));

/** Shipped "Colossal" size traits, by item id, of vehicles that are really of a larger Colossal size. */
const LARGER_COLOSSAL = {
    "Colossal (Frigate)": words("0DaEwEYahySkgxKJ 113cPYPk1SUrZCng 17aPv85vTCgMlY9o 1frSkji1Y1ZBYDZP 1ySyBEZBzDFfHuzr 3YxauAoJKciztSUO " +
        "5wBrDyRmhtBOJkdP 6F4T44rvhrk3EuGn 6XcOjNM4Q6JxUpTR 6keZy8OkHRM4LCEU 7XHEtMPWX8bgNWnV 7enYGKMs6OMQoU6k " +
        "Agkmjc0lOEfQ7Vbk B1PdIa5MGCoICn5D BNJUo41KuFx0W0Zc Bh7o4tv7Bv9RrnrT Bp1zLG9umyFCWswo DJ6W5NogDxJaSFIh " +
        "DfcqADj0ODFgJIr0 FOrNOtP8OOx9aMgN G5Tl5kMrIYzGvXrj GZpMeILMC2jyXyKF GgFlLUfFBHiijWiW GgXvXct466fHlZWT " +
        "GkWN6dQqZRazkUGm Hiy0w1wjSaARHXel I2YWM8MuhUwW0rR4 IpMJhxYRBzOvJ5q1 IyonFfVbxA4RF21L JA1hU8NC1AxDsieh " +
        "JMtBJVYSZAhtH4El JN0GQeAVUrD5dgGs LBEeX2eWJ2JQL0eX LHnNYXAEyULT50TK O8ob8PC859nvHpye O9IwtTjfAm8J2duC " +
        "OTWsp2Py7ZxChRjx OcpExTFWJao9EGnB Ogp3VHDqnNrKa3XE OmqVrTiV08LQtUfb P1KN548M4aXYHXqJ PH8oJya5AQViMrxT " +
        "PkFrtytbreEJRajF Q7e9NM9VHGim7O3d Q9IVqmL4vSBxd4rU QExDd8ShQO7xrIRr QMHpsMrkWCphK7xy SBsIUbkDmTebJsj5 " +
        "St5eoQCwww7729Y0 U2xa8WRy7KQKGYai U6Tq8pDBxEbafxlX VD9LQF5KWU1cW1w9 WRzY9Z0Xv9zja1Ac Wb3V9MP1NFrWxZBZ " +
        "X8et1ny9FXUuW94H Xd4E3owqaK9acg0n XgPJauQ0HFn5yvF1 YrwqkoWNAbhmqQ5u YtupIOEwP3OD6Pab Z85IwH3pcDyos7ic " +
        "detUXUBdJNSemYNp eHPT0PANizPymhUJ eROZ7moJ45ruxYKa f2shhhRNnEyH31Nj floRCd8DtyJMPc2G gqn1FpwwpgdYaz3R " +
        "hmgqIoC4MDeYBx3v i88QAlcXn88OJLtk k4WDL2ax0J6GR4Fl kDqwLuWBhFVT8OaZ kb7gk8ZMipPLwQEs mA1DC4dXSlpwHxIw " +
        "mKADSE3ozBO9hQM1 mPeHB3gZLUy2qUgu maH6q0u44tDWEzlR mfDNZWWGJYcfqq6Q o3X0JH7nJN7fxhb2 q0PH7d2ZPDiJpmUU " +
        "rNeVx2bpI5CHcc6z sLdhbkBh2zwoYfZV wzitA945XVHsE6La xK7XoTKvjcWX3v9W xfIkqEkSS4Dspj6z xsyfOGFnN8aW8DO0 " +
        "ydUBQnid6Iup4jdO yn9YH4PfsX98qZ3B zn4jwzrIVqwPwUSV"),
    "Colossal (Cruiser)": words("049MsllMhDGS7uHU 0PnGGk6WKrblgeJV 1gxuAo0aXzejODQU 1q3XsSeV4rvvqAD0 2a26BDDDH5jyitSc 4gGj2KNil7AwmVbq " +
        "6hyoYVEl14HPmSh7 7E7Gd5aFYQppEIGf 82ZLPzBriQsuyKIV 8GtUrLMvhfDkyTgy 9qTF1CgAnBtjxuZA AG8p44G2pygr2c8x " +
        "AJVA7rnq8OihAKhZ Abr1uFYg1od2iKap BCZynJAyZ5WwBPx8 DmfK0PUc8TMLSqbW EIGP5in9qNcZT7FV GfOxNiIl6gGSy9Ex " +
        "GjPq4QX8v7ih0Xnv H8LmuCI1eqkkslMi HoKvgfZ0o7pyI7ag JlPZuUkt6Id0gR0o KFz6044OBrEFZDXp KUjvHek1dbM9NzGB " +
        "KWqOWqHBb1NcOXVh MWMY32IV1pSr2ea3 NwBk0VR5QRPPvZ3N PI1Hp5lCngqOe6EY SlBRDy6IjYso7VBT TPKJE1BuSrLuZlD7 " +
        "UlHckiirPpMgoGmj VUWyjE99w6E5oqV8 WAabTUxtqMQbJikl WX4aoTngtIPnHTQP Y7RM1GcXIFwkmySd ZMs6f0sUENsx0XVP " +
        "ZSKZaHgTEmlyLIOa aKQsUDIbn7Ksdwui aXbqQSqmSnTJSidA b7w82Xv7mKmPDEDt bmawjrZYE75hqAz9 bqFuEbvb1NM8XjbV " +
        "eXfo9lhAcHSnlpLj hr0plt5VIAN3uZNS idc0M3UcyBd5NiWy ieyLjnH03sUFKdyd jFPZFGMHcnNnhHP4 kIGLiqkE3eSkRVT9 " +
        "nZON4Fr3XFgsZ49i nh10QBAXnrqSsuRG nyCdjmE342O5utDG pXq1DrXNfGdwZ7Mt puynx7zCaDGBO1Dq qBZUXAnaD2wXLuDI " +
        "qVpbpCJrkJWt7tPk r14a706sXg7CQdil rjedBgf0yTR89g2k ubT0y61tubItRHk5 urUPY27bhBFvB2Ln w4xZkb8cc0GsGuyl " +
        "zOGKibpzAyQADYyX zyBH30kUCR74KCx1"),
    "Colossal (Station)": words("J1w4SvxsmmMW4Vh9 " + // The Death Star
        "5NFToAaZTETE5h0E 5xwy1Y3SPh7I664a 74T0WRImBorsyrHv EL7Dr4b2rkY5tMMq GSWePpdXTNoJJnDs Ke4Utz2uBpRopebW " +
        "N0KLUjLTUQK9XADs RqOHUjE5w7QXIsJ4 W0EwXqpbC6Vvp542 WuMnDUx79CVXkjbp bRCJjLXDqmcLX7sQ fAmqwwKGCGErWmw1 " +
        "j1lgGSzl8wM8jQef k2aYp3rTjcPQjFqs mqMeT5U7o7BYs4Ff rBTX2fX5Hm1lmkYY u7t7nR8amz783HBO yUJaXJAmIt7kiLwh")
};

/** Shipped Colossal vehicles without that size trait, by the id of their vehicle base type. */
const UNSIZED_COLOSSAL = words("0M04vxCeBosc48bq 2w4Fd7TeyPnMEVEi 3GGBPWEiq7JkVCek 4BmEAZrvoHyHFdWi 5PYVPcbAgRtV68xO DgnhfpZ511sg4KfQ " +
        "EoU3pSElG5mbROK6 GlsNd7fbGkWWAFOz KEOvn6aKFrIAvJ50 KLF1BvJGBK56IWhD L0hiK7brrnWICjOT L2t8gOIIpbFY7cx4 " +
        "LNYsRXopYkRhjXSO PwkrvII1CV8ZVtZK TZdrSE0Be6xx3w6h WneztKWnQKEPAURn YKA9JpppGlLGbPv1 aOw6qsAOmvHyeCys " +
        "eQWu1Q8UF0Ay6gZn fegA3AUL61Z4VDN0 gNu0Pi56yKnTtl0q gkpKPDfPc847OATt kWhBdAM6cqbRIhSQ kocZhAZJvBj8cC4M " +
        "lXv11v0K4MV2ajHW o12QigaychS8zKuU qwvSbIsFGLr8KWky rfp9oyhadEGxki6T rv9DsDrDw9LrfOsT");

/** Values that differ from the wiki: item id -> key -> [shipped value, wiki value]. */
const VALUES = {
    // Weapons that were shipped without damage
    TpMgmGDPA4Ypkagk: {damage: ["", "9d10x2"]}, // Arquitens-Class Command Cruiser, concussion missile launcher
    ZWLT10lah8qBdXcA: {damage: ["", "5d10x2"]}, // The Mynock, medium laser cannon
    U8OWkhRcPBiLETDf: {damage: ["", "6d10x2"]}, // The Mynock, heavy laser cannon
    Cf51mq7EsDjasDjj: {damage: ["", "6d10x2"]}, // The Mynock, quad laser cannon
    QW3wPuLjS4WvPQDH: {damage: ["", "4d10x2"]}, // Dark Squadron TIE Fighter, laser cannon
    "0gcFzi30RffpzH1A": {damage: ["", "6d10x2"]}, // Dark Squadron TIE Fighter, laser cannon with Burst Fire
    lGlSiiLRSOLrQgrz: {damage: ["", "6d10x2"]}, // The Grinning Liar, medium laser cannon
    // Weapons with other damage
    SRAWels3YEWFXp1H: {damage: ["3d10x5", "5d10x5"]}, // Arquitens-Class Command Cruiser, light turbolaser
    A0XQQzTZWSblLTWm: {damage: ["4d10x2", "3d10x2"]}, // RX4 Patrol Ship, ion cannon
    // Vehicle base types
    H8bP0JHdHyN9ZQf9: {shieldRating: ["150", "100"]}, // Arquitens-Class Command Cruiser
    EkvyceqGigHhcE2z: {armorReflexDefenseBonus: ["14", "10"]}, // Corellian CR-20 Troop Transport
    "4yGFJ3VBxDZ2SmkV": { // RX4 Patrol Ship
        armorReflexDefenseBonus: ["11", "13"], hitPointEq: ["250", "150"], shieldRating: ["60", "35"],
        baseStrength: ["59", "46"], baseDexterity: ["16", "15"]
    },
    // Advanced V-19 Torrent Starfighter: its base values already include the Advanced Vehicle Template, whose bonuses
    // for every ship size were added on top
    "0yXwcgSbcehKpIte": {strengthBonus: ["+36", "+0"]},
    Bq5WZR1HdOUkAsyw: {strengthBonus: ["+2", "+0"]},
    Nt3M2xcuI1xC4oDT: {strengthBonus: ["+22", "+0"]},
    XiWmn6qmDZ2uydJI: {strengthBonus: ["+10", "+0"]},
    ikgiU0TPvnVOTuS3: {strengthBonus: ["+16", "+0"]},
    mOdKc3oCOoVJrzfO: {strengthBonus: ["+6", "+0"]},
    BEGq3IfkdWP1vlny: {dexterityBonus: ["+4", "+0"]},
    N5mUDPYFzCmYT168: {dexterityBonus: ["+8", "+0"]},
    U3sKIhoWuCEGQf6B: {dexterityBonus: ["+2", "+0"]},
    X8t8rc0gy9cv0l98: {dexterityBonus: ["+4", "+0"]},
    tj8MrRnriTa0GqdL: {dexterityBonus: ["+8", "+0"]},
    wZjhjel0FlnEYaYx: {dexterityBonus: ["+4", "+0"]},
    VvDFXTWAasPCErdi: {vehicleBonusDamage: ["1", "0"]},
    "9LVM0sn3VfSOUgPy": {intelligenceBonus: ["+4", "+0"]},
    "8BH9YaiNO7PLDExF": {advancedShieldRating: ["+40", "+0"]},
    GvpVb2rYlPF7mhH2: {advancedShieldRating: ["+50", "+0"]},
    QqGhyBHEAmghtVMO: {advancedShieldRating: ["+5", "+0"]},
    eH0zAL0cd24Fd7Yr: {advancedShieldRating: ["+20", "+0"]},
    x3b9EmVKXosf5Vbm: {advancedShieldRating: ["+30", "+0"]},
    yZZG5JSCtsHMFnSc: {advancedShieldRating: ["+10", "+0"]}
};

/** Vehicle base types that hold two stat blocks (or a conditional value), which were added together. The first counts. */
const FIRST_VALUE_ONLY = {
    tR8oVAeL8kbqpSSy: { // The Death Star: per section, then in total
        armorReflexDefenseBonus: ["30", "30"], damageReduction: ["45", "45"], hitPointEq: ["4500", "108000"],
        shieldRating: ["100", "100"], baseStrength: ["158", "158"], baseDexterity: ["0", "1"], baseIntelligence: ["20", "20"]
    },
    kCxlTbWwMHuNvAop: { // G-Type Light Shuttle, then G-Type Escape Shuttle
        armorReflexDefenseBonus: ["12", "12"], damageReduction: ["15", "15"], hitPointEq: ["100", "100"],
        shieldRating: ["30", "50"], baseStrength: ["39", "39"], baseDexterity: ["18", "18"], baseIntelligence: ["16", "16"]
    },
    BJHlJDoN3yuLIpB8: {damageReduction: ["5", "5"], hitPointEq: ["40", "40"]}, // DP-2 Probe Droid
    VvN32WyyscJq6gI0: {shieldRating: ["20", "10"]} // AEG-77 "Vigo" Gunship
};

/** Second size traits, which counted twice: item id -> the id of the vehicle's other size trait. */
const REPEATED_SIZE = {
    KLj5u7pVhwwoqoCe: "J1w4SvxsmmMW4Vh9", // The Death Star
    YKVXLPQ2PkrtZ76Q: "3q8AW9PvKeypailj", // G-Type Light Shuttle
    moEz72Hm1NAIMe2O: "eWRSfCTayky02Qbn" // DP-2 Probe Droid
};

/** What the Colossal sizes give, as size traits store it. Every Colossal size shares the first list. */
const COLOSSAL = {
    size: "Colossal", shipSkillModifier: "-10", reflexDefenseBonus: "-10", unarmedDamage: "2d8", skillBonus: "stealth:-20",
    vehicleFightingSpace: "1 square", damageThresholdSizeModifier: "50", grappleSizeModifier: "20"
};
const COLOSSAL_DIFFERENCES = {
    "Colossal (Frigate)": {damageThresholdSizeModifier: "100", grappleSizeModifier: "25"},
    "Colossal (Cruiser)": {vehicleFightingSpace: "4 squares", damageThresholdSizeModifier: "200", grappleSizeModifier: "30"},
    "Colossal (Station)": {vehicleFightingSpace: "4 squares", damageThresholdSizeModifier: "500", grappleSizeModifier: "35"}
};

const BIG_SIZE = /^(Large|Huge|Gargantuan|Colossal.*)$/;
const textOf = change => `${change?.value ?? ""}`.trim();

/** Shipped items can have an empty `changes` next to the old `attributes` that it is still to be filled from. */
function changesOf(item) {
    const {changes, attributes} = item.system;
    if (changes && Object.keys(changes).length) return changes;
    if (attributes && Object.keys(attributes).length) return attributes;
    return changes ?? attributes ?? (item.system.changes = []);
}

function addChange(list, key, value) {
    const change = {key, value, mode: 2};
    if (Array.isArray(list)) list.push(change);
    else list[Math.max(-1, ...Object.keys(list).map(Number).filter(Number.isInteger)) + 1] = change;
}

function enlarge(item, size) {
    item.name = size;
    if (!item.system) return;
    for (const change of Object.values(changesOf(item))) {
        const value = COLOSSAL_DIFFERENCES[size][change?.key];
        if (value && textOf(change) === COLOSSAL[change.key]) change.value = value;
    }
}

function correctSize(item, items) {
    if (item.type === "trait") {
        const size = item.name === "Colossal"
            && Object.keys(LARGER_COLOSSAL).find(name => LARGER_COLOSSAL[name].has(item._id));
        const first = REPEATED_SIZE[item._id];
        if (size) enlarge(item, size);
        else if (first && item.system && items.some(other => other?._id === first)) {
            // Without modifiers the trait still says which size it is, but adds nothing.
            item.system.changes = [];
            delete item.system.attributes;
        }
    } else if (item.system && UNSIZED_COLOSSAL.has(item._id)) {
        if (items.some(other => other?.type === "trait" && BIG_SIZE.test(other.name))) return;
        const list = changesOf(item);
        if (Object.values(list).some(change => change?.key === "size")) return;
        for (const [key, value] of Object.entries(COLOSSAL)) addChange(list, key, value);
    }
}

function correctValues(item) {
    for (const [key, [shipped, wiki]] of Object.entries(VALUES[item._id] ?? {})) {
        const list = changesOf(item);
        const existing = Object.values(list).find(change => change?.key === key);
        if (textOf(existing) !== shipped) continue;
        if (existing) existing.value = wiki;
        else addChange(list, key, wiki);
    }
}

function dropSecondValues(item) {
    for (const [key, shipped] of Object.entries(FIRST_VALUE_ONLY[item._id] ?? {})) {
        const list = changesOf(item);
        const same = Object.keys(list).filter(index => list[index]?.key === key);
        if (same.map(index => textOf(list[index])).join() !== shipped.join()) continue;
        if (Array.isArray(list)) list.splice(Number(same[1]), 1);
        else delete list[same[1]];
    }
}

/**
 * Correct a shipped vehicle. Only a value that is still the shipped one is replaced, so changes a user made are kept.
 * @param {object} source an actor's source data, changed in place
 */
export function correctVehicle(source) {
    if (!["vehicle", "npc-vehicle"].includes(source?.type) || !Array.isArray(source.items)) return;
    for (const item of source.items) {
        if (!item?._id) continue;
        correctSize(item, source.items);
        if (!item.system) continue;
        correctValues(item);
        dropSecondValues(item);
    }
}
