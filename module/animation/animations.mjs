import {COLORS} from "../common/constants.mjs";
import {cloudOf} from "../area/area-rules.mjs";
import {getInheritableAttribute} from "../attribute-helper.mjs";
import {attackSounds, powerSounds} from "./heard.mjs";
import {listen, registerSounds, soundIsOn} from "./sounds.mjs";
import {AREAS, AURA, endingOf, lookOf, pastTarget, powerLook, powerWorks, resultsOf} from "./looks.mjs";

/**
 * Attacks on the map: shots, swings, blasts and Force powers, played by the Sequencer module with the free JB2A art.
 * Without those two modules there are only the sounds, which are ours.
 *
 * Everybody's own client plays what its copy of the chat card says. So nobody sees more than the card shows them, no
 * message is sent around, and each player can switch it off.
 */

export function registerAnimations() {
    registerSounds();
    game.settings.register("sagaedition", "attackAnimations", {
        name: "Show attacks and Force powers on the map",
        hint: "Needs the free modules Sequencer and JB2A. Only for you: switch it off if your computer has trouble with it.",
        scope: "client",
        config: true,
        default: true,
        type: Boolean
    });
    Hooks.on("createChatMessage", message => {
        if (canPlay(message)) play(message).catch(error => console.error("SWSE | could not show an animation", error));
    });
    Hooks.on("drawRegion", region => dimArea(region.document));
    Hooks.on("createRegion", region => showArea(region, 300));
    Hooks.on("canvasReady", () => canvas.scene?.regions.forEach(region => showArea(region)));
}

const contextOf = message => message?.flags?.sagaedition?.context;
const exists = file => !!file && Sequencer.Database.entryExists(file);

const isOn = () => game.modules.get("sequencer")?.active && canvas.ready && game.settings.get("sagaedition", "attackAnimations");

const canPlay = message => canvas.ready && (isOn() || soundIsOn()) && message.visible && message.isContentVisible;

const hasArt = region => isOn() && exists(AREAS[region.flags.sagaedition?.look]?.file);

/** With a cloud in it, the region's own stripes only have to hint at its squares. */
function dimArea(region) {
    const stripes = hasArt(region) && canvas.regions._highlights?.children.find(mesh => mesh.region === region.object);
    if (stripes) stripes.alpha = 0.12;
}

/** An area that stays on the map moves for as long as its region is there. */
function showArea(region, fade = 0) {
    const look = AREAS[region.flags.sagaedition?.look];
    if (!look || region.hidden || region.parent !== canvas.scene || !hasArt(region)) return;
    dimArea(region);
    const token = region.attachment.token ? canvas.tokens.get(region.attachment.token.id) : null;
    const {width, center} = region.bounds;
    const sequence = new Sequence({moduleName: "SWSE", softFail: true});
    for (const layer of [look, look.over]) {
        if (!layer || !exists(layer.file)) continue;
        const art = effect(sequence, layer.file, layer).size(width * layer.size).opacity(layer.opacity).fadeIn(fade * 3).fadeOut(600)
            .duration(24 * 60 * 60 * 1000).tieToDocuments(region).mask(region);
        if (layer.tint) art.tint(layer.tint);
        if (token) art.attachTo(token).belowTokens();
        else art.atLocation({x: center.x, y: center.y});
    }
    sequence.play({local: true}).catch(error => console.error("SWSE | could not show an area", error));
}

async function play(message) {
    const context = contextOf(message);
    const isPower = context?.type === "check" && !!context.targets;
    if (context?.type !== "attack-roll" && !isPower) return;
    // After a reroll the card is a new one. Only a different result is worth seeing again.
    if (context.before && sameEnding(context.before, resultsOf(context))) return;
    // The dice come first, or the animation gives their result away.
    if (game.dice3d && message.rolls.length) await game.dice3d.waitFor3DAnimationByMessageID(message.id);
    const source = canvas.tokens.get(message.speaker.token) ?? tokenFor(context.actorUuid);
    if (!source || source.document.parent.id !== canvas.scene.id) return;
    await (isPower ? playPower(source, context) : playAttack(source, context));
}

const sameEnding = (before, after = []) => before.length === after.length
    && before.every(({uuid, outcome}) => after.some(now => now.uuid === uuid && endingOf(now) === endingOf({outcome})));

const tokenFor = uuid => canvas.tokens.placeables.find(token => token.actor?.uuid === uuid);

/** The color chosen for the crystal of a lightsaber, as #rrggbb. */
function bladeColor(item) {
    if (!item) return "";
    const value = getInheritableAttribute({entity: item, attributeKey: "auraColor", reduce: "VALUES"}).map(v => `${v}`).find(v => !v.endsWith("#"));
    return COLORS[value?.toLowerCase()] ?? value ?? "";
}

async function playAttack(source, context) {
    const item = fromUuidSync(context.itemUuid ?? "", {strict: false});
    // Ships and their weapons have no looks of their own yet.
    if (item?.type === "vehicleSystem") return;
    const look = lookOf({
        name: item?.name ?? context.title, group: item?.system?.subtype, damageType: context.damageType,
        melee: context.melee, color: bladeColor(item)
    });
    if (!look) return;
    const targets = context.ranges.flatMap(range => range.targets)
        .map(target => ({...target, token: canvas.tokens.get(target.token) ?? tokenFor(target.uuid)}))
        .filter(target => target.token?.visible).map(target => {
            const outcome = context.outcomes?.find(o => o.uuid === target.uuid);
            return {...target, ending: endingOf({...outcome, cover: target.coverIgnored ? 0 : target.cover, known: context.showTargets})};
        });
    const places = context.ranges.flatMap(range => range.blasts ?? []);
    const spread = context.area && look.kind === "shot";
    listen(attackSounds({
        look, name: item?.name ?? context.title, sourceVisible: source.visible, endings: targets.map(target => target.ending), spray: spread,
        flights: areasOf(places, targets, 0).map(({x, y}) => Math.hypot(x - source.center.x, y - source.center.y) / canvas.grid.size)
    }));
    if (!isOn() || !(look.rings || exists(look.file))) return;
    const sequence = new Sequence({moduleName: "SWSE", softFail: true});
    if (look.kind === "blast") addBlast(sequence, source, targets, places, {...look, stays: places.length > 0 && !!cloudOf(context.title)});
    // Autofire covers an area, so the shots go everywhere in it.
    else if (spread) spray(sequence, source, targets, places, look);
    else for (const [index, target] of targets.entries()) {
        for (let i = 0; i < (look.count ?? 1); i++) addStrike(sequence, source, target.token, look, target.ending, index * 120 + i * 60, index + i);
    }
    await sequence.play({local: true});
}

/** An effect with the color of its look, seen by this player only. */
function effect(sequence, file, {hue, gray, colors} = {}) {
    const added = sequence.effect().file(file).locally();
    // These flash once. Played on to the end of their time, they would start again.
    if (/impact|explosion|shatter/.test(file)) added.loopOptions({loops: 1});
    if (hue || gray || colors) added.filter("ColorMatrix", colors ? {...colors} : gray ? {saturate: -1, brightness: 1.3} : {hue});
    return added;
}

function addStrike(sequence, source, target, look, ending, delay, turn) {
    const size = canvas.grid.size;
    const melee = look.kind === "melee";
    const aside = (turn % 2 ? 1 : -1) * size * (0.45 + 0.2 * turn);
    let end = target;
    if (ending === "miss") end = stopAtWall(source.center, pastTarget(source.center, target.center, {beyond: size * (melee ? 0.2 : 3), aside}));
    if (ending === "covered") end = coverBefore(source.center, target);
    const lands = ending === "hit" || ending === "covered" || end.wall;
    // An attacker this player can't see isn't given away by where the shot comes from.
    if (source.visible) {
        if (look.rings) addRings(sequence, source, end, look, delay);
        else if (melee) addSwing(sequence, source, end, look, delay);
        else if (look.kind === "cone") addFlame(sequence, source, end, look, delay);
        else {
            const shot = effect(sequence, look.file, look).atLocation(source).stretchTo(end).delay(delay);
            if (look.from) shot.startTime(look.from);
            if (look.lasts) shot.duration(look.lasts).fadeOut(200);
        }
    }
    if (!lands || !exists(look.impact)) return;
    const spark = ending === "covered" || end.wall ? "jb2a.impact.007.orange" : look.impact;
    effect(sequence, spark, spark === look.impact ? {...look, hue: look.flashHue ?? look.hue} : {}).atLocation(end).size((look.scale ?? 1) * size * (ending === "hit" ? 1.5 : 1)).delay(delay + look.lands - (look.early ?? 0)).duration(look.lingers ?? 900).fadeOut(250);
}

/** A melee weapon keeps its size however close the two stand, and grows with whoever swings it. */
function addSwing(sequence, source, end, look, delay) {
    const size = Math.max(source.w, source.h, canvas.grid.size);
    effect(sequence, look.file, look).atLocation(source).rotateTowards(end).anchor({x: 0.375, y: 0.5})
        .size({width: size * 4, height: size * 3}).timeRange(look.from, look.to).fadeOut(200).delay(delay);
}

/** Stun shots are rings, which grow on the way. The art has none, so these are drawn. */
function addRings(sequence, source, end, look, delay) {
    for (let i = 0; i < 3; i++) {
        sequence.effect().locally().shape("circle", {radius: canvas.grid.size * 0.38, lineSize: 5, lineColor: look.rings, fillAlpha: 0})
            .atLocation(source).moveTowards(end).scaleIn(0.25, look.lands).duration(look.lands).fadeIn(60).fadeOut(80)
            .filter("Glow", {color: 0x3399ff, distance: 12, outerStrength: 3}).delay(delay + i * 100);
    }
}

/** The point where the way to a place first meets a wall, or the place itself. */
function stopAtWall(from, to) {
    const hit = CONFIG.Canvas.polygonBackends.move.testCollision(from, to, {type: "move", mode: "closest"});
    return hit ? {x: hit.x, y: hit.y, wall: true} : to;
}

/** A shot that cover stopped: at the wall, or right in front of the target when somebody is in the way. */
function coverBefore(from, target) {
    const wall = stopAtWall(from, target.center);
    if (wall.wall) return wall;
    return {...pastTarget(from, target.center, {beyond: -Math.max(target.w * 0.75, canvas.grid.size * 0.75), aside: 0}), wall: true};
}

/** Flames reach as far as the target and get wider on the way. */
function addFlame(sequence, source, end, look, delay) {
    const to = end.center ?? end;
    const length = Math.max(Math.hypot(to.x - source.center.x, to.y - source.center.y) * 1.35, canvas.grid.size * 2);
    effect(sequence, look.file).atLocation(source).rotateTowards(end).anchor({x: 0, y: 0.5}).size(length)
        .startTime(look.from).duration(look.lasts).fadeOut(400).delay(delay);
}

/** Where an area attack went: the circles that were placed, or the middle of the chosen targets. */
function areasOf(places, targets, radius) {
    if (places.length || !targets.length) return places;
    const centers = targets.map(target => target.token.center);
    const middle = axis => centers.reduce((sum, center) => sum + center[axis], 0) / centers.length;
    return [{x: middle("x"), y: middle("y"), radius}];
}

function spray(sequence, source, targets, places, look) {
    const size = canvas.grid.size;
    for (const area of areasOf(places, targets, size)) for (let i = 0; i < 8; i++) {
        const turn = Math.random() * 2 * Math.PI, far = Math.sqrt(Math.random()) * (area.radius || size);
        const end = stopAtWall(source.center, {x: area.x + Math.cos(turn) * far, y: area.y + Math.sin(turn) * far});
        const delay = i * 90;
        if (source.visible) {
            if (look.rings) addRings(sequence, source, end, look, delay);
            else effect(sequence, look.file, look).atLocation(source).stretchTo(end).delay(delay);
        }
        if (exists(look.impact)) effect(sequence, look.impact, look).atLocation(end).size(size * 0.8).delay(delay + look.lands).duration(600).fadeOut(200);
    }
}

function addBlast(sequence, source, targets, places, look) {
    const size = canvas.grid.size;
    for (const area of areasOf(places, targets, size * 2)) {
        const point = {x: area.x, y: area.y};
        if (source.visible && exists(look.throws)) {
            const bomb = /throw\.bomb/.test(look.throws);
            // The bomb is held for a second before it flies.
            effect(sequence, look.throws).atLocation(source).stretchTo(point).startTime(bomb ? 1000 : 0).waitUntilFinished(-200);
        }
        // The cloud itself is an area on the map.
        if (look.stays) continue;
        const blast = effect(sequence, look.file, look).atLocation(point).size((area.radius || size * 2) * 2.3);
        if (look.lasts) blast.duration(look.lasts).fadeIn(200).fadeOut(500);
        if (look.opacity) blast.opacity(look.opacity);
        if (look.green) blast.tint("#9fd86b");
    }
}

/** What the text of a power says: the dark side shows, and some powers are only for whoever uses them. */
function readPower(item) {
    const text = `${item?.system?.description ?? ""}`.replace(/<[^>]*>|&nbsp;/g, " ").replace(/\s+/g, " ");
    return {dark: /\[[^\]]*dark side/i.test(text), onlySelf: /Targets? ?: ?(self|you)\b(?!,? plus)/i.test(text)};
}

async function playPower(source, context) {
    const item = fromUuidSync(context.itemUuid ?? "", {strict: false});
    const {dark, onlySelf} = readPower(item);
    const look = powerLook(context.title, {dark});
    const size = canvas.grid.size;
    const works = powerWorks(context.tiers);
    const targets = works && !onlySelf ? context.targets.map(tokenFor).filter(token => token?.visible && token !== source) : [];
    listen(powerSounds(context.title, {dark, works, noticed: source.visible || targets.length > 0}));
    if (!isOn()) return;
    const sequence = new Sequence({moduleName: "SWSE", softFail: true});
    const onSelf = look.self ?? (works && (targets.length || look.burst) ? null : AURA);
    if (source.visible && exists(onSelf)) effect(sequence, onSelf, look).attachTo(source).scaleToObject(1.8).duration(1500).fadeIn(150).fadeOut(300);
    const place = look.atTargets ? areasOf([], targets.map(token => ({token})), 0)[0] : source;
    if (works && exists(look.burst) && place && (look.atTargets || source.visible)) {
        const burst = effect(sequence, look.burst, look).atLocation(look.atTargets ? {x: place.x, y: place.y} : place).size(look.squares * size);
        if (look.lasts) burst.duration(look.lasts).fadeIn(300).fadeOut(500).opacity(look.opacity);
    }
    targets.forEach((target, index) => {
        const delay = index * 120;
        if (source.visible && exists(look.stream)) effect(sequence, look.stream, look).atLocation(source).stretchTo(target).delay(delay);
        if (exists(look.on)) {
            effect(sequence, look.on, {hue: look.onHue}).attachTo(target).scaleToObject(1.6).delay(delay + (look.stream ? 500 : 300)).duration(1400).fadeIn(100).fadeOut(300);
        }
    });
    await sequence.play({local: true});
}
