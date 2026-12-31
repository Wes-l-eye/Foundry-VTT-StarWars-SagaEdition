import {sizeArray} from "../common/constants.mjs";

/** What sizes below Medium take off grapple checks. */
export const SMALL_GRAPPLE_PENALTY = {Small: -5, Tiny: -10, Diminutive: -15, Fine: -20};

/**
 * Ships of frigate size and larger have trouble hitting anything smaller than Colossal, except with point-defense weapons.
 * @param attacker {string|undefined} size of the ship that shoots
 * @param target {string|undefined} no size known: no penalty
 */
export function capitalShipPenalty({attacker, target, pointDefense = false}) {
    const colossal = sizeArray.indexOf("Colossal");
    if (pointDefense || !target || sizeArray.indexOf(attacker) <= colossal) return 0;
    return sizeArray.indexOf(target) < colossal ? -20 : 0;
}

export function isOversized(actorSize, itemSize) {
    return compareSizes(actorSize, itemSize) > 1;
}

/**
 *
 * @param size1
 * @param size2
 * @returns {number}
 */
export function compareSizes(size1, size2) {
    if (size1?.name) {
        size1 = size1.name
    }
    if (size2?.name) {
        size2 = size2.name
    }

    return sizeArray.indexOf(size2) - sizeArray.indexOf(size1);
}

/**
 *
 * @param size {string|{name:string}}
 * @param modifier {number}
 * @returns {string}
 */
export function changeSize(size, modifier) {
    if (size?.name) {
        size = size.name
    }

    let index = sizeArray.indexOf(size) + modifier;

    if(index<0){
        index=0;
    }
    if(index>=sizeArray.length){
        index=sizeArray.length-1;
    }
    return sizeArray[index];
}
//TODO idk why this is here and not part of item.  i'll look at it later
export function getSize(actor) {
    if(actor.items) {
        for (let item of actor.items || []) {
            if (sizeArray.includes(item.name)) {
                return item.name;
            }
        }
    } else if(actor.stripping){
        let strippings = Object.values(actor.stripping).filter(stripping => stripping.enabled && stripping.value).map(stripping => stripping.label)

        if(strippings.includes("Make Weapon Colossal")){
            return "Colossal";
        }
        if(strippings.includes("Make Weapon Gargantuan")){
            return "Gargantuan";
        }
        if(strippings.includes("Make Weapon Huge")){
            return "Huge";
        }
        if(strippings.includes("Make Weapon Large")){
            return "Large";
        }
        if(strippings.includes("Make Weapon Medium")){
            return "Medium";
        }
        if(strippings.includes("Make Weapon Small")){
            return "Small";
        }
        if(strippings.includes("Make Weapon Tiny")){
            return "Tiny";
        }
    }
    // No size trait: something else may still set the size, such as a species.
    if (fallbackSize(actor)) return actor.size?.name ?? fallbackSize(actor);
    return actor.system.size
}

/**
 * The size of a character without a size trait: the size written down for it, else Medium. Undefined for anything else.
 * "Fine" does not count as written down: earlier versions filled it in when the size was not known.
 * @param actor {SWSEActor}
 * @returns {string|undefined}
 */
export function fallbackSize(actor) {
    if (!["character", "npc"].includes(actor?.type)) return undefined;
    const written = actor.system?.size;
    if (!sizeArray.includes(written) || written === "Fine") return "Medium";
    // The size written down for a squad is that of the whole squad, and its trait adds to that of a member.
    const squad = [...(actor.items ?? [])].some(item => item.type === "trait" && item.name === "Squad");
    return squad ? changeSize(written, -1) : written;
}

/** An actor's size, or undefined when nothing says so: the calculated size is then Fine, the smallest there is. */
export function knownSize(actor) {
    const named = actor && getSize(actor);
    if (!named) return undefined;
    return actor.size?.sizeIndex ? actor.size.name : named;
}

export function getGridSizeFromSize(size) {
    switch (size) {
        case "Medium":
            return 1;
        case "Large":
            return 2;
        case "Huge":
            return 3;
        case "Gargantuan":
            return 4;
        case "Colossal":
            return 6;
    }
}