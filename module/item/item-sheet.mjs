import {getParentByHTMLClass, onCollapseToggle, toChat, toNumber} from "../common/util.mjs";
import {ACTIVE_EFFECT_MODES} from "../common/constants.mjs";
import {changeModeChoices} from "../active-effect/effect-changes.mjs";
import {enrichForSheet} from "../common/enrich.mjs";
import {
    _adjustPropertyBySpan,
    onChangeControl,
    onEffectControl,
    onSpanTextInput,
    onToggle
} from "../common/listeners.mjs";
import {onAmmunition} from "./ammunition/ammunitionDelegate.mjs";


export class SWSEItemSheet extends foundry.applications.api.HandlebarsApplicationMixin(foundry.applications.sheets.ItemSheetV2) {

    constructor(options = {}) {
        super(options);
        this._pendingUpdates = {};
        // Persists active tab across re-renders
        this._activeTabGroups = { primary: "summary", levels: "1" };
    }

    static DEFAULT_OPTIONS = {
        classes: ["swse", "sheet", "item"],
        position: { width: 520, height: 480 },
        window: { resizable: true },
        form: {
            submitOnChange: true,
            closeOnSubmit: false
        }
    };

    static PARTS = {
        main: {
            template: "systems/swse/templates/item/item-sheet.hbs"
        }
    };

    /** @override */
    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        context.item = this.item;
        context.cssClass = this.isEditable ? "editable" : "locked";
        context.editable = this.isEditable;
        context.enriched = {description: await enrichForSheet(this.item._source.system?.description, this.item)};
        context.options = this.options;
        context.modes = changeModeChoices();
        return context;
    }

    /**
     * Change rows submit as `system.changes.<n>.<field>`, which expands to an index-keyed object. Save it as the array
     * the rest of the system expects, keeping any stored fields that have no input.
     * @override
     */
    _processFormData(event, form, formData) {
        const data = super._processFormData(event, form, formData);
        const submitted = data?.system?.changes;
        if (submitted && !Array.isArray(submitted) && typeof submitted === "object") {
            const stored = Object.values(this.item._source.system?.changes ?? {});
            data.system.changes = Object.entries(submitted)
                .sort(([a], [b]) => Number(a) - Number(b))
                .map(([i, change]) => ({...(stored[i] ?? {}), ...change}));
        }
        return data;
    }

    /** @override */
    _onRender(context, options) {
        super._onRender(context, options);
        const html = this.element;

        // Tab navigation — primary sheet tabs and level sub-tabs
        this._activateTabGroup(html, ".sheet-tabs", ".sheet-body > .tab", "primary");
        this._activateTabGroup(html, ".level-tabs", ".level-body .tab", "levels");

        html.querySelector('[data-action="to-chat"]')
            ?.addEventListener("click", this._onToChat.bind(this));
        html.querySelectorAll(".collapse-toggle")
            .forEach(el => el.addEventListener("click", ev => onCollapseToggle(ev)));

        if (!this.isEditable) return;

        html.querySelectorAll(".toggle[data-toggle-id]")
            .forEach(el => el.addEventListener("click", onToggle.bind(this)));
        html.querySelectorAll(".app.sheet.item")
            .forEach(el => el.addEventListener("drop", ev => this._onDrop(ev)));

        // Drag-start on draggable effect rows
        html.querySelectorAll("li.draggable").forEach(li => {
            if (li.classList.contains("inventory-header")) return;
            li.setAttribute("draggable", true);
            li.addEventListener("dragstart", ev => this._onDragStart(ev), false);
        });

        html.querySelectorAll('[data-action="item-warning"]')
            .forEach(el => el.addEventListener("click", async e => this.item.resolveWarning(e)));

        if (this.item.actor) {
            html.querySelectorAll('[data-action="view"]')
                .forEach(el => el.addEventListener("click",
                    this.item.actor.sheet._onItemEdit.bind(this.item.actor.sheet)));
            html.querySelectorAll(".item-delete")
                .forEach(el => el.addEventListener("click", ev => {
                    const li = ev.currentTarget.closest(".item");
                    const ownedItem = this.item.actor.items.get(li.dataset.itemId);
                    this.item.revokeOwnership(ownedItem);
                }));
        }

        html.querySelectorAll('[data-action="class-control"]')
            .forEach(el => el.addEventListener("click", this._onClassControl.bind(this)));
        html.querySelectorAll('[data-action="provided-item-control"]')
            .forEach(el => el.addEventListener("click", this._onProvidedItemControl.bind(this)));
        html.querySelectorAll('[data-action="prerequisite-control"]')
            .forEach(el => el.addEventListener("click", this._onPrerequisiteControl.bind(this)));
        html.querySelectorAll('[data-action="modifier-control"]')
            .forEach(el => el.addEventListener("click", this._onModifierControl.bind(this)));
        html.querySelectorAll('[data-action="effect-control"]')
            .forEach(el => el.addEventListener("click", onEffectControl.bind(this)));
        html.querySelectorAll('[data-action|="ammunition"]')
            .forEach(el => el.addEventListener("click", onAmmunition.bind(this)));

        html.querySelectorAll(".value-plus").forEach(el =>
            el.addEventListener("click", ev => {
                const name = ev.currentTarget.name;
                const current = foundry.utils.getProperty(this.item, name);
                const highAttr = ev.currentTarget.dataset.high;
                const value = current + 1;
                const update = {};
                foundry.utils.setProperty(update, name,
                    highAttr !== undefined ? Math.min(value, Number(highAttr)) : value);
                this.item.safeUpdate(update);
            }));

        html.querySelectorAll(".value-minus").forEach(el =>
            el.addEventListener("click", ev => {
                const name = ev.currentTarget.name;
                const current = foundry.utils.getProperty(this.item, name);
                const lowAttr = ev.currentTarget.dataset.low;
                const value = current - 1;
                const update = {};
                foundry.utils.setProperty(update, name,
                    lowAttr !== undefined ? Math.max(value, Number(lowAttr)) : value);
                this.item.safeUpdate(update);
            }));

        html.querySelectorAll("[data-action=direct-field]")
            .forEach(el => el.addEventListener("click", ev =>
                onSpanTextInput.call(this, ev, _adjustPropertyBySpan.bind(this), "text")));

        html.querySelectorAll('[data-action="change-control"]')
            .forEach(el => el.addEventListener("click", onChangeControl.bind(this)));
    }

    /**
     * Activate a tab group: bind click handlers on nav links and show the correct content panel.
     * State is persisted in this._activeTabGroups[groupKey] across re-renders.
     */
    _activateTabGroup(root, navSelector, contentSelector, groupKey) {
        const nav = root.querySelector(navSelector);
        if (!nav) return;
        const links = nav.querySelectorAll("[data-tab]");
        const contents = root.querySelectorAll(contentSelector);
        const initial = this._activeTabGroups[groupKey] ?? links[0]?.dataset.tab;

        const activate = (tabId) => {
            this._activeTabGroups[groupKey] = tabId;
            links.forEach(l => l.classList.toggle("active", l.dataset.tab === tabId));
            contents.forEach(c => c.classList.toggle("active", c.dataset.tab === tabId));
        };

        links.forEach(link =>
            link.addEventListener("click", ev => activate(ev.currentTarget.dataset.tab)));

        activate(initial);
    }

    /* -------------------------------------------- */
    /*  Event Handlers                               */
    /* -------------------------------------------- */

    _onToChat(event) {
        event.preventDefault();
        const a = event.currentTarget;
        const itemId = a.dataset.actionItem;
        const actorId = a.dataset.actorId;
        const actionCompendium = a.dataset.actionCompendium;

        let item;
        if (actorId) {
            item = game.actors.get(actorId)?.items.find(i => i._id === itemId);
        } else if (actionCompendium) {
            item = game.packs.find(p => p.collection === actionCompendium)?.get(itemId);
        } else {
            item = game.items.get(itemId);
        }

        const content = item.description || item.system?.description;
        toChat(content, this.item.parent, item.name);
    }

    /** @override */
    _canDragStart(selector) { return true; }

    /** @override */
    _canDragDrop(selector) { return true; }

    /** @override */
    _onDragStart(event) {
        const dragData = {};
        const li = event.currentTarget;
        dragData.itemId = this.item.id;

        const owner = this.item.actor;
        if (owner) {
            dragData.owner = owner;
            dragData.actorId = owner.id;
            dragData.sceneId = owner.isToken ? canvas.scene?.id : null;
            dragData.tokenId = owner.isToken ? this.item.actor.token.id : null;
        }

        if (li.dataset.itemId) {
            dragData.modId = li.dataset.itemId;
            dragData.type = "Item";
        }
        if (li.dataset.effectId) {
            dragData.effectId = li.dataset.effectId;
            dragData.effectUuid = li.dataset.uuid;
            dragData.type = "ActiveEffect";
        }

        event.dataTransfer.setData("text/plain", JSON.stringify(dragData));
    }

    /** @override */
    async _onDrop(event) {
        if (!this.item.canUserModify(game.user, 'update')) return false;
        let droppedItem;
        try {
            droppedItem = JSON.parse(event.dataTransfer.getData("text/plain"));
        } catch (err) {
            console.error(`Parsing error: ${event.dataTransfer.getData("text/plain")}`);
            return false;
        }
        const effect = getParentByHTMLClass(event, "effect");
        if (effect) droppedItem.targetEffectUuid = effect.dataset.uuid;
        await this.item.handleDroppedItem(droppedItem);
    }

    /* -------------------------------------------- */
    /*  Item Attachment Helpers                      */
    /* -------------------------------------------- */

    _canAttach(application) {
        if (!application) return true;
        application = (application + "").trim();

        const hasParens = this.hasParens(application);
        if (hasParens) return this._canAttach(hasParens[1]);

        const ors = this._findZeroDepth(application, " OR ");
        if (ors.length > 0) {
            for (const or of ors) {
                for (let i = or.start; i < or.end; i++) {
                    application = application.substring(0, i) + 'X' + application.substring(i + 1);
                }
            }
            return application.split("XXXX").some(tok => this._canAttach(tok));
        }

        const ands = this._findZeroDepth(application, " AND ");
        if (ands.length > 0) {
            for (const and of ands) {
                for (let i = and.start; i < and.end; i++) {
                    application = application.substring(0, i) + 'X' + application.substring(i + 1);
                }
            }
            return application.split("XXXXX").every(tok => this._canAttach(tok));
        }

        if (application === 'WEAPON') return this.item.type === 'weapon';
        if (application === 'ARMOR') return this.item.type === 'armor';
        if (application === 'ION') return this.item.system.weapon.type === 'Energy (Ion)';
        if (application === 'STUN') return this.item.system.weapon.stun?.isAvailable;
        return false;
    }

    hasParens(application) {
        if (!application.startsWith("(")) return false;
        let depth = 0;
        for (let i = 0; i < application.length; i++) {
            const char = application.charAt(i);
            if (char === '(') depth++;
            else if (char === ')') depth--;
            if (depth === 0) return application.length - 1 === i;
        }
        return false;
    }

    _findZeroDepth(term, search) {
        const found = [];
        let depth = 0;
        for (let i = 0; i < term.length; i++) {
            const char = term.charAt(i);
            if (char === '(') depth++;
            else if (char === ')') depth--;
            else if (term.substring(i).startsWith(search) && depth === 0) {
                found.push({ start: i, end: i + search.length });
            }
        }
        return found;
    }

    /* -------------------------------------------- */
    /*  Item Data Control Dialogs                    */
    /* -------------------------------------------- */

    createItemAttribute(attributeId, level, modeId) {
        const content = `<label>Key:<input id="key"></label><br/>
                         <label>Value:<input id="value"></label>`;
        foundry.applications.api.DialogV2.prompt({
            window: {title: "New Attribute"},
            content,
            ok: {label: "Confirm", callback: (event, button, dialog) => {
                const html = dialog.element;
                const key = html.querySelector("#key").value;
                const value = html.querySelector("#value").value;

                let updateData = {};
                let data = updateData;
                if (level) {
                    updateData.levels = {};
                    updateData.levels[level] = { data: {} };
                    data = updateData.levels[level].data;
                }

                if (modeId !== undefined) {
                    for (const tok of `${modeId}`.split(".")) {
                        data.modes = {};
                        data.modes[tok] = {};
                        data = data.modes[tok];
                    }
                }

                data.attributes = {};
                data.attributes[attributeId] = { key, value };
                this.item.updateData(updateData);
            }}
        });
    }

    createItemMode(modeId, level, parentModeId) {
        const content = `<label>Name:</label><input id="name">
                         <label>Group:</label><input id="group">`;
        foundry.applications.api.DialogV2.prompt({
            window: {title: "New Mode"},
            content,
            ok: {label: "Confirm", callback: (event, button, dialog) => {
                const html = dialog.element;
                const name = html.querySelector("#name").value;
                const group = html.querySelector("#group").value;

                let updateData = {};
                let data = updateData;
                if (level) {
                    updateData.levels = {};
                    updateData.levels[level] = {};
                    data = updateData.levels[level];
                }

                if (parentModeId !== undefined) {
                    for (const tok of `${parentModeId}`.split(".")) {
                        data.modes = {};
                        data.modes[tok] = {};
                        data = data.modes[tok];
                    }
                }

                data.modes = {};
                data.modes[modeId] = { name, group, attributes: {} };
                this.item.updateData(updateData);
            }}
        });
    }

    /* -------------------------------------------- */
    /*  Sheet Control Handlers                       */
    /* -------------------------------------------- */

    _onPrerequisiteControl(event) {
        const element = event.currentTarget;
        const path = element.dataset.path;

        let system = this.item.system || this.item._source.system;
        for (const tok of path.substring(5).split(".")) {
            if (system[tok]) system = system[tok];
        }

        const updateData = {};
        switch (element.dataset.type) {
            case 'remove-this-prerequisite':
                updateData[path] = null;
                break;
            case 'add-child-prerequisite': {
                const maxKey = (Math.max(...Object.keys(system).map(k => toNumber(k))) || 0) + 1;
                let selectedKey = maxKey;
                for (let i = 0; i <= maxKey; i++) {
                    if (system[i] === undefined || system[i] === null) selectedKey = i;
                }
                updateData[path.endsWith("child") ? path : `${path}.${selectedKey}`] = {};
                break;
            }
        }
        this.item.safeUpdate(updateData);
    }

    _onModifierControl(event) {
        const element = event.currentTarget;
        const path = element.dataset.path;

        let system = this.item.system || this.item._source.system;
        for (const tok of path.substring(5).split(".")) {
            if (system[tok]) system = system[tok];
        }

        const updateData = {};
        switch (element.dataset.type) {
            case 'remove-this-modifier':
                updateData[path] = null;
                break;
            case 'add-modifier': {
                const maxKey = (Math.max(...Object.keys(system).map(k => toNumber(k))) || 0) + 1;
                let selectedKey = maxKey;
                for (let i = 0; i <= maxKey; i++) {
                    if (system[i] === undefined || system[i] === null) selectedKey = i;
                }
                updateData[path.endsWith("child") ? path : `${path}.${selectedKey}`] = {};
                break;
            }
        }
        this.item.safeUpdate(updateData);
    }

    _onClassControl(event) {
        const element = event.currentTarget;
        const highestLevel = this.item.levels
            .map(c => c.flags.swse.level)
            .reduce((a, b) => Math.max(a, b), 0);
        switch (element.dataset.type) {
            case "add-level":
                this.item.addClassLevel(highestLevel + 1);
                break;
            case "remove-level":
                this.item.removeClassLevel(highestLevel);
                break;
        }
    }

    _onProvidedItemControl(event) {
        const element = event.currentTarget;
        const system = this.item.system || this.item._source.system;
        const entityId = element.dataset.entityId;
        const updateData = {};
        switch (element.dataset.type) {
            case "delete-item":
                if (Array.isArray(system.providedItems)) {
                    system.providedItems.forEach((item, i) =>
                        (updateData[`system.providedItems.${i}`] = item));
                }
                updateData[`system.providedItems.${entityId}`] = null;
                break;
            case "add-item": {
                const items = (Array.isArray(system.providedItems)
                    ? system.providedItems
                    : Object.values(system.providedItems || {})) || [];
                items.push({ name: "", type: "trait" });
                updateData["system.providedItems"] = items;
                break;
            }
        }
        this.item.safeUpdate(updateData);
    }
}
