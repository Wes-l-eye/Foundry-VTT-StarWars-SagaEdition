import {amountLabel, resolveOptions, settleChoices} from "./feat-options.mjs";
import {describeParts, joinParts, meetsPrerequisites, multiplyPart, signed, splitTerms, weaponMultiplier} from "./roll-parts.mjs";

const TEMPLATE = "systems/sagaedition/templates/chat/roll-dialog.hbs";

/**
 * Whether to ask about modifiers before a roll. Each player has a default, and holding Shift does the opposite.
 * @param kind {"check"|"damage"}
 */
export function wantsDialog(kind = "check") {
    const byDefault = game.settings.get("sagaedition", kind === "damage" ? "showDamageDialogs" : "showCheckDialogs");
    const shift = game.keyboard?.isModifierActive?.("Shift") ?? false;
    return byDefault !== shift;
}

/**
 * Ask which modifiers count, and for any situational bonus.
 * @param options.title {string}
 * @param options.roll {Roll} an unevaluated roll
 * @param options.kind {"check"|"damage"}
 * @param options.ranges {{label: string, range: string, penalty: number, selected: boolean}[]} offered when there is no target to measure to
 * @param options.fixed {{label: string, value: number}[]} modifiers that depend on the target and can be switched off
 * @param options.range {string} the range already known
 * @param options.options {object[]} feats that can be used for this attack, see feat-options.mjs
 * @param options.presets {{label: string, value: string, off: boolean}[]} extra damage that was chosen with the attack
 * @param options.dc {number|string} shown as an input when not undefined
 * @return {Promise<object|null>} the choices, or null when the window was closed
 */
export async function promptRoll({title, subtitle = "", roll, kind = "check", ranges = [], fixed = [], options = [], presets = [], range, dc}) {
    const parts = splitTerms(roll.terms);
    const rows = describeParts(roll).map(row => ({
        ...row,
        label: row.label || (row.base ? (kind === "damage" ? "Weapon Damage" : "Die") : "Modifier"),
        // With targets at several ranges, each one works out for itself which bonuses apply.
        off: range !== undefined && !meetsPrerequisites(parts[row.index], {range})
    }));
    const base = rows.find(row => row.base);
    const settingKey = kind === "damage" ? "showDamageDialogs" : "showCheckDialogs";
    const content = await foundry.applications.handlebars.renderTemplate(TEMPLATE, {
        subtitle,
        base,
        rows: rows.filter(row => !row.base),
        fixed: fixed.map((f, index) => ({...f, index, value: signed(f.value)})),
        ranges: ranges.map((r, index) => ({...r, index})),
        amounts: options.filter(o => o.amount).map(o => ({
            ...o, choices: o.choices.map(value => ({value, selected: value === o.value}))
        })),
        toggles: options.filter(o => !o.amount).map(o => {
            const attack = o.attack.reduce((sum, part) => sum + Number(part.value), 0);
            return {...o, value: attack ? signed(attack) : ""};
        }),
        presets,
        isCheck: kind === "check",
        isDamage: kind === "damage",
        showDC: dc !== undefined,
        dc,
        modes: Object.entries(CONFIG.ChatMessage.modes).map(([value, mode]) => ({
            value, label: game.i18n.localize(mode.label), selected: value === game.settings.get("core", "messageMode")
        })),
        showByDefault: game.settings.get("sagaedition", settingKey)
    });

    const readOptions = form => Object.fromEntries([
        ...[...form.querySelectorAll("select[data-option]")].map(s => [s.dataset.option, Number(s.value)]),
        ...[...form.querySelectorAll("input[data-option]")].map(i => [i.dataset.option, i.checked])
    ]);

    const read = form => {
        const extras = [...form.querySelectorAll(".modifier-row[data-extra]")]
            .filter(row => row.querySelector("input[type=checkbox]").checked)
            .map(row => ({label: row.dataset.label, value: row.dataset.extra}));
        const rangeIndex = form.querySelector("[name=range]")?.value;
        const dcValue = parseInt(form.querySelector("[name=dc]")?.value);
        return {
            disabled: [...form.querySelectorAll("input[data-part]:not(:checked)")].map(i => Number(i.dataset.part)),
            fixedOff: [...form.querySelectorAll("input[data-fixed]:not(:checked)")].map(i => Number(i.dataset.fixed)),
            extras,
            options: readOptions(form),
            fate: form.querySelector("[name=fate]:checked")?.value ?? "",
            messageMode: form.querySelector("[name=messageMode]")?.value,
            range: rangeIndex === undefined ? undefined : ranges[Number(rangeIndex)],
            dc: Number.isFinite(dcValue) ? dcValue : undefined
        };
    };

    const total = form => {
        const choice = read(form);
        let flat = 0;
        const dice = [];
        const add = value => {
            if (/^[+-]?\d+$/.test(`${value}`.trim())) flat += Number(value);
            else dice.push(`${value}`.trim().replace(/^\+/, ""));
        };
        rows.filter(row => !row.base && !choice.disabled.includes(row.index))
            .filter(row => !choice.range || meetsPrerequisites(parts[row.index], {range: choice.range.range}))
            .forEach(row => add(row.amount ?? row.value));
        fixed.filter((f, i) => !choice.fixedOff.includes(i)).forEach(f => add(f.value));
        choice.extras.forEach(e => add(e.value));
        resolveOptions(options, choice.options).attack.forEach(e => add(e.value));
        if (choice.range) add(choice.range.penalty);
        const pieces = [];
        if (kind === "damage") pieces.push(base?.value ?? "");
        pieces.push(...dice);
        const start = pieces.filter(p => !!p).join(" + ");
        if (!start) return signed(flat);
        return flat ? `${start} ${flat < 0 ? "-" : "+"} ${Math.abs(flat)}` : start;
    };

    const result = await foundry.applications.api.DialogV2.wait({
        window: {title},
        classes: ["swse", "swse-roll-dialog"],
        position: {width: 420},
        content,
        rejectClose: false,
        buttons: [{
            action: "roll",
            label: "Roll",
            icon: kind === "damage" ? "fa-solid fa-burst" : "fa-solid fa-dice-d20",
            default: true,
            callback: (event, button, dialog) => read(dialog.element)
        }],
        render: (event, dialog) => {
            const form = dialog.element;
            const label = form.querySelector('button[data-action="roll"] span') ?? form.querySelector('button[data-action="roll"]');
            const refresh = () => {
                label.textContent = `Roll (${total(form)})`;
                for (const option of options.filter(o => o.amount)) {
                    for (const item of form.querySelectorAll(`select[data-option="${option.id}"] option`)) {
                        const amount = Number(item.value);
                        if (amount) item.textContent = amountLabel(option, amount, readOptions(form));
                    }
                }
                form.querySelectorAll(".modifier-row").forEach(row =>
                    row.classList.toggle("off", !row.classList.contains("feat") && !row.querySelector("input[type=checkbox]")?.checked));
            };
            const addRow = () => {
                const name = form.querySelector(".add-name");
                const value = form.querySelector(".add-value");
                const text = value.value.replace(/\s/g, "");
                const valid = kind === "damage" ? /^[+-]?\d+(d\d+)?$/i.test(text) : /^[+-]?\d+$/.test(text);
                value.classList.toggle("invalid", !valid);
                if (!valid || !Number(text.match(/\d+/)[0])) return;
                const amount = /^[+-]/.test(text) ? text : `+${text}`;
                const row = document.createElement("label");
                row.className = "modifier-row extra";
                row.dataset.extra = amount;
                row.dataset.label = name.value.trim() || "Situational";
                for (const [css, content] of [["modifier-name", row.dataset.label], ["modifier-value", amount]]) {
                    const span = document.createElement("span");
                    span.className = css;
                    span.textContent = content;
                    row.append(span);
                }
                const box = document.createElement("input");
                box.type = "checkbox";
                box.checked = true;
                row.append(box);
                form.querySelector(".modifier-list").append(row);
                name.value = "";
                value.value = "";
                refresh();
            };
            form.addEventListener("change", event => {
                // Some choices do not go together: making one lets go of the other.
                if (event.target.dataset.option) {
                    const settled = settleChoices(options, readOptions(form), event.target.dataset.option);
                    for (const input of form.querySelectorAll("input[data-option]")) input.checked = !!settled[input.dataset.option];
                    for (const select of form.querySelectorAll("select[data-option]")) select.value = `${settled[select.dataset.option] || 0}`;
                }
                if (event.target.name === "showByDefault") {
                    game.settings.set("sagaedition", settingKey, event.target.checked);
                }
                refresh();
            });
            form.querySelector(".add-modifier").addEventListener("click", addRow);
            form.querySelector(".add-value").addEventListener("keydown", event => {
                if (event.key !== "Enter" || !event.currentTarget.value) return;
                event.preventDefault();
                event.stopPropagation();
                addRow();
            });
            // A bonus that was typed but not added yet still counts when Roll is pressed.
            form.querySelector('button[data-action="roll"]').addEventListener("click", () => {
                if (form.querySelector(".add-value").value) addRow();
            }, {capture: true});
            refresh();
        }
    });
    return result && typeof result === "object" ? result : null;
}

/** Build the roll that the window's choices describe. */
export function applyChoices(roll, choices) {
    if (!choices) return roll;
    const {Die, NumericTerm, OperatorTerm} = foundry.dice.terms;
    const multiplier = weaponMultiplier(roll.terms);
    const parts = splitTerms(roll.terms).filter((part, i) => i === 0 || !choices.disabled?.includes(i));
    if (choices.fate && parts[0]?.terms[0]?.faces === 20) {
        parts[0] = {...parts[0], terms: [new Die({number: 2, faces: 20, modifiers: [choices.fate]})]};
    }
    for (const {label, value} of choices.extras ?? []) {
        const sign = `${value}`.startsWith("-") ? "-" : "+";
        const [number, faces] = `${value}`.replace(/^[+-]/, "").toLowerCase().split("d").map(Number);
        const options = {flavor: label};
        const term = faces ? new Die({number, faces, options}) : new NumericTerm({number, options});
        // Extra damage for a "4d10x2" weapon is multiplied like its other bonuses.
        parts.push(multiplyPart({sign, operator: new OperatorTerm({operator: sign}), terms: [term]}, multiplier));
    }
    return Roll.fromTerms(joinParts(parts));
}
