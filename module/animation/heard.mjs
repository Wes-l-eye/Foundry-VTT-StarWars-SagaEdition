/**
 * What an attack or Force power sounds like, and when. Nothing here touches Foundry.
 * A sound is {name, at, volume}: a file in the folder "sound", and milliseconds after the attack begins.
 */

/** The moment in the recording that should fall together with the blow, in milliseconds. */
const PEAKS = {saber: 520, swing: 260, gas: 320};

/** Blasts and powers by name, like the looks. */
const BLASTS = [
    [/smoke|gas|virus|radiation|blorash|adhesive|cryoban/i, "gas"],
    [/\bion\b|pulse|\bemp\b|inhibitor|static|lda/i, "ion"],
    [/stun/i, "stun"],
    [/incendiary/i, "flame"],
    [/thermal|proton|missile|rocket|torpedo|mortar|explosives/i, "explosion-big"]
];
const POWERS = [
    [/^(force lightning|conduction|lightning burst|force storm|electric|improved force storm)/i, "lightning"],
    [/^ionize/i, "ion"],
    [/^detonate/i, "explosion"],
    [/^(combustion|convection)/i, "flame"],
    [/^(repulse|force (thrust|slam|blast|push|whirlwind|scream|disarm)|ballistakinesis|pushing slash|move object|levitate|stagger|rend|thought bomb|inertia|kinetic|cryokinesis)/i, "push"],
    [/^(force grip|inflict pain|wound|destruction|sith|dark|hatred|vornskr|drain energy|siphon life|corruption|fear|deadly sight)/i, "dark"]
];
const find = (table, name) => table.find(([pattern]) => pattern.test(name))?.[1];

/** Energy and bullets are heard when they miss; a blade or an arrow isn't. */
const fliesPast = ({struck, sound}) => struck === "hit" || ["ion", "stun"].includes(sound);

/** How long a grenade or missile is in the air; measured from the art. */
export const flightOf = (squares, missile = false) => Math.round(missile ? 250 + 75 * squares : 200 + 130 * squares);

/**
 * @param a.look {object} from lookOf
 * @param a.name {string} the weapon
 * @param a.sourceVisible {boolean} an attacker this player can't see isn't heard either; what arrives is
 * @param a.endings {string[]} for each target this player sees, in order
 * @param a.flights {number[]} for each blast: how far away it is, in squares
 * @param a.spray {boolean} autofire over an area
 */
export function attackSounds({look, name = "", sourceVisible = true, endings = [], flights = [], spray = false}) {
    if (look.kind === "blast") return flights.flatMap(squares => {
        const lands = sourceVisible && look.throws ? flightOf(squares, /missile/.test(look.throws)) : 0;
        const blast = find(BLASTS, name) ?? "explosion";
        return [{name: blast, at: Math.max(lands - (PEAKS[blast] ?? 0), 0)}];
    });
    if (look.kind === "cone") return sourceVisible && endings.length ? [{name: "flame", at: 0}] : [];
    if (!look.sound) return [];
    // One blow sounds once, however many burn in it, and no more than three shots on top of each other.
    if (spray) return sourceVisible && flights.length ? [0, 1, 2, 3, 4].map(i => ({name: look.sound, at: i * 150, volume: 0.6})) : [];
    return endings.slice(0, 3).flatMap((ending, index) => {
        const delay = index * 120, volume = index ? 0.6 : 1;
        const start = look.kind === "melee" ? Math.max(look.lands - (PEAKS[look.sound] ?? 0), 0) : 0;
        const heard = sourceVisible ? [{name: look.sound, at: delay + start, volume}] : [];
        // With secret results only the shot itself is heard.
        const end = ending === "hit" ? look.struck : (["miss", "covered"].includes(ending) && fliesPast(look) ? "miss" : null);
        return end ? [...heard, {name: end, at: delay + look.lands, volume}] : heard;
    });
}

/** @param a.noticed {boolean} whether this player sees the user or somebody it affects */
export function powerSounds(name, {dark = false, works = true, noticed = true} = {}) {
    return works && noticed ? [{name: find(POWERS, name) ?? (dark ? "dark" : "calm"), at: 0}] : [];
}

export const SOUNDS = ["blaster", "blaster-heavy", "slug", "stun", "ion", "hit", "miss", "saber", "saber-hit", "swing", "swing-hit", "gas",
    "flame", "explosion", "explosion-big", "push", "lightning", "calm", "dark"];

