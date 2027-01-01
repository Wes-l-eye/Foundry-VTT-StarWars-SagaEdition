import {cloudOf} from "./area-rules.mjs";
import {createHazardBehavior} from "./hazard-behavior.mjs";
import {timing} from "../ability-use/timing.mjs";
import {areaOfPower} from "../ability-use/grants.mjs";

/**
 * Puts areas on the map and takes them away again. Every area belongs to an effect on whoever made it, which counts the time:
 * when that effect ends or is removed, the area goes. The GM's client makes the regions, so players need no rights for it.
 *
 * flags.sagaedition.area of such an effect: {place: {scene, level, x, y, radius or size}, request} for a Force power, where the
 * numbers are worked out again from the request, or {place, cloud} for a grenade.
 */

const isMine = () => !!game.users.activeGM?.isSelf;
const areaFlag = effect => effect?.flags?.sagaedition?.area;
const regions = () => game.scenes.contents.flatMap(scene => scene.regions.contents).filter(region => region.flags.sagaedition?.areaOf);

/** @return {object|null} {label, look, color, does, aura} */
function specOf(effect) {
    const {cloud, request} = areaFlag(effect);
    if (cloud) return cloudOf(cloud);
    const item = fromUuidSync(effect.flags.sagaedition.ongoing);
    return item?.parent === effect.parent ? areaOfPower(effect.parent, item, request) : null;
}

async function build(effect) {
    const {place} = areaFlag(effect);
    const scene = game.scenes.get(place.scene);
    const spec = specOf(effect);
    if (!scene || !spec) return;
    const {penalty, ...does} = spec.does;
    const data = {
        name: `${spec.label} (${effect.parent.name})`, color: spec.color, visibility: CONST.REGION_VISIBILITY.ALWAYS, highlightMode: "coverage",
        flags: {sagaedition: {areaOf: effect.uuid, look: spec.look}},
        behaviors: [{type: "hazard", name: spec.label, system: does, flags: {sagaedition: {cloud: spec.label, img: effect.img, ...(penalty ? {penalty} : {})}}}]
    };
    if (spec.aura) {
        const token = scene.tokens.get(place.token);
        if (token) await getDocumentClass("Region").createTokenEmanation(token, spec.aura * scene.grid.distance, {...data, hidden: token.hidden});
        return;
    }
    const size = (spec.squares ?? 0) * scene.grid.size;
    await scene.createEmbeddedDocuments("Region", [{
        ...data, levels: [place.level],
        shapes: [size ? {type: "rectangle", x: place.x, y: place.y, width: size, height: size} : {type: "circle", x: place.x, y: place.y, radius: place.radius}],
        // Smoke doesn't go through walls.
        restriction: {enabled: !size, type: "move"}
    }]);
}

async function clear(uuids) {
    for (const region of regions().filter(r => uuids.has(r.flags.sagaedition.areaOf))) await region.delete();
    const everybody = new Set([...game.actors, ...game.scenes.contents.flatMap(s => s.tokens.contents).filter(t => !t.actorLink).map(t => t.actor)]);
    for (const actor of everybody) {
        const ids = (actor?.effects ?? []).filter(e => uuids.has(e.flags?.sagaedition?.weakenedBy)).map(e => e.id);
        if (ids.length) await actor.deleteEmbeddedDocuments("ActiveEffect", ids);
    }
}

/** Areas whose effect is gone, for example because the token was deleted or no GM was there to see it end. */
async function tidy() {
    if (!isMine()) return;
    const gone = new Set(regions().map(region => region.flags.sagaedition.areaOf).filter(uuid => !fromUuidSync(uuid, {strict: false})));
    if (gone.size) await clear(gone);
}

/** A grenade that leaves a cloud: read from its card, which says where it went off. */
async function cloudFromCard(message) {
    const context = message.flags?.sagaedition?.context;
    // A reroll of the same throw makes a new card.
    if (context?.type !== "attack-roll" || context.before) return;
    const blasts = context.ranges?.flatMap(range => range.blasts ?? []) ?? [];
    const item = fromUuidSync(context.itemUuid ?? "", {strict: false});
    const spec = blasts.length ? cloudOf(context.title) ?? cloudOf(item?.name) : null;
    const actor = fromUuidSync(context.actorUuid, {strict: false});
    const scene = game.scenes.get(message.speaker.scene) ?? canvas.scene;
    if (!spec || !actor || !scene) return;
    // Once the dice have been seen and the grenade has landed
    if (game.dice3d && message.rolls.length) await game.dice3d.waitFor3DAnimationByMessageID(message.id);
    if (game.modules.get("sequencer")?.active) await new Promise(resolve => setTimeout(resolve, 1000));
    const level = scene.tokens.get(message.speaker.token)?.level ?? scene.levels.contents[0]?.id;
    const {counts, ...time} = timing(actor, spec.rounds ? {rounds: spec.rounds} : {ending: spec.ending});
    await actor.createEmbeddedDocuments("ActiveEffect", blasts.map(({x, y, radius}) => ({
        ...time, name: `${spec.label} on the map`, img: context.img,
        description: "<p>This cloud stays on the map until its time is up. Remove this to take it away earlier.</p>",
        // It is about a place, not about whoever threw it, so it only shows in the panel next to the sidebar.
        showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.NEVER,
        flags: {sagaedition: {ongoing: context.itemUuid, ...(counts ? {counts} : {}), area: {cloud: spec.label === "Gas" ? "gas grenade" : "smoke grenade", place: {scene: scene.id, level, x, y, radius}}}}
    })));
}

/* -------------------------------------------- */

/** Let the player put a square area on the map. @return {Promise<object|null>} where, or null when they changed their mind */
export async function placeSquare(token, squares, {name, color}) {
    const grid = canvas.grid.size;
    const layer = canvas.activeLayer;
    ui.notifications.info(`Click where ${name} should be.`);
    try {
        const region = await canvas.regions.placeRegion({
            name, color, visibility: CONST.REGION_VISIBILITY.ALWAYS, levels: [token.level],
            shapes: [{type: "rectangle", x: 0, y: 0, width: squares * grid, height: squares * grid}]
        }, {create: false, allowRotation: false});
        if (!region) return null;
        const {x, y} = region.bounds;
        return {scene: canvas.scene.id, level: token.level, x: Math.round(x / grid) * grid, y: Math.round(y / grid) * grid};
    } finally {
        layer?.activate();
    }
}

const report = promise => promise.catch(error => console.error("SWSE | could not change an area on the map", error));

/** One after the other, so that two things ending together don't both take away the same area. */
let work = Promise.resolve();
const inTurn = job => work = report(work.then(job));

export function registerAreas() {
    CONFIG.RegionBehavior.dataModels.hazard = createHazardBehavior();
    CONFIG.RegionBehavior.typeIcons.hazard = "fa-solid fa-smog";
    Hooks.on("createActiveEffect", effect => {
        if (isMine() && areaFlag(effect)?.place && effect.parent instanceof Actor) inTurn(() => build(effect));
    });
    Hooks.on("deleteActiveEffect", effect => {
        if (isMine() && areaFlag(effect)) inTurn(() => clear(new Set([effect.uuid])));
    });
    Hooks.on("createChatMessage", message => {
        if (isMine()) report(cloudFromCard(message));
    });
    for (const hook of ["deleteToken", "deleteActor", "canvasReady"]) Hooks.on(hook, () => inTurn(tidy));
    // Nobody counts the rounds any more.
    Hooks.on("deleteCombat", combat => {
        if (!isMine()) return;
        const over = [...new Set(regions().map(region => fromUuidSync(region.flags.sagaedition.areaOf, {strict: false})).filter(e => e?.start?.combat === combat.id || e?.start?.combat?.id === combat.id))];
        report(Promise.all(over.map(effect => effect.delete())));
    });
}
