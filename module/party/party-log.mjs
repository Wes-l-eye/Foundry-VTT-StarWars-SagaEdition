import {postCard} from "../chat/cards.mjs";
import {REPUTATION_LIMIT, stepEntry} from "./party-rules.mjs";

const {DialogV2} = foundry.applications.api;
const {renderTemplate} = foundry.applications.handlebars;

/** Where each kind of entry is kept, and what the GM fills in for it. */
const KINDS = {
    factions: {
        title: "Faction or person",
        fields: () => [
            {name: "name", label: "Name", type: "text", required: true},
            {name: "value", label: `Standing (-${REPUTATION_LIMIT} to ${REPUTATION_LIMIT})`, type: "number", min: -REPUTATION_LIMIT, max: REPUTATION_LIMIT, initial: 0},
            {name: "notes", label: "Notes", type: "area"},
            {name: "hidden", label: "Only the GM sees this", type: "box"}
        ]
    },
    progress: {
        title: "Progress",
        fields: () => [
            {name: "name", label: "What for", type: "text", required: true},
            {name: "needed", label: "Successes needed", type: "number", min: 1, max: 30, initial: 5},
            {name: "allowed", label: "Failures that end it (0: not counted)", type: "number", min: 0, max: 30, initial: 3},
            {name: "notes", label: "Notes", type: "area"},
            {name: "hidden", label: "Only the GM sees this", type: "box"}
        ]
    },
    achievements: {
        title: "Achievement",
        fields: (party, entry) => [
            {name: "name", label: "Name", type: "text", required: true},
            {name: "img", label: "Picture", type: "image", initial: "icons/commodities/treasure/medal-ribbon-gold-red.webp"},
            {name: "notes", label: "What they did", type: "area"},
            {name: "date", label: "When", type: "text", initial: new Date().toLocaleDateString()},
            {name: "members", label: "Only for (nobody ticked: the whole party)", type: "members", choices: party.members.map(({id, name, img}) => ({
                id, name, img, checked: entry?.members.includes(id)
            }))},
            {name: "hidden", label: "Only the GM sees this", type: "box"},
            ...(entry ? [] : [{name: "announce", label: "Tell everybody in chat", type: "box", initial: true}])
        ]
    }
};

/** Ask for the values of some fields. Also used for persistent conditions. */
export async function askFields({title, fields, values = {}, label = "Save"}) {
    const content = await renderTemplate("systems/sagaedition/templates/actor/party/entry-dialog.hbs", {
        fields: fields.map(field => ({...field, [field.type]: true, value: values[field.name] ?? field.initial ?? ""}))
    });
    return DialogV2.prompt({
        window: {title}, classes: ["swse", "swse-party-dialog"], position: {width: 460}, content, rejectClose: false,
        ok: {
            label, icon: "fa-solid fa-check",
            callback: (event, button) => Object.fromEntries(fields.map(field => {
                if (field.type === "members") {
                    return [field.name, [...button.form.querySelectorAll('input[name="members"]:checked')].map(i => i.value)];
                }
                const input = button.form.elements[field.name];
                if (field.type === "box") return [field.name, input.checked];
                if (field.type === "number") {
                    const value = parseInt(input.value);
                    return [field.name, Number.isFinite(value) ? Math.min(Math.max(value, field.min), field.max) : (field.initial ?? null)];
                }
                return [field.name, `${input.value ?? ""}`.trim()];
            }))
        }
    });
}

const entriesOf = (party, kind) => foundry.utils.deepClone(party._source.system[kind]);
const save = (party, kind, entries) => party.update({[`system.${kind}`]: entries});

/** Make a new entry, or change the one with this id. */
export async function editEntry(party, kind, id = null) {
    if (!game.user.isGM) return;
    const {title, fields} = KINDS[kind];
    const entry = id ? entriesOf(party, kind).find(e => e.id === id) : null;
    const answer = await askFields({title, fields: fields(party, entry), values: entry ?? {}});
    if (!answer) return;
    if (!answer.name) return ui.notifications.warn("Give it a name first.");
    const {announce, ...values} = answer;
    // Read again, because the dialog may have been open for a while.
    const entries = entriesOf(party, kind);
    const at = entries.findIndex(e => e.id === id);
    if (id && at < 0) return ui.notifications.warn("That was removed in the meantime.");
    if (at < 0) entries.push({id: foundry.utils.randomID(), ...values});
    else entries[at] = {...entries[at], ...values};
    await save(party, kind, entries);
    if (announce && !values.hidden) await announceAchievement(party, values);
}

export async function removeEntry(party, kind, id) {
    if (!game.user.isGM) return;
    const entry = entriesOf(party, kind).find(e => e.id === id);
    if (!entry) return;
    const sure = await DialogV2.confirm({
        window: {title: "Remove"}, rejectClose: false,
        content: `<p>Remove ${foundry.utils.escapeHTML(entry.name)} for good?</p>`
    });
    if (sure) await save(party, kind, entriesOf(party, kind).filter(e => e.id !== id));
}

/** @param {(entry: object) => object} change */
async function changeEntry(party, kind, id, change) {
    if (game.user.isGM) await save(party, kind, entriesOf(party, kind).map(e => e.id === id ? change(e) : e));
}

export const stepBy = (party, kind, id, field, by) => changeEntry(party, kind, id, entry => stepEntry(entry, field, by));
export const toggleHidden = (party, kind, id) => changeEntry(party, kind, id, entry => ({...entry, hidden: !entry.hidden}));

/** @return {string} the members it belongs to, or nothing for the whole party */
export const earnedBy = entry => entry.members.map(id => game.actors.get(id)?.name).filter(Boolean).join(", ");

async function announceAchievement(party, entry) {
    const context = {type: "party-achievement", party: party.name, who: earnedBy(entry) || party.name, ...entry};
    await postCard({
        actor: party, flags: context, messageMode: "public",
        content: await renderTemplate("systems/sagaedition/templates/chat/party-achievement-card.hbs", context)
    });
}
