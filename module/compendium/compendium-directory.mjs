import {SWSECompendiumBrowser} from "./compendium-browser.mjs";

export class SWSECompendiumDirectory extends (foundry.applications.sidebar.tabs.CompendiumDirectory ?? CompendiumDirectory)
{
    // static get defaultOptions() {
    //     return mergeObject(super.defaultOptions, {
    //         template: "systems/sagaedition/templates/compendium/compendium.hbs",
    //     });
    // }
    async render(force=false, options={}) {
        //game.packs.initializeTree();
        return super.render(force, options);
    }

    activateListeners(html) {
        super.activateListeners(html);

        //html.find('[data-action="compendium"]').click(SWSECompendiumDirectory.viewCompendiumItemsByFilter.bind(this));
        //html.find('[data-action="compendium"]').click(SWSECompendiumDirectory.viewCompendiumItemsByFilter.bind(this));
    }
    // NOTE: no _contextMenu override — this directory is ApplicationV2, which builds its context menu
    // via the inherited `_getEntryContextOptions()` / `_createContextMenus()`. The old v1
    // `ContextMenu.create(this, ...)` would throw for a v2 instance.

    static viewCompendiumItemsByFilter(event){
        const element = event.currentTarget;
        const filterString = element.dataset.filter;
        const type = element.dataset.type;
        const pack = element.dataset.pack;
        const actionModifier = element.dataset.actionModifier;

        if(game.settings.get("sagaedition", "enableAdvancedCompendium")) {
            // `this` is the bound actor sheet when launched from a character sheet; pass the actor so
            // the browser can show prerequisite eligibility badges. Falls back to undefined elsewhere.
            const actor = this?.actor;
            new SWSECompendiumBrowser({filterString, type, pack, actionModifier, actor}).render(true);
        } else {
            let found = game.packs.get(pack);

            if(found){
                found.render(true);
                return;
            }

            let packName
            if(pack){
                packName = pack.split(".")[1]
            }
            if(!packName && filterString){
                packName = filterString.split(":")[1].split(/(?=[A-Z])/).join("-").toLowerCase()
            }

            found = game.packs.find(p => p.metadata.name.includes(packName));
            if(found){

                found.render(true);
            } else {
                console.warn("could not find appropriate pack " + packName)
            }
        }
    }
}