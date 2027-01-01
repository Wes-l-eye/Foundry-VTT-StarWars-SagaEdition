import {SWSEActiveEffect} from "../active-effect/active-effect.mjs";
import {ACTIVE_EFFECT_MODES} from "./constants.mjs";
import {addBlankMode, addBlankModificationEffect} from "./util.mjs";
import {getEffectChanges, toEffectChanges} from "../active-effect/effect-changes.mjs";

export function onChangeControl(event) {
    event.preventDefault();

    const element = event.currentTarget;
    const type = element.dataset.actionType;
    const {changes, updatePath} = getChanges.call(this);
    let update;
    switch (type) {
        case 'add':
            update = {};
            update[updatePath] = changes;
            update[updatePath].push({key: "", mode: ACTIVE_EFFECT_MODES.ADD, value: ""});
            break;
        case 'delete': {
            const index = parseInt(element.dataset.index);
            update = {};
            update[updatePath] = [];
            for (let i = 0; i < changes.length; i++) {
                if (index !== i) update[updatePath].push(changes[i]);
            }
            break;
        }
        default:
            return;
    }
    if (this.document instanceof SWSEActiveEffect) {
        // v14 effect changes live on system.changes with string types.
        update[updatePath] = toEffectChanges(update[updatePath]);
    }
    this.document.safeUpdate(update);
}

export function _onLinkControl(event) {
    event.preventDefault();

    const element = event.currentTarget;
    const type = element.dataset.actionType;
    if ('delete' === type) {
        this.document.deleteReciprocalLinks(element.dataset.name);
    }
}

export function onEffectControl(event) {
    event.stopPropagation();
    const element = event.currentTarget;
    let effectId = element.dataset.effectId;
    // Prefer the full UUID (resolves effects on items as well as the actor); fall back to the local
    // effect id for actor-owned effects. The UUID is carried on the row (`data-uuid`).
    const effectUuid = element.dataset.effectUuid
        || element.dataset.uuid
        || element.closest("[data-uuid]")?.dataset.uuid;

    let doc;
    let parentDoc;
    if (effectUuid) {
        doc = fromUuidSync(effectUuid);
        const toks = effectUuid.split(".");
        effectId = toks[toks.length - 1];
        parentDoc = doc?.parent;
    } else {
        parentDoc = this.document;
        doc = this.document.effects.get(effectId);
    }

    switch (element.dataset.type) {
        case 'view':
            doc.sheet.render(true);
            break;
        case 'delete':
            parentDoc.deleteEmbeddedDocuments("ActiveEffect", [effectId]);
            break;
        case 'disable':
            doc.disable(!event.currentTarget.checked);
            break;
        case "add-modification":
            addBlankModificationEffect.call(parentDoc);
            break;
        case "add-mode":
            addBlankMode.call(parentDoc);
            break;
    }
}

export function _adjustPropertyBySpan(event) {
    event.preventDefault();
    const el = event.currentTarget;

    const value = el.tagName.toUpperCase() === "INPUT" ? el.value : el.innerText;
    const name = el.dataset.name || el.getAttribute("name");

    if (name) {
        const data = {};
        data[name] = value;
        this.document.safeUpdate(data);
    }

    // ApplicationV2 has no _onSubmit: the update above is the write, and the sheet re-renders from it.
}

export function onSpanTextInput(event, callback = null, type) {
    const el = event.currentTarget;
    const parent = el.parentElement;

    const newEl = document.createElement(`INPUT`);
    newEl.type = type;
    if (el.dataset) {
        for (let attr of Object.keys(el.dataset)) {
            newEl.dataset[attr] = el.dataset[attr];
        }
    }

    let prevValue = el.innerText;
    if (el.classList.contains("placeholder")) prevValue = "";
    newEl.value = el.dataset.editableValue || prevValue;

    const forbiddenClasses = ["placeholder", "direct", "allow-relative"];
    for (let cls of el.classList) {
        if (!forbiddenClasses.includes(cls)) newEl.classList.add(cls);
    }

    parent.replaceChild(newEl, el);
    let changed = false;
    let hasRun = false;
    if (callback) {
        newEl.addEventListener("change", (...args) => {
            if (hasRun) return;
            hasRun = true;
            changed = true;
            if (newEl.value === prevValue) this.render();
            else callback.call(this, ...args);
        });
        newEl.addEventListener("keyup", (...args) => {
            const ev = args[0];
            if (['Enter', 'NumpadEnter'].includes(ev.code)) {
                if (hasRun) return;
                hasRun = true;
                changed = true;
                if (newEl.value === prevValue) this.render();
                else callback.call(this, ...args);
            }
        });
    }

    newEl.focus();
    newEl.select();
}

/**
 * Flip a stored collapse toggle. Bind this to `.toggle[data-toggle-id]`, never to a bare `.toggle`: the edit button
 * inside a core `<prose-mirror toggled>` also has the class `toggle`, and updating the document from its click
 * re-renders the sheet and destroys the editor that was just opened.
 */
export function onToggle(event) {
    event.stopPropagation();
    const target = event.currentTarget;
    const toggleId = target.dataset.toggleId;
    const {system, updatePath} = getSystem.call(this);
    const toggles = system.toggles || {};
    const data = {};
    data[`${updatePath}.toggles.${toggleId}`] = !(toggles[toggleId] || false);
    this.document.safeUpdate(data);
}

function getChanges() {
    if (this.document instanceof SWSEActiveEffect) {
        return {changes: getEffectChanges(this.document), updatePath: 'system.changes'};
    }
    return {changes: this.document.system.changes || [], updatePath: 'system.changes'};
}

function getSystem() {
    if (this.document instanceof SWSEActiveEffect) {
        return {system: this.document.flags.sagaedition, updatePath: 'flags.sagaedition'};
    }
    return {system: this.document.system, updatePath: 'system'};
}

function getRoot(path = "") {
    if (this.document instanceof SWSEActiveEffect) {
        return {root: this.document, updatePath: ''};
    }
    return {root: this.document.system, updatePath: ""};
}

export function changeText(event) {
    const {updatePath} = getRoot.call(this);
    const target = event.target;
    const name = target.name || target.dataset.name;
    if (!name) return;
    const update = {};
    update[`${updatePath}${name}`] = target.value;
    this.document.safeUpdate(update);
}

export function changeSelect(event) {
    const {updatePath} = getRoot.call(this);
    const target = event.target;
    const name = target.name || target.dataset.name;
    if (!name) return;
    const update = {};
    update[`${updatePath}${name}`] = target.value;
    this.document.safeUpdate(update);
}

export function uniqueSelection(selects) {
    const selectedValues = [];
    for (const select of selects) {
        if (!select.value || select.value === "--") continue;
        selectedValues.push(select.value);
    }
    for (const select of selects) {
        for (const option of select.options) {
            option.disabled = select.value !== option.value && selectedValues.includes(option.value);
        }
    }
}

export function initializeUniqueSelection(selects) {
    const selected = [];
    for (const select of selects) {
        for (const o of select.options) {
            if (!selected.includes(o.value)) {
                o.selected = true;
                break;
            }
        }
        selected.push(select.value);
    }
    uniqueSelection(selects);
}

export function changeCheckbox(event) {
    const target = event.target;
    const name = target.name || target.dataset.name;
    if (!name) return;
    const {updatePath} = getRoot.call(this, name);
    const type = target.dataset.type;
    const checked = type === "inverse" ? !target.checked : target.checked;
    const update = {};
    update[`${updatePath}${name}`] = checked;
    this.document.safeUpdate(update);
}

export function changeRadio(event) {
    const target = event.target;
    const name = target.name || target.dataset.name;
    if (!name) return;
    const {updatePath} = getRoot.call(this, name);
    const update = {};
    update[`${updatePath}${name}`] = target.value;
    this.document.safeUpdate(update);
}

/**
 * Turn submitted change rows (an index-keyed object) into the array that is stored, keeping any stored fields that have
 * no input.
 * @param data {object} expanded form data, changed in place
 * @param document {Document} the item or actor being edited
 */
export function changeRowsToArray(data, document) {
    const submitted = data?.system?.changes;
    if (!submitted || Array.isArray(submitted) || typeof submitted !== "object") return;
    const stored = Object.values(document._source.system?.changes ?? {});
    data.system.changes = Object.entries(submitted)
        .sort(([a], [b]) => Number(a) - Number(b))
        .map(([i, change]) => ({...(stored[i] ?? {}), ...change}));
}
