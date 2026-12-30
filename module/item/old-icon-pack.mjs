import {fromOldPack} from "./item-image.mjs";

/**
 * The icon pack module is part of the system now. Items find their pictures by themselves when they load; this covers
 * the places that keep a copy of one, so that nothing breaks when the module is removed.
 */
export async function replaceOldPackImages() {
    if (!game.user.isActiveGM) return;
    const updates = documents => documents
        .map(({_id, img}) => ({_id, img: fromOldPack(img), old: img}))
        .filter(({img, old}) => img !== old)
        .map(({_id, img}) => ({_id, img}));

    const macros = updates(game.macros.contents);
    if (macros.length) await Macro.implementation.updateDocuments(macros);

    for (const pack of game.packs) {
        if (pack.documentName !== "Item" || pack.metadata.packageType !== "world" || pack.locked) continue;
        const items = updates([...pack.index]);
        // The loaded items already show the new picture, so without diff:false nothing would be saved.
        if (items.length) await Item.implementation.updateDocuments(items, {pack: pack.collection, diff: false});
    }
}

/** Cards that are already in the chat log. */
export function replaceOldPackImagesIn(html) {
    for (const image of html.querySelectorAll('img[src*="modules/swse-icon-pack/art/"]')) {
        image.setAttribute("src", fromOldPack(image.getAttribute("src")));
    }
}
