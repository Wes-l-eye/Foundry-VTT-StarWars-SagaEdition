import {specialKind} from "../roll/special-damage.mjs";

/**
 * Which animation fits which attack. Names are entries of the free JB2A art pack, which Sequencer plays.
 * Nothing here touches Foundry.
 */

// The blues of the art itself: the blade and the flash where it lands
const BLADE_HUE = 228, FLASH_HUE = 200;

// "lands" is when the shot arrives in milliseconds, and "from" the part of the film that is left out.
// "early" is for impacts that need a moment before there is much to see.
// "sound" goes with the shot or swing and "struck" with a hit, see heard.mjs.
const STATIC = "jb2a.static_electricity.01.blue";
const SPARK = "jb2a.impact.007.orange";
const BLUE_TO = {red: 168, purple: 60, green: -90, gold: -170};
const SHOTS = {
    blaster: {file: "jb2a.lasershot.red", lands: 400, impact: "jb2a.impact.005.orange", sound: "blaster", struck: "hit"},
    heavy: {file: "jb2a.lasershot.red", lands: 400, impact: "jb2a.explosion.01.orange", scale: 1.2, sound: "blaster-heavy", struck: "hit"},
    turbolaser: {file: "jb2a.lasershot.green", lands: 400, impact: "jb2a.explosion.01.orange", scale: 1.4, sound: "blaster-heavy", struck: "hit"},
    disruptor: {file: "jb2a.lasershot.orange", lands: 400, impact: "jb2a.impact.fire.01.orange", sound: "blaster", struck: "hit"},
    bluebolt: {file: "jb2a.lasershot.blue", lands: 400, impact: "jb2a.impact.011.blue", sound: "blaster", struck: "hit"},
    stun: {rings: "#7fd0ff", lands: 480, impact: STATIC, sound: "stun"},
    sonic: {rings: "#e8e2c0", lands: 480, early: 200, impact: "jb2a.soundwave.02.blue", gray: true, sound: "stun"},
    concussion: {rings: "#9fc4ff", lands: 420, early: 300, impact: "jb2a.shatter.blue", sound: "blaster-heavy", struck: "hit"},
    ion: {file: "jb2a.bullet.03.blue", lands: 620, impact: "jb2a.static_electricity.03.blue", sound: "ion"},
    slug: {file: "jb2a.bullet.01.orange", lands: 480, impact: SPARK, sound: "slug", struck: "hit"},
    shotgun: {file: "jb2a.bullet.02.orange", lands: 480, impact: SPARK, count: 3, sound: "slug", struck: "hit"},
    bowcaster: {file: "jb2a.lasershot.green", lands: 400, impact: "jb2a.explosion.02.blue", hue: -75, scale: 0.6, sound: "blaster-heavy", struck: "hit"},
    dart: {file: "jb2a.bullet.02.orange", lands: 480, impact: "jb2a.impact.007.yellow", sound: "swing", struck: "swing-hit"},
    arrow: {file: "jb2a.arrow.physical.white.01", lands: 550, impact: SPARK, sound: "swing", struck: "swing-hit"},
    bolt: {file: "jb2a.bolt.physical.orange", from: 500, lands: 650, impact: SPARK, sound: "swing", struck: "swing-hit"},
    net: {file: "jb2a.bullet.02.orange", lands: 480, impact: "jb2a.web.complete.002.white", lingers: 1800, scale: 1.3, sound: "swing"},
    carbonite: {file: "jb2a.ranged.03.instant.01.bluegreen", lands: 600, impact: "jb2a.impact.frost.white.01", sound: "gas"},
    tractor: {file: "jb2a.energy_beam.normal.blue.01", lands: 300, impact: "jb2a.energy_field.02.above.blue", lasts: 1400, sound: "push"}
};
// By name first. What is left over is told apart by its damage.
const SHOTS_BY_NAME = [
    [/bowcaster|boltcaster/i, "bowcaster"], [/disruptor/i, "disruptor"], [/turbolaser/i, "turbolaser"],
    [/bluebolt/i, "bluebolt"], [/sonic|sound|aurial/i, "sonic"], [/concussion|pulse-wave|battering ram|deck sweeper/i, "concussion"],
    [/demp|\bemp\b|\bion\b|eraser/i, "ion"], [/electronet|\bnet\b|snare|bola|whipcord|stokhli/i, "net"],
    [/carbonite/i, "carbonite"], [/tractor|tensor/i, "tractor"], [/shotgun|scattergun|flechette|whistling/i, "shotgun"],
    [/crossbow/i, "bolt"], [/\bbow\b/i, "arrow"], [/dart|needle|sling/i, "dart"],
    [/blaster cannon|blast cannon|antivehicle|annihilator/i, "heavy"], [/stun/i, "stun"], [/blaster/i, "blaster"]
];

const FLAME = {kind: "cone", file: "jb2a.breath_weapons02.burst.cone.fire.orange.01", from: 500, lasts: 1900, lands: 700, early: 250, impact: "jb2a.impact.fire.01.orange"};
const BOMB = "jb2a.throwable.throw.bomb.01.black";
const MISSILE = "jb2a.throwable.launch.missile.01.blue";
const FIREBALL = "jb2a.fireball.explosion.orange";
const BLASTS = [
    [/smoke/i, {file: "jb2a.fog_cloud.01.white", lasts: 2200, opacity: 0.65}],
    [/gas|virus|radiation|blorash|adhesive/i, {file: "jb2a.fog_cloud.01.white", lasts: 2200, opacity: 0.65, green: true}],
    [/cryoban/i, {file: "jb2a.impact.frost.white.01", lasts: 1500}],
    [/flash/i, {file: "jb2a.explosion.03.blueyellow"}],
    [/\bion\b|pulse|\bemp\b|inhibitor|stun|static|lda/i, {file: "jb2a.explosion.02.blue"}],
    [/sonic|concussion|discord/i, {file: "jb2a.shatter.blue"}],
    [/thermal|incendiary|proton/i, {file: FIREBALL}]
];

// Every swing in the art has its own pace: the part of the film to show, and when it lands after that start.
const swing = (file, from = 450, lands = 600, to = from + 1250) => ({file, from, to, lands});
const SWORD = swing("jb2a.sword.melee.01.white");
const SWINGS = [
    [/unarmed|gauntlet|gloves|knuckle|fist|slam/i, swing("jb2a.unarmed_strike.physical.01.blue", 0, 500)],
    [/claw|bite|fang|tusk|talon|horn|gore/i, swing("jb2a.melee_generic.creature_attack.claw.002.red", 0, 450)],
    [/spear|pike|lance|staff|spike|zhaboka|electropole/i, swing("jb2a.spear.melee.01.white")],
    [/club|baton|mace|hammer|tool|gaderffii|cesta|atlatl|shield|stick/i, swing("jb2a.mace.melee.01.white", 800, 750)],
    [/axe|arg'garok|dire|double|war sword|sith sword/i, swing("jb2a.greatsword.melee.standard.white", 850, 800)],
    [/knife|dagger|bayonet|shyarn|hook/i, swing("jb2a.dagger.melee.02.white", 200)]
];
const THROWN = [
    [/lightsaber|shoto/i, {file: "jb2a.lasersword.throw.blue", lands: 700, impact: "jb2a.impact.011.blue", blade: true}],
    [/knife|dagger|spear|disc|darkstick|razor bug|axe|lanvarok|bug/i, {file: "jb2a.dagger.throw.01.white", lands: 820, impact: SPARK}]
];
const GROUP_MELEE = /melee|lightsaber/i;

/**
 * @param options.name {string} the weapon
 * @param options.group {string} "Pistols", "Lightsabers", "Grenades" and so on
 * @param options.damageType {string}
 * @param options.melee {boolean} whether this attack is made in melee
 * @param options.color {string} the blade of a lightsaber, as #rrggbb
 * @return {{kind: "shot"|"melee"|"blast"|"cone"}}
 */
export function lookOf({name = "", group = "", damageType = "", melee = false, color = ""}) {
    const special = specialKind(damageType);
    const find = table => table.find(([pattern]) => pattern.test(name))?.[1];
    if (melee) {
        if (/lightsaber/i.test(group) || /lightsaber|lightfoil/i.test(name)) {
            return {kind: "melee", ...swing("jb2a.lasersword.melee.blue"), impact: "jb2a.impact.011.blue", sound: "saber", struck: "saber-hit", ...bladeTint(color)};
        }
        const shocks = special || /shock|electro|stun|static|neuronic|force pike/i.test(name);
        return {kind: "melee", ...(find(SWINGS) ?? SWORD), impact: shocks ? STATIC : SPARK, sound: "swing", struck: "swing-hit"};
    }
    if (/flame|incinerator/i.test(name) && !/grenade/i.test(name)) return FLAME;
    if (/grenade launcher|mortar|mgl|projectile launcher|rail detonator/i.test(name)) return blastOf("", special, "jb2a.throwable.launch.cannon_ball.01.black");
    if (/missile|rocket|torpedo/i.test(name)) return blastOf(name, special, MISSILE);
    if (/mines|explosives/i.test(group)) return blastOf(name, special);
    if (/grenade/i.test(group) || /detonator/i.test(name)) return blastOf(name, special, BOMB);
    if (GROUP_MELEE.test(group) && !/lightsaber pistol/i.test(name) || /disc|darkstick|razor bug|thud bug|lanvarok/i.test(name)) {
        const {blade, ...look} = find(THROWN) ?? THROWN[1][1];
        return {kind: "shot", sound: blade ? "saber" : "swing", struck: blade ? "saber-hit" : "swing-hit", ...look, ...(blade ? bladeTint(color) : {})};
    }
    // What the weapon is set to comes before what it is called.
    const shot = special || find(SHOTS_BY_NAME) || (/energy/i.test(damageType) ? "blaster" : "slug");
    return {kind: "shot", ...SHOTS[shot]};
}

function blastOf(name, special, throws) {
    const look = BLASTS.find(([pattern]) => pattern.test(name))?.[1] ?? {file: special ? "jb2a.explosion.02.blue" : "jb2a.explosion.01.orange"};
    return {kind: "blast", ...look, ...(throws ? {throws} : {})};
}

/**
 * What a Force power looks like. Each part is optional:
 * self: on whoever uses it. stream: from there to each target. on: on each target. burst: around the user, or around the targets with "atTargets", as wide as "squares".
 */
export const AURA = "jb2a.energy_strands.complete.blue.01";
const POWERS = [
    [/^force lightning|^conduction/i, {stream: "jb2a.chain_lightning.primary.blue", on: "jb2a.static_electricity.03.blue"}],
    [/^lightning burst/i, {burst: "jb2a.static_electricity.02.blue", squares: 5, stream: "jb2a.chain_lightning.primary.blue", on: STATIC}],
    [/^force storm/i, {self: AURA, on: STATIC}],
    [/^ionize/i, {self: "jb2a.static_electricity.02.blue", on: "jb2a.static_electricity.03.blue"}],
    [/^repulse/i, {burst: "jb2a.thunderwave.center.blue", squares: 9}],
    [/^force scream/i, {burst: "jb2a.soundwave.01.blue", squares: 9}],
    [/^force whirlwind/i, {self: AURA, on: "jb2a.whirlwind.bluegrey"}],
    [/^thought bomb/i, {burst: "jb2a.explosion.02.blue", squares: 13, hue: BLUE_TO.purple}],
    [/^(force slam|stagger|rend)/i, {self: AURA, on: "jb2a.shatter.blue"}],
    [/^(force thrust|force blast|ballistakinesis|blind|pushing slash)/i, {stream: "jb2a.gust_of_wind.veryfast", on: "jb2a.impact.012.blue"}],
    [/^(move object|levitate|force disarm|inertia)/i, {self: AURA, on: "jb2a.swirling_sparkles.01.blue"}],
    [/^(force grip|inflict pain|wound|destruction|sith|dark rage|hatred|vornskr|tempered)/i, {self: AURA, on: AURA, hue: BLUE_TO.red, onHue: BLUE_TO.red}],
    [/^(drain energy|dark transfer|siphon life|corruption)/i, {stream: "jb2a.energy_strands.range.standard.purple.01", on: AURA, onHue: BLUE_TO.purple}],
    [/^(fear|memory walk|instill turmoil|conjure doubt|gaze of darkness|deadly sight)/i, {self: AURA, on: "jb2a.markers.fear.dark_purple.01", hue: BLUE_TO.purple}],
    [/^(mind trick|force stun|mind shard|malacia|morichro|slow|force stasis|sever force)/i, {self: AURA, on: "jb2a.dizzy_stars.200px.blueorange"}],
    [/^detonate/i, {self: AURA, on: "jb2a.explosion.01.orange"}],
    [/^(combustion|convection)/i, {self: "jb2a.shield_themed.above.fire.01.orange", on: "jb2a.impact.fire.01.orange"}],
    [/^cryokinesis/i, {self: "jb2a.shield_themed.above.ice.01.blue", on: "jb2a.impact.frost.white.01"}],
    [/^plant surge/i, {self: AURA, on: "jb2a.entangle.02.loop.02.green", hue: BLUE_TO.green}],
    [/^(vital transfer|chant of resurrection)/i, {self: AURA, on: "jb2a.healing_generic.200px.green", hue: BLUE_TO.green}],
    [/^(force light|valor|inspire|enlighten)/i, {self: "jb2a.healing_generic.200px.yellow", on: "jb2a.healing_generic.200px.yellow"}],
    [/^(force shield|negate energy|energy resistance|resist force|rebuke|barrier|circle of shelter|intercept)/i, {self: "jb2a.shield.01.complete.01.blue"}],
    [/^(cloak|obscure|phase|fold space|shadow fog)/i, {self: "jb2a.misty_step.01.blue"}]
];

const CLOUD = "jb2a.template_circle.smoke.001.loop.400px.001.greenpurple";
/** Areas that stay on the map, by the `look` in their region's flags. `size`: how much bigger than the area the art is; `over`: more on top. */
export const AREAS = {
    smoke: {file: CLOUD, colors: {saturate: -1, brightness: 1.3}, tint: "#b8bcc4", opacity: 0.75, size: 1.35},
    gas: {file: CLOUD, colors: {saturate: -0.45}, opacity: 0.6, size: 1.35},
    storm: {file: CLOUD, colors: {saturate: -1, brightness: 1.2}, tint: "#5f7fa8", opacity: 0.8, size: 1.7, over: {file: STATIC, opacity: 0.6, size: 1.1}},
    hatred: {file: "jb2a.template_circle.aura.03.outward.004.loop.combined.blue", colors: {hue: BLUE_TO.red, saturate: 0.8}, opacity: 0.5, size: 1.5},
    light: {file: "jb2a.markers.light.loop.blue", hue: BLUE_TO.gold, opacity: 0.6, size: 1.5}
};

/** @return {object} every Force power looks like something; the dark side is red */
export function powerLook(name = "", {dark = false} = {}) {
    return POWERS.find(([pattern]) => pattern.test(name))?.[1] ?? {self: AURA, on: AURA, ...(dark ? {hue: BLUE_TO.red, onHue: BLUE_TO.red} : {})};
}

/** What a card says about its result, to compare it with the card it replaces. */
export const resultsOf = ({outcomes, tiers} = {}) => outcomes ?? (tiers ?? []).map(({dc, reached}) => ({uuid: `${dc}`, outcome: reached ? "hit" : "miss"}));

/** A power whose lowest DC wasn't reached does nothing to anybody. */
export const powerWorks = tiers => !tiers?.length || tiers.some(tier => tier.reached);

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
