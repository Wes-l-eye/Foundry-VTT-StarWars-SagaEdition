import {onCollapseToggle} from "../common/util.mjs";
import {
    _adjustPropertyBySpan,
    onChangeControl, _onLinkControl,
    onSpanTextInput,
    onToggle
} from "../common/listeners.mjs";
import {changeTypeChoices, getChangeType, getEffectChanges} from "./effect-changes.mjs";
import {ENDINGS, endingOf} from "./effect-ending.mjs";
import {enrichForSheet} from "../common/enrich.mjs";

/**
 * SWSE Active Effect sheet on ApplicationV2 (Foundry v14).
 *
 * Replaces the core sheet's parts with one SWSE template. Changes are edited as `system.changes.<n>.<field>` with
 * v14 string change types, and durations use the v14 `duration.value` / `duration.units` model.
 */
export class SWSEActiveEffectConfig extends foundry.applications.sheets.ActiveEffectConfig {

    constructor(options = {}) {
        super(options);
        this._activeTabGroups = {primary: "details"};
    }

    static DEFAULT_OPTIONS = {
        classes: ["swse", "sheet", "effect"],
        position: {width: 560, height: 480},
        window: {resizable: true},
        form: {
            submitOnChange: true,
            closeOnSubmit: false
        }
    };

    static PARTS = {
        main: {
            template: "systems/sagaedition/templates/active-effect/active-effect-sheet.hbs"
        }
    };

    /** @override */
    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        const effect = this.document;
        const source = effect.toObject();
        context.editable = this.isEditable;
        context.owner = effect.parent?.isOwner ?? effect.isOwner ?? false;
        context.document = effect;
        context.cssClass = this.isEditable ? "editable" : "locked";
        context.data = {
            name: source.name,
            img: source.img,
            disabled: source.disabled,
            flags: source.flags ?? {},
            duration: source.duration ?? {},
            changes: getEffectChanges(effect).map(change => ({...change, type: getChangeType(change)}))
        };
        context.changeTypes = changeTypeChoices();
        const units = CONST.ACTIVE_EFFECT_DURATION_UNITS ?? ["seconds", "rounds", "turns"];
        context.durationUnits = units.reduce((obj, unit) => {
            obj[unit] = unit.charAt(0).toUpperCase() + unit.slice(1);
            return obj;
        }, {});
        const ending = this._customEnding ? "custom" : endingOf(source.duration);
        context.customEnding = ending === "custom";
        context.ending = ending;
        context.endings = Object.fromEntries([...Object.keys(ENDINGS), "custom"]
            .map(key => [key, game.i18n.localize(`SWSE.Effect.Ending.${key}`)]));
        context.expiryEvents = Object.fromEntries(CONST.ACTIVE_EFFECT_EXPIRY_EVENTS
            .map(event => [event, game.i18n.localize(`EFFECT.DURATION.EXPIRY_EVENTS.${event}`)]));
        const start = source.start ?? {};
        if (Number.isFinite(start.round)) {
            context.startLabel = game.i18n.format("SWSE.Effect.StartRoundTurn", {round: start.round, turn: (start.turn ?? 0) + 1});
        }
        context.enriched = {description: await enrichForSheet(source.flags?.sagaedition?.description, effect)};
        return context;
    }

    /**
     * Core replaces the description editor's menu with one that has no save button, because its own sheet has a footer
     * Save button. This sheet has no footer (it submits on change), so put the save button back. This listener is added
     * after core's, so it has the last word.
     * @override
     */
    _attachFrameListeners() {
        super._attachFrameListeners();
        this.element.addEventListener("plugins", event => {
            const editor = event.target;
            event.detail.menu = ProseMirror.ProseMirrorMenu.build(ProseMirror.defaultSchema, {
                destroyOnSave: true,
                onSave: () => editor.save()
            });
        });
    }

    /** @override */
    _onRender(context, options) {
        super._onRender(context, options);
        const html = this.element;

        this._activateTabGroup(html, ".sheet-tabs", ".sheet-body > .tab", "primary");

        html.querySelectorAll(".collapse-toggle")
            .forEach(el => el.addEventListener("click", ev => onCollapseToggle(ev)));

        if (!this.isEditable) return;

        html.querySelectorAll("img[data-edit]")
            .forEach(el => el.addEventListener("click", ev => this._onEditImage(ev)));

        html.querySelectorAll("[data-action=direct-field]")
            .forEach(el => el.addEventListener("click", ev =>
                onSpanTextInput.call(this, ev, _adjustPropertyBySpan.bind(this), "text")));

        html.querySelectorAll('[data-action="change-control"]')
            .forEach(el => el.addEventListener("click", onChangeControl.bind(this)));
        html.querySelectorAll('[data-action="link-control"]')
            .forEach(el => el.addEventListener("click", _onLinkControl.bind(this)));

        html.querySelectorAll(".toggle[data-toggle-id]")
            .forEach(el => el.addEventListener("click", onToggle.bind(this)));

        html.querySelector("select.effect-ending")?.addEventListener("change", ev => {
            ev.stopPropagation();
            const ending = ENDINGS[ev.currentTarget.value];
            this._customEnding = !ending;
            if (ending) this.document.update({duration: {...ending}});
            else this.render();
        });

        // The enabled box is unnamed (it is the inverse of `disabled`), so it writes through the effect's own
        // disable(), which also handles linked effects.
        html.querySelectorAll("input.effect-enabled")
            .forEach(el => el.addEventListener("change", ev => {
                ev.stopPropagation();
                this.document.disable(!ev.currentTarget.checked);
            }));
    }

    /**
     * Show the content of the active tab of a group, and keep the choice across re-renders.
     */
    _activateTabGroup(root, navSelector, contentSelector, groupKey) {
        const nav = root.querySelector(navSelector);
        if (!nav) return;
        const links = nav.querySelectorAll("[data-tab]");
        const contents = root.querySelectorAll(contentSelector);
        const available = [...links].map(l => l.dataset.tab);
        let initial = this._activeTabGroups[groupKey];
        if (!available.includes(initial)) initial = available[0];

        const activate = (tabId) => {
            this._activeTabGroups[groupKey] = tabId;
            links.forEach(l => l.classList.toggle("active", l.dataset.tab === tabId));
            contents.forEach(c => c.classList.toggle("active", c.dataset.tab === tabId));
        };

        links.forEach(link => link.addEventListener("click", ev => {
            ev.preventDefault();
            activate(ev.currentTarget.dataset.tab);
        }));

        activate(initial);
    }

    /**
     * The SWSE change rows submit key, type, priority and value. Keep each change's other stored fields (phase)
     * and turn an empty priority into null, which v14 initializes to the type's default.
     * @override
     */
    _processFormData(event, form, formData) {
        const data = super._processFormData(event, form, formData);
        const submitted = data?.system?.changes;
        if (submitted && typeof submitted === "object") {
            const stored = this.document._source.system?.changes ?? [];
            const list = Array.isArray(submitted) ? submitted : Object.entries(submitted)
                .sort(([a], [b]) => Number(a) - Number(b)).map(([, v]) => v);
            data.system.changes = list.filter(c => !!c).map((change, i) => {
                const priority = (change.priority === "" || change.priority === undefined || change.priority === null)
                    ? null : Number(change.priority);
                return {
                    ...(stored[i] ?? {}),
                    ...change,
                    priority: Number.isFinite(priority) ? priority : null
                };
            });
        }
        return data;
    }

    _onEditImage(event) {
        const attr = event.currentTarget.dataset.edit;
        const current = foundry.utils.getProperty(this.document, attr);
        const fp = new foundry.applications.apps.FilePicker.implementation({
            type: "image",
            current,
            callback: path => {
                event.currentTarget.src = path;
                this.document.update({[attr]: path});
            },
            top: this.position.top + 40,
            left: this.position.left + 10
        });
        return fp.browse();
    }
}
