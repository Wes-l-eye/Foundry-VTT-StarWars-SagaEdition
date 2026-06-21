import {onCollapseToggle} from "../common/util.mjs";
import {
    _adjustPropertyBySpan,
    onChangeControl, _onLinkControl,
    onSpanTextInput,
    onToggle
} from "../common/listeners.mjs";

export class SWSEActiveEffectConfig extends foundry.applications.sheets.ActiveEffectConfig {

    static DEFAULT_OPTIONS = {
        classes: ["swse", "sheet", "effect"],
        form: {
            submitOnChange: true,
            closeOnSubmit: false
        }
    };

    static PARTS = {
        main: {
            template: "systems/swse/templates/active-effect/active-effect-sheet.hbs"
        }
    };

    /** @override */
    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        context.editable = this.isEditable;
        context.owner = this.document.parent?.isOwner ?? false;
        context.document = this.document;
        return context;
    }

    /** @override */
    _onRender(context, options) {
        super._onRender(context, options);
        const html = this.element;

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

        html.querySelectorAll(".toggle")
            .forEach(el => el.addEventListener("click", onToggle.bind(this)));
    }

    _onEditImage(event) {
        const attr = event.currentTarget.dataset.edit;
        const current = foundry.utils.getProperty(this.document, attr);
        const fp = new foundry.applications.apps.FilePicker.implementation({
            type: "image",
            current,
            callback: path => {
                event.currentTarget.src = path;
                if (this.options?.form?.submitOnChange ?? true) {
                    this._onSubmit(event);
                }
            },
            top: this.position.top + 40,
            left: this.position.left + 10
        });
        return fp.browse();
    }
}
