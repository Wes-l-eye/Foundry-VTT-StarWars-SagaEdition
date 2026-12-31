import {painted} from "../../common/painted-icons.mjs";
import {vehicleIcon} from "../../item/icon-rules.mjs";

const NOBODY = /^\/?icons\/svg\/mystery-man\.svg$/;

/** Vehicles without a picture show the painted icon for their kind, on the sheet and on new tokens. */
export function pictureVehicle(source) {
    if (!["vehicle", "npc-vehicle"].includes(source?.type) || !source.name) return;
    const image = painted(vehicleIcon(source.name));
    if (NOBODY.test(source.img)) source.img = image;
    const texture = source.prototypeToken?.texture;
    if (NOBODY.test(texture?.src)) texture.src = image;
}
