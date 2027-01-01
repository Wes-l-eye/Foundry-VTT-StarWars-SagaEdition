import {placeSquare} from "../area/areas.mjs";
import {tokenOf} from "../actor/nearby.mjs";
import {affected, effectData, grant, onlyTarget, resolve, spendForcePoint, startOngoing} from "./grants.mjs";

/** Force powers that go on for a while, after the check that uses them. */

const requestOf = (actor, item, total, spent) => ({actor: actor.uuid, item: item.id, total, spent: !!spent});

/** What the card of a Force power needs for its buttons. */
export function powerContext(actor, item, total, spent) {
    if (!actor || !["character", "npc"].includes(actor.type)) return {request: null, power: null};
    const {spec, lasting} = resolve(actor, item, {total, spent});
    if (!lasting) return {request: null, power: null};
    const alone = spec ? spec.to === "self" : lasting.self;
    return {
        request: requestOf(actor, item, total, spent),
        power: {shown: alone && !spec?.against, against: !!spec?.against, others: !alone && !spec?.area, place: !!spec?.area?.squares, point: !spent && spec?.point ? spec.point : "", spent: !!spent}
    };
}

/** Where the area of a power goes. One that is kept up stays where it is. */
async function placeFor(actor, area, running) {
    const token = tokenOf(actor);
    if (area.aura) return {scene: token.parent.id, token: token.id};
    return running.map(e => e.flags.sagaedition.area?.place).find(place => place?.scene === token.parent.id) ?? placeSquare(token, area.squares, {name: area.label, color: area.color});
}

/** Put a power on whoever it affects. A new roll for the same card replaces what the first one gave. */
export async function usePower(context, {again = false, quiet = false, ask = false} = {}) {
    const {request} = context;
    const actor = fromUuidSync(context.actorUuid);
    const item = context.itemUuid ? fromUuidSync(context.itemUuid) : null;
    if (item?.type !== "forcePower" || !actor?.isOwner) return;
    const running = actor.effects.filter(e => e.flags?.sagaedition?.ongoing === item.uuid);
    if (again && running.length) await actor.deleteEmbeddedDocuments("ActiveEffect", running.map(e => e.id));
    if (!request) return;
    const resolved = resolve(actor, item, request);
    if (!resolved.lasting) return;
    const {spec, lasting} = resolved;
    let full = request;
    if (spec?.against) {
        // The button on the card does it as soon as there is a target.
        const target = onlyTarget(actor, {quiet});
        if (!target) return;
        full = {...request, against: target.uuid};
    }
    // Without a token there is no map to put it on.
    if (spec?.area && tokenOf(actor)) {
        const place = await placeFor(actor, spec.area, ask ? [] : running);
        // The button on the card places it later.
        if (!place) return;
        full = {...full, place};
    }
    if (spec ? spec.to !== "allies" : lasting.self) await startOngoing(actor, effectData(actor, item, full, resolved));
    if (spec && spec.to !== "self") await grant(full, affected(actor, spec));
}

/** @return {Promise<boolean>} whether a Force Point was spent to get more out of the power on this card */
export async function spendOnPower(context) {
    const actor = fromUuidSync(context.actorUuid);
    const item = context.itemUuid ? fromUuidSync(context.itemUuid) : null;
    if (!actor?.isOwner || !item || !context.power?.point) return false;
    if (!await spendForcePoint(actor, item.name)) return false;
    return true;
}
