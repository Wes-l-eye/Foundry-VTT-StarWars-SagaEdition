import {specialKind} from "../roll/special-damage.mjs";

/**
 * Which animation fits which attack. Names are entries of the free JB2A art pack, which Sequencer plays.
 * Nothing here touches Foundry.
 */

// The blues of the art itself: the blade and the flash where it lands
const BLADE_HUE = 228, FLASH_HUE = 200;

// "lands" is when the shot arrives in its film, in milliseconds.
const SHOTS = {
    blaster: {file: "jb2a.lasershot.red", lands: 400, impact: "jb2a.impact.005.orange"},
    stun: {rings: "#7fd0ff", lands: 480, impact: "jb2a.static_electricity.01.blue"},
    ion: {file: "jb2a.bullet.03.blue", lands: 620, impact: "jb2a.static_electricity.03.blue"},
    slug: {file: "jb2a.bullet.01.orange", lands: 480, impact: "jb2a.impact.007.orange"},
    bowcaster: {file: "jb2a.lasershot.green", lands: 400, impact: "jb2a.explosion.02.blue", hue: -75, scale: 0.6},
    dart: {file: "jb2a.bullet.02.orange", lands: 480, impact: "jb2a.impact.007.yellow"}
};
const FLAME = {kind: "cone", file: "jb2a.breath_weapons02.burst.cone.fire.orange.01"};
const MISSILE = {kind: "blast", throws: "jb2a.throwable.launch.missile.01.blue", file: "jb2a.explosion.01.orange"};
const SWINGS = [
    [/spear|pike|lance|staff|halberd/i, "jb2a.spear.melee.01.white"],
    [/club|baton|mace|hammer|tool|gaderffii/i, "jb2a.mace.melee.01.white"],
    [/axe|great|double|claymore/i, "jb2a.greatsword.melee.standard.white"]
];

/**
 * @param options.name {string} the weapon
 * @param options.group {string} "Pistols", "Lightsabers", "Grenades" and so on
 * @param options.damageType {string}
 * @param options.melee {boolean}
 * @param options.color {string} the blade of a lightsaber, as #rrggbb
 * @return {{kind: "shot"|"melee"|"blast"|"cone"}|null}
 */
export function lookOf({name = "", group = "", damageType = "", melee = false, color = ""}) {
    const special = specialKind(damageType);
    if (/grenade|explosive|mine/i.test(group) || /thermal detonator/i.test(name)) return blastOf(name, special);
    if (/flame ?(thrower|cannon|rifle|carbine)/i.test(name)) return FLAME;
    if (/missile|rocket|torpedo/i.test(name)) return MISSILE;
    if (melee) {
        if (/lightsaber/i.test(group) || /lightsaber|lightfoil/i.test(name)) {
            return {kind: "melee", file: "jb2a.lasersword.melee.blue", impact: "jb2a.impact.011.blue", ...bladeTint(color)};
        }
        if (/unarmed/i.test(name)) return {kind: "melee", file: "jb2a.unarmed_strike.physical.01.blue", impact: "jb2a.impact.007.orange"};
        const file = SWINGS.find(([pattern]) => pattern.test(name))?.[1] ?? "jb2a.sword.melee.01.white";
        return {kind: "melee", file, impact: special ? "jb2a.static_electricity.01.blue" : "jb2a.impact.007.orange"};
    }
    const shot = special || (/bowcaster/i.test(name) ? "bowcaster"
        : (/energy/i.test(damageType) ? "blaster" : (/dart|needle|bow|sling/i.test(name) ? "dart" : "slug")));
    return {kind: "shot", ...SHOTS[shot]};
}

function blastOf(name, special) {
    const throws = "jb2a.throwable.throw.bomb.01.black";
    if (special) return {kind: "blast", throws, file: "jb2a.explosion.02.blue"};
    if (/smoke|gas/i.test(name)) return {kind: "blast", throws, file: "jb2a.smoke.puff.centered.grey"};
    if (/thermal/i.test(name)) return {kind: "blast", throws, file: "jb2a.fireball.explosion.orange"};
    return {kind: "blast", throws, file: "jb2a.explosion.01.orange"};
}

/** Force powers that have a look of their own. */
const POWERS = [[/^force lightning/i, {kind: "stream", file: "jb2a.chain_lightning.primary.blue", impact: "jb2a.static_electricity.03.blue"}]];

export const powerLook = name => POWERS.find(([pattern]) => pattern.test(name))?.[1] ?? null;

/** Turn the art's blue blade into another color. */
export function bladeTint(color) {
    const match = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color ?? "");
    if (!match) return {};
    const [r, g, b] = match.slice(1).map(part => parseInt(part, 16) / 255);
    const max = Math.max(r, g, b), spread = max - Math.min(r, g, b);
    if (spread < 0.08) return {gray: true};
    const sector = max === r ? ((g - b) / spread + 6) % 6 : (max === g ? (b - r) / spread + 2 : (r - g) / spread + 4);
    const turnFrom = blue => ((Math.round(sector * 60 - blue) + 540) % 360) - 180;
    return {hue: turnFrom(BLADE_HUE), flashHue: turnFrom(FLASH_HUE)};
}

/**
 * How a shot or swing ends for one target.
 * "shown" is neutral: the attack is seen, but not whether it hit. That is for tables where the GM keeps results secret.
 * @return {"hit"|"miss"|"covered"|"shown"}
 */
export function endingOf({outcome, margin, cover = 0, known = true}) {
    if (!known || !outcome) return "shown";
    if (!["miss", "fumble"].includes(outcome)) return "hit";
    return outcome === "miss" && cover > 0 && margin < 0 && margin >= -cover ? "covered" : "miss";
}

/** Where a missed shot goes: past the target and a little to one side. */
export function pastTarget(from, to, {beyond, aside}) {
    const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    const x = (to.x - from.x) / length, y = (to.y - from.y) / length;
    return {x: to.x + x * beyond - y * aside, y: to.y + y * beyond + x * aside};
}
