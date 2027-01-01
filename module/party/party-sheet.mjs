import {conditionsFor, plainSpeed} from "../actor/sheet-data.mjs";
import {catchSecondWind} from "../actor/second-wind.mjs";
import {hasStatus} from "../actor/situation.mjs";
import {getInheritableAttribute} from "../attribute-helper.mjs";
import {resolveWeight} from "../common/util.mjs";
import {signed} from "../roll/roll-parts.mjs";
import {attitudeFor, GEAR_TYPES, progressOf, REPUTATION_LIMIT, skillTable} from "./party-rules.mjs";
import {addToStash, moveCredits, shareCredits, transferItem} from "./stash.mjs";
import {gatherParty, isGathered, releaseParty} from "./party-token.mjs";
import {requestCheck, rollMemberSkill} from "./party-check.mjs";
import {restParty} from "./party-rest.mjs";
import {addHazard, afflictionsOf, attackWith, editAffliction, removeAffliction, toggleAffliction} from "./afflictions.mjs";
import {earnedBy, editEntry, removeEntry, stepBy, toggleHidden} from "./party-log.mjs";

const {HandlebarsApplicationMixin} = foundry.applications.api;
const {ActorSheetV2} = foundry.applications.sheets;
const PATH = "systems/sagaedition/templates/actor/party";
const SENSES = /low-light vision|darkvision|blindsense|blindsight|tremorsense|\bscent\b/i;

export class SWSEPartySheet extends HandlebarsApplicationMixin(ActorSheetV2) {

    static DEFAULT_OPTIONS = {
        classes: ["swse", "sheet", "actor", "party", "themed", "theme-dark"],
        position: {width: 860, height: 720},
        window: {resizable: true},
        form: {submitOnChange: true, closeOnSubmit: false},
        actions: {
            openMember: SWSEPartySheet.#onOpenMember,
            removeMember: SWSEPartySheet.#onRemoveMember,
            secondWind: SWSEPartySheet.#onSecondWind,
            rest() { return restParty(this.actor); },
            gather() { return gatherParty(this.actor); },
            release() { return releaseParty(this.actor); },
            askCheck: SWSEPartySheet.#onAskCheck,
            rollSkill: SWSEPartySheet.#onRollSkill,
            openItem: SWSEPartySheet.#onOpenItem,
            deleteItem: SWSEPartySheet.#onDeleteItem,
            giveItem: SWSEPartySheet.#onGiveItem,
            putCredits() { return moveCredits(this.actor, {give: true}); },
            takeCredits() { return moveCredits(this.actor, {give: false}); },
            shareCredits() { return shareCredits(this.actor); },
            addAffliction: SWSEPartySheet.#onAffliction,
            editAffliction: SWSEPartySheet.#onAffliction,
            removeAffliction: SWSEPartySheet.#onAffliction,
            hideAffliction: SWSEPartySheet.#onAffliction,
            persistAffliction: SWSEPartySheet.#onAffliction,
            attackAffliction: SWSEPartySheet.#onAffliction,
            treatAffliction: SWSEPartySheet.#onAffliction,
            openAffliction: SWSEPartySheet.#onAffliction,
            endEffect: SWSEPartySheet.#onEndEffect,
            addEntry: SWSEPartySheet.#onEntry,
            editEntry: SWSEPartySheet.#onEntry,
            removeEntry: SWSEPartySheet.#onEntry,
            hideEntry: SWSEPartySheet.#onEntry,
            stepEntry: SWSEPartySheet.#onEntry
        }
    };

    static PARTS = {
        header: {template: `${PATH}/header.hbs`},
        tabs: {template: "templates/generic/tab-navigation.hbs"},
        overview: {template: `${PATH}/overview.hbs`, scrollable: [""]},
        skills: {template: `${PATH}/skills.hbs`, scrollable: [""]},
        stash: {template: `${PATH}/stash.hbs`, scrollable: [""]},
        conditions: {template: `${PATH}/conditions.hbs`, scrollable: [""]},
        standing: {template: `${PATH}/standing.hbs`, scrollable: [""]},
        achievements: {template: `${PATH}/achievements.hbs`, scrollable: [""]}
    };

    static TABS = {
        primary: {
            initial: "overview",
            tabs: [
                {id: "overview", icon: "fa-solid fa-users", label: "Overview"},
                {id: "skills", icon: "fa-solid fa-dice-d20", label: "Skills"},
                {id: "stash", icon: "fa-solid fa-box-open", label: "Stash"},
                {id: "conditions", icon: "fa-solid fa-biohazard", label: "Conditions"},
                {id: "standing", icon: "fa-solid fa-handshake", label: "Reputation"},
                {id: "achievements", icon: "fa-solid fa-trophy", label: "Achievements"}
            ]
        }
    };

    /** Which members' belongings are unfolded. */
    #open = new Set();

    /** @override */
    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        const party = this.actor;
        const members = party.members;
        this.rows = skillTable(members.map(member => ({id: member.id, skills: skillsOf(member)})));
        return Object.assign(context, {
            party,
            isGM: game.user.isGM,
            editable: this.isEditable,
            gathered: isGathered(party),
            members: members.map(member => this.#memberView(member)),
            languages: sharedBy(members, member => member.languages.map(item => item.name)),
            senses: sharedBy(members, sensesOf),
            rows: this.rows.map(row => ({...row, cells: row.cells.map(cell => {
                const member = game.actors.get(cell.id);
                return {...cell, text: cell.none ? "" : signed(cell.value), canRoll: member.isOwner, name: member.name};
            })})),
            stash: gearOf(party).map(item => itemView(item, party)),
            credits: party.system.credits,
            ...this.#logView(),
            canGive: party.isOwner && members.some(member => member.isOwner)
        });
    }

    /** @override */
    async _preparePartContext(partId, context, options) {
        const part = await super._preparePartContext(partId, context, options);
        if (part.tabs?.[partId]) part.tab = part.tabs[partId];
        return part;
    }

    /** Reputation, progress and achievements, without what players should not see yet. */
    #logView() {
        const {factions, progress, achievements} = this.actor.system;
        const seen = entries => entries.filter(entry => game.user.isGM || !entry.hidden);
        const pips = (filled, total) => Array.from({length: total}, (_, i) => i < filled);
        return {
            factions: seen(factions).map(entry => {
                const attitude = attitudeFor(entry.value);
                return {
                    ...entry, attitude, css: attitude.toLowerCase(), text: signed(entry.value),
                    marker: (entry.value + REPUTATION_LIMIT) / (2 * REPUTATION_LIMIT) * 100
                };
            }),
            progress: seen(progress).map(entry => {
                const state = progressOf(entry);
                return {
                    ...entry, state, stateLabel: {done: "Done", failed: "Failed"}[state],
                    good: pips(entry.successes, entry.needed), bad: pips(entry.failures, entry.allowed)
                };
            }),
            achievements: seen(achievements).map(entry => ({...entry, who: earnedBy(entry) || "The whole party"}))
        };
    }

    #memberView(member) {
        const {health, defense} = member.system;
        const max = Number(health.max) || 0;
        const winds = member.secondWind.perDay;
        const left = Array.from({length: winds}, (_, i) => i).filter(i => !member.system.toggles?.secondWinds?.[i]).length;
        const encumbrance = game.settings.get("sagaedition", "enableEncumbranceByWeight");
        const dead = hasStatus(member, "dead");
        return {
            id: member.id, uuid: member.uuid, name: member.name, img: member.img,
            isOwner: member.isOwner,
            canOpen: member.testUserPermission(game.user, "LIMITED"),
            classes: member.classSummary,
            health: health.value, max,
            percent: max ? Math.round(Math.min(Math.max(health.value / max, 0), 1) * 100) : 0,
            state: dead ? "Dead" : (hasStatus(member, "unconscious") ? "Unconscious" : ""),
            defenses: [["Reflex", defense.reflex], ["Fortitude", defense.fortitude], ["Will", defense.will]]
                .map(([label, d]) => ({label, total: d?.total ?? "-"})),
            threshold: defense.damageThreshold?.total ?? "-",
            conditions: conditionsFor(member),
            speed: plainSpeed(member),
            forcePoints: member.forcePoints.quantity,
            winds, windsLeft: left,
            credits: member.credits,
            gear: gearOf(member).map(item => itemView(item, member)),
            weight: round(member.carriedWeight),
            heavy: encumbrance ? round(member.heavyLoad) : null,
            overloaded: encumbrance && member.carriedWeight >= member.heavyLoad,
            open: this.#open.has(member.id),
            afflictions: afflictionsOf(member).filter(entry => game.user.isGM || !entry.hidden).map(entry => ({
                ...entry, canAttack: Number.isFinite(entry.attack) || !!entry.damage,
                attackText: Number.isFinite(entry.attack) ? `${signed(entry.attack)} vs. ${entry.defense.titleCase()}` : ""
            })),
            effects: effectsOf(member)
        };
    }

    /** @override */
    async _onRender(context, options) {
        await super._onRender(context, options);
        for (const details of this.element.querySelectorAll("details[data-member-id]")) {
            details.addEventListener("toggle", () => this.#open[details.open ? "add" : "delete"](details.dataset.memberId));
        }
    }

    /* -------------------------------------------- */
    /*  Buttons                                     */
    /* -------------------------------------------- */

    static #onOpenMember(event, target) {
        const member = game.actors.get(target.closest("[data-member-id]").dataset.memberId);
        if (member?.testUserPermission(game.user, "LIMITED")) member.sheet.render({force: true});
    }

    static async #onRemoveMember(event, target) {
        const member = game.actors.get(target.closest("[data-member-id]").dataset.memberId);
        const sure = await foundry.applications.api.DialogV2.confirm({
            window: {title: "Leave the party"}, rejectClose: false,
            content: `<p>Take ${foundry.utils.escapeHTML(member.name)} out of ${foundry.utils.escapeHTML(this.actor.name)}? The character itself stays as it is.</p>`
        });
        if (sure) await this.actor.removeMember(member.id);
    }

    static #onSecondWind(event, target) {
        return catchSecondWind(game.actors.get(target.closest("[data-member-id]").dataset.memberId));
    }

    static #onAskCheck(event, target) {
        return requestCheck(this.actor, this.rows, target.dataset.skill);
    }

    static #onRollSkill(event, target) {
        return rollMemberSkill(game.actors.get(target.dataset.memberId), target.closest("[data-skill]").dataset.skill);
    }

    static async #onAffliction(event, target) {
        const member = game.actors.get(target.closest("[data-member-id]").dataset.memberId);
        const id = target.closest("[data-affliction-id]")?.dataset.afflictionId;
        switch (target.dataset.action) {
            case "addAffliction": return editAffliction(member);
            case "editAffliction": return editAffliction(member, id);
            case "removeAffliction": return removeAffliction(member, id);
            case "hideAffliction": return toggleAffliction(member, id, "hidden");
            case "persistAffliction": return toggleAffliction(member, id, "persistent");
            case "attackAffliction": return attackWith(member, id);
        }
        const entry = afflictionsOf(member).find(e => e.id === id);
        if (target.dataset.action === "openAffliction") return (await fromUuid(entry.uuid))?.sheet.render({force: true});
        return requestCheck(this.actor, this.rows, "treat injury", {dc: entry.dc, reason: entry.hidden ? "" : `${member.name}: ${entry.name}`});
    }

    static async #onEndEffect(event, target) {
        const member = game.actors.get(target.closest("[data-member-id]").dataset.memberId);
        await member.effects.get(target.closest("[data-effect-id]").dataset.effectId)?.delete();
    }

    static #onEntry(event, target) {
        const {kind} = target.closest("[data-kind]").dataset;
        const id = target.closest("[data-entry-id]")?.dataset.entryId;
        switch (target.dataset.action) {
            case "removeEntry": return removeEntry(this.actor, kind, id);
            case "hideEntry": return toggleHidden(this.actor, kind, id);
            case "stepEntry": return stepBy(this.actor, kind, id, target.dataset.field, Number(target.dataset.by));
            default: return editEntry(this.actor, kind, id);
        }
    }

    #itemOf(target) {
        return fromUuidSync(target.closest("[data-item-uuid]").dataset.itemUuid);
    }

    static #onOpenItem(event, target) {
        this.#itemOf(target)?.sheet.render({force: true});
    }

    static async #onDeleteItem(event, target) {
        const item = this.#itemOf(target);
        const sure = await foundry.applications.api.DialogV2.confirm({
            window: {title: "Throw away"}, rejectClose: false,
            content: `<p>Remove ${foundry.utils.escapeHTML(item.name)} from the stash for good?</p>`
        });
        if (sure) await item.delete();
    }

    /** For anybody who would rather click than drag. */
    static async #onGiveItem(event, target) {
        const item = this.#itemOf(target);
        const targets = [this.actor, ...this.actor.members].filter(actor => actor.isOwner && actor !== item.parent);
        const options = targets.map(actor => `<option value="${actor.id}" ${actor === game.user.character ? "selected" : ""}>
            ${actor === this.actor ? "The stash" : foundry.utils.escapeHTML(actor.name)}</option>`).join("");
        const id = await foundry.applications.api.DialogV2.prompt({
            window: {title: `Move ${item.name}`}, rejectClose: false,
            content: `<div class="form-group"><label>To</label><div class="form-fields"><select name="to">${options}</select></div></div>`,
            ok: {label: "Move", callback: (event, button) => button.form.elements.to.value}
        });
        if (id) await transferItem(item, game.actors.get(id));
    }

    /* -------------------------------------------- */
    /*  Dragging                                    */
    /* -------------------------------------------- */

    /** @override */
    async _onDragStart(event) {
        const {itemUuid} = event.currentTarget.dataset;
        const item = itemUuid ? fromUuidSync(itemUuid) : null;
        if (item) event.dataTransfer.setData("text/plain", JSON.stringify(item.toDragData()));
    }

    /** @override */
    async _onDrop(event) {
        if (!this.isEditable) return;
        const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
        const item = await itemFromDrag(data);
        if (item?.type === "hazard" && event.target.closest?.('[data-tab="conditions"]')) {
            const member = game.actors.get(event.target.closest("[data-member-id]")?.dataset.memberId);
            return member ? addHazard(member, item) : ui.notifications.warn(`Drop ${item.name} on one of the characters.`);
        }
        if (item) {
            const memberId = event.target.closest?.("details[data-member-id]")?.dataset.memberId;
            const target = memberId ? game.actors.get(memberId) : this.actor;
            if (item.parent) return transferItem(item, target);
            if (target === this.actor) return addToStash(this.actor, item);
            return ui.notifications.warn(`Drop new items on ${target.name}'s own sheet, or put them in the stash first.`);
        }
        return super._onDrop(event);
    }

    /** @override */
    async _onDropActor(event, actor) {
        return await this.actor.addMember(actor) ? actor : null;
    }

    /** @override */
    async _onDropActiveEffect() {
        return null;
    }
}

/** SWSE's own sheets say which item is dragged in their own words, everything else uses Foundry's. */
export async function itemFromDrag(data) {
    if (data?.itemId && data.actorId && !data.modId) {
        const actor = (data.actorUUID ? fromUuidSync(data.actorUUID) : null) ?? game.actors.get(data.actorId);
        const item = actor?.items.get(data.itemId);
        if (item) return item;
    }
    return data?.type === "Item" && data.uuid ? fromUuid(data.uuid) : null;
}

const skillsOf = member => Object.values(member.system.skills ?? {}).filter(skill => skill?.label && skill.variable)
    .map(({label, value, trained}) => ({label, value, trained}));

const gearOf = actor => actor.items.filter(item => GEAR_TYPES.includes(item.type) && !item.system.hasItemOwner)
    .sort((a, b) => a.name.localeCompare(b.name));

const round = value => Math.round((Number(value) || 0) * 10) / 10;

function itemView(item, actor) {
    const each = getInheritableAttribute({entity: item, attributeKey: "weight", reduce: "SUM"});
    return {
        uuid: item.uuid, name: item.finalName ?? item.name, img: item.img, quantity: item.system.quantity,
        several: item.system.quantity > 1, equipped: !!item.system.equipped,
        weight: round(resolveWeight(each || 0, item.system.quantity, 1, actor)),
        kind: game.i18n.localize(CONFIG.Item.typeLabels[item.type] ?? item.type),
        isOwner: actor.isOwner
    };
}

/** What is on somebody for a while, except the condition track, which has a place of its own. */
const effectsOf = member => member.effects.filter(effect => effect.active && (effect.statuses.size > 0 || effect.isTemporary)
    && ![...effect.statuses].some(status => /^condition/.test(status))).map(effect => ({
        id: effect.id, name: effect.name, img: effect.img,
        left: Number.isFinite(effect.duration?.remaining) ? `${effect.duration.label ?? ""}` : ""
    }));

const sensesOf = member => member.items.filter(item => item.type === "beastSense" || SENSES.test(item.name)).map(item => item.name);

/** @return {{name: string, who: string, all: boolean}[]} */
function sharedBy(members, namesOf) {
    const found = new Map();
    for (const member of members) {
        for (const name of new Set(namesOf(member))) found.set(name, [...(found.get(name) ?? []), member.name]);
    }
    return [...found].sort(([a], [b]) => a.localeCompare(b))
        .map(([name, who]) => ({name, who: who.join(", "), all: who.length === members.length}));
}

/* -------------------------------------------- */

/** Draw open party sheets again when something about a member changes. */
export function registerPartySheet() {
    const draw = foundry.utils.debounce(() => {
        for (const app of foundry.applications.instances.values()) if (app instanceof SWSEPartySheet && app.rendered) app.render();
    }, 150);
    const actorOf = document => document?.documentName === "Actor" ? document : (document?.parent ? actorOf(document.parent) : null);
    const changed = document => {
        const actor = actorOf(document);
        if (actor && !actor.isToken && game.actors.some(party => party.type === "party" && party.hasMember(actor))) draw();
    };
    for (const name of ["updateActor", "deleteActor", ...["Item", "ActiveEffect"].flatMap(d => [`create${d}`, `update${d}`, `delete${d}`])]) {
        Hooks.on(name, changed);
    }
    // The button that gathers or releases the party depends on the map.
    Hooks.on("canvasReady", draw);
    for (const name of ["createToken", "deleteToken"]) Hooks.on(name, token => {
        if (token.actor?.type === "party") draw();
    });
}
