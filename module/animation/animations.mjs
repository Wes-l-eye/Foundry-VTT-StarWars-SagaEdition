import {COLORS} from "../common/constants.mjs";
import {getInheritableAttribute} from "../attribute-helper.mjs";
import {endingOf, lookOf, pastTarget, powerLook} from "./looks.mjs";

/**
 * Attacks on the map: shots, swings, blasts and Force powers, played by the Sequencer module with the free JB2A art.
 * Without those two modules nothing here does anything.
 *
 * Everybody's own client plays what its copy of the chat card says. So nobody sees more than the card shows them, no
 * message is sent around, and each player can switch it off.
 */

export function registerAnimations() {
    game.settings.register("swse", "attackAnimations", {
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
}

const contextOf = message => message?.flags?.swse?.context;
const exists = file => !!file && Sequencer.Database.entryExists(file);

function canPlay(message) {
    return game.modules.get("sequencer")?.active && canvas.ready && game.settings.get("swse", "attackAnimations")
        && message.visible && message.isContentVisible;
}

async function play(message) {
    const context = contextOf(message);
    const isPower = context?.type === "check" && !!context.targets && !!powerLook(context.title);
    if (context?.type !== "attack-roll" && !isPower) return;
    // After a reroll the card is a new one. Only a different result is worth seeing again.
    if (context.before && sameEnding(context.before, context.outcomes)) return;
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
    const look = lookOf({
        name: item?.name ?? context.title, group: item?.system?.subtype, damageType: context.damageType,
        melee: context.melee, color: bladeColor(item)
    });
    if (!look || !(look.rings || exists(look.file))) return;
    const targets = context.ranges.flatMap(range => range.targets)
        .map(target => ({...target, token: canvas.tokens.get(target.token) ?? tokenFor(target.uuid)}))
        .filter(target => target.token?.visible);
    const sequence = new Sequence({moduleName: "SWSE", softFail: true});
    if (look.kind === "blast") await addBlast(sequence, source, targets, context, look);
    else for (const [index, target] of targets.entries()) {
        const outcome = context.outcomes?.find(o => o.uuid === target.uuid);
        const ending = endingOf({...outcome, cover: target.coverIgnored ? 0 : target.cover, known: context.showTargets});
        addStrike(sequence, source, target.token, look, ending, index * 120);
    }
    await sequence.play({local: true});
}

/** An effect with the color of its look, seen by this player only. */
function effect(sequence, file, {hue, gray} = {}) {
    const added = sequence.effect().file(file).locally();
    if (hue || gray) added.filter("ColorMatrix", gray ? {saturate: -1, brightness: 1.3} : {hue});
    return added;
}

function addStrike(sequence, source, target, look, ending, delay) {
    const size = canvas.grid.size;
    const melee = look.kind === "melee";
    const aside = (delay / 120 % 2 ? 1 : -1) * size * 0.45;
    let end = target;
    if (ending === "miss") end = stopAtWall(source.center, pastTarget(source.center, target.center, {beyond: size * (melee ? 0.2 : 3), aside}));
    if (ending === "covered") end = coverBefore(source.center, target);
    const lands = ending === "hit" || ending === "covered" || end.wall;
    // An attacker this player can't see isn't given away by where the shot comes from.
    if (source.visible) {
        if (look.rings) addRings(sequence, source, end, look, delay);
        else if (melee) addSwing(sequence, source, end, look, delay);
        else effect(sequence, look.file, look).atLocation(source).stretchTo(end).delay(delay);
    }
    if (!lands || !exists(look.impact)) return;
    const spark = ending === "covered" || end.wall ? "jb2a.impact.007.orange" : look.impact;
    effect(sequence, spark, spark === look.impact ? {...look, hue: look.flashHue ?? look.hue} : {}).atLocation(end).size((look.scale ?? 1) * size * (ending === "hit" ? 1.5 : 1)).delay(delay + (melee ? SWING.lands : look.lands)).duration(900).fadeOut(250);
}

// The swing in the art takes its time: this leaves out the start and the end.
const SWING = {from: 450, to: 1700, lands: 600};

/** A melee weapon keeps its size however close the two stand, and grows with whoever swings it. */
function addSwing(sequence, source, end, look, delay) {
    const size = Math.max(source.w, source.h, canvas.grid.size);
    effect(sequence, look.file, look).atLocation(source).rotateTowards(end).anchor({x: 0.375, y: 0.5})
        .size({width: size * 4, height: size * 3}).timeRange(SWING.from, SWING.to).fadeOut(200).delay(delay);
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

async function addBlast(sequence, source, targets, context, look) {
    const size = canvas.grid.size;
    const places = context.ranges.flatMap(range => range.blasts ?? []);
    if (!places.length && targets.length) {
        // Chosen targets instead of a placed circle: it goes off in the middle of them.
        const centers = targets.map(target => target.token.center);
        const middle = axis => centers.reduce((sum, center) => sum + center[axis], 0) / centers.length;
        places.push({x: middle("x"), y: middle("y"), radius: size * 2});
    }
    for (const place of places) {
        const point = {x: place.x, y: place.y};
        if (source.visible && exists(look.throws)) {
            effect(sequence, look.throws).atLocation(source).stretchTo(point).startTime(1000).waitUntilFinished(-200);
        }
        effect(sequence, look.file, look).atLocation(point).size((place.radius || size * 2) * 2.3);
    }
}

async function playPower(source, context) {
    const look = powerLook(context.title);
    if (!look || !exists(look.file)) return;
    const targets = (context.targets ?? []).map(tokenFor).filter(token => token?.visible);
    const sequence = new Sequence({moduleName: "SWSE", softFail: true});
    targets.forEach((target, index) => {
        if (source.visible) effect(sequence, look.file, look).atLocation(source).stretchTo(target).delay(index * 120);
        if (exists(look.impact)) effect(sequence, look.impact, look).attachTo(target).scaleToObject(1.4).delay(index * 120 + 400).duration(1400).fadeOut(300);
    });
    await sequence.play({local: true});
}
