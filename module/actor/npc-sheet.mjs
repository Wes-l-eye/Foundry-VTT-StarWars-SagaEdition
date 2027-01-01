import {SWSEActorSheet} from "./actor-sheet.mjs";
import {isUsable, limitedAbilities} from "../ability-use/ability-use.mjs";
import {enrichForSheet} from "../common/enrich.mjs";
import {isBuiltIn, powerUses, splitAbilities, splitSkills} from "./npc-page.mjs";

/**
 * The short sheet for NPCs: what a GM needs in a fight on one page, next to the sidebar of the character sheet. It
 * uses that sheet's rolls and buttons, and building or changing an NPC is done there.
 */
export class SWSENpcSheet extends SWSEActorSheet {

    static DEFAULT_OPTIONS = {
        classes: ["npc-sheet"],
        position: {width: 720, height: 740}
    };

    static PARTS = {
        npc: {template: "systems/sagaedition/templates/actor/npc-sheet.hbs"}
    };

    constructor(options = {}) {
        super(options);
        this._activeTabGroups = {primary: "main"};
        /** What is folded open, so it stays open when the sheet is drawn again. */
        this._unfolded = new Set();
    }

    /** @override */
    get title() {
        return `NPC: ${this.document.name}`;
    }

    /** @override */
    _configureRenderOptions(options) {
        super._configureRenderOptions(options);
        options.parts = ["npc"];
    }

    /** @override */
    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        const actor = this.actor;
        // Someone who may only have a limited look sees who it is, not what it can do.
        context.limited = !this.document.testUserPermission(game.user, "OBSERVER");
        if (context.limited) return context;
        const limits = new Map(limitedAbilities(actor).map(a => [a.id, a]));
        const abilities = actor.items.filter(i => ["feat", "talent", "trait"].includes(i.type) && !i.system.hidden
            && !(i.type === "trait" && (isBuiltIn(i.finalName ?? i.name) || i.name === actor.species?.name))).map(i => ({
            id: i.id, name: i.finalName ?? i.name, img: i.img, usable: isUsable(actor, i),
            count: limits.get(i.id)?.count, per: limits.get(i.id)?.per, used: limits.get(i.id)?.used
        }));
        const powers = (actor.powers ?? []).map(i => ({id: i.id, name: i.finalName ?? i.name, img: i.img, power: true,
            uses: i.system.uses, ...powerUses(i.system.quantity, i.system.uses)}));
        context.npc = {
            ...splitAbilities(abilities),
            skills: splitSkills(actor.system.skills),
            powers,
            hasForce: [actor.powers, actor.secrets, actor.techniques, actor.regimens].some(list => list?.length),
            size: actor.size?.name ?? actor.size
        };
        return context;
    }

    /** @override */
    _onRender(context, options) {
        super._onRender(context, options);
        const html = this.element;
        html.querySelector('[data-npc="full-sheet"]')?.addEventListener("click", () => this.openFullSheet());
        html.querySelectorAll("details[data-fold]").forEach(el => {
            el.addEventListener("toggle", () => this._onFold(el));
            if (this._unfolded.has(el.dataset.fold)) el.open = true;
        });
    }

    /** Text is only worked out when somebody wants to read it. */
    async _onFold(el) {
        const {fold} = el.dataset;
        if (el.open) this._unfolded.add(fold);
        else this._unfolded.delete(fold);
        const text = el.querySelector(".npc-text");
        if (!el.open || !text || text.dataset.filled) return;
        text.dataset.filled = "true";
        const item = this.actor.items.get(fold);
        text.innerHTML = await enrichForSheet(item?.system.description, item) || "<p>No description.</p>";
        // The effect first: which book it is from is on the item itself.
        for (const p of text.querySelectorAll(":scope > p")) {
            if (/^\s*(Reference Book|See also):/i.test(p.textContent)) p.remove();
        }
    }

    /** The character sheet of this NPC, in place of this one. */
    async openFullSheet() {
        const open = Object.values(this.actor.apps).find(app => app.constructor === SWSEActorSheet);
        const sheet = open ?? new SWSEActorSheet({document: this.document});
        await sheet.render({force: true});
        sheet.bringToFront();
        await this.close();
    }
}
