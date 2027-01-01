import {postCard, rollView} from "../chat/cards.mjs";
import {signed} from "../roll/roll-parts.mjs";
import {askFields} from "./party-log.mjs";
import {readHazard} from "./party-rules.mjs";
import {painted} from "../common/painted-icons.mjs";

/**
 * Persistent conditions, poisons and diseases a character suffers from. They are kept in a flag on the character, so that they
 * stay with it in any party.
 */
const FLAG = "afflictions";

export const afflictionsOf = actor => actor.getFlag("sagaedition", FLAG) ?? [];

/** Somebody with a persistent condition gets no hit points back from rest, and their condition stays as it is. */
export const isPersistent = actor => afflictionsOf(actor).some(entry => entry.persistent);

const save = (actor, entries) => actor.setFlag("sagaedition", FLAG, entries);
const change = (actor, id, values) => save(actor, afflictionsOf(actor).map(entry => entry.id === id ? {...entry, ...values} : entry));

const FIELDS = [
    {name: "name", label: "Name", type: "text", required: true},
    {name: "notes", label: "Notes, such as what ends it", type: "area"},
    {name: "attack", label: "Attack bonus", type: "number", min: -20, max: 99},
    {name: "damage", label: "Damage", type: "text"},
    {name: "recurrence", label: "How often", type: "text"},
    {name: "dc", label: "Treat Injury DC", type: "number", min: 0, max: 99},
    {name: "persistent", label: "The condition is persistent", type: "box", initial: true},
    {name: "hidden", label: "Only the GM sees this", type: "box"}
];

export async function editAffliction(actor, id = null) {
    if (!game.user.isGM) return;
    const answer = await askFields({
        title: `${actor.name}: condition`, fields: FIELDS, values: afflictionsOf(actor).find(entry => entry.id === id) ?? {}
    });
    if (!answer) return;
    if (!answer.name) return ui.notifications.warn("Give it a name first.");
    if (answer.damage && !Roll.validate(answer.damage)) return ui.notifications.warn(`"${answer.damage}" is not damage that can be rolled, such as 2d6.`);
    if (id) return change(actor, id, answer);
    return save(actor, [...afflictionsOf(actor), {id: foundry.utils.randomID(), kind: "Condition", defense: "fortitude", img: painted("disease"), ...answer}]);
}

/** Expose a character to a hazard from the compendium. */
export async function addHazard(actor, item) {
    if (!game.user.isGM) {
        ui.notifications.warn("Only the GM can do that.");
        return null;
    }
    const hazard = readHazard(item.system);
    if (!Roll.validate(hazard.damage || "0")) hazard.damage = "";
    const {special, ...values} = hazard;
    await save(actor, [...afflictionsOf(actor), {
        id: foundry.utils.randomID(), name: item.name, uuid: item.uuid, notes: special, persistent: false, hidden: false,
        img: item.img === "icons/svg/item-bag.svg" ? "icons/svg/poison.svg" : item.img, ...values
    }]);
    return item;
}

export async function removeAffliction(actor, id) {
    const entry = afflictionsOf(actor).find(e => e.id === id);
    if (!game.user.isGM || !entry) return;
    const sure = await foundry.applications.api.DialogV2.confirm({
        window: {title: "Cured"}, rejectClose: false,
        content: `<p>${foundry.utils.escapeHTML(actor.name)} no longer suffers from ${foundry.utils.escapeHTML(entry.name)}? The condition track stays where it is.</p>`
    });
    if (sure) await save(actor, afflictionsOf(actor).filter(e => e.id !== id));
}

export const toggleAffliction = (actor, id, key) => {
    const entry = afflictionsOf(actor).find(e => e.id === id);
    if (game.user.isGM && entry) return change(actor, id, {[key]: !entry[key]});
};

/** The hazard attacks. What a hit does differs too much between hazards, so the GM chooses it on the card. */
export async function attackWith(actor, id) {
    const entry = afflictionsOf(actor).find(e => e.id === id);
    if (!game.user.isGM || !entry) return;
    const rolls = [];
    const context = {
        type: "hazard-attack", actorUuid: actor.uuid, afflictionId: id, name: entry.name, img: entry.img, target: actor.name, notes: entry.notes
    };
    if (Number.isFinite(entry.attack)) {
        const roll = await new Roll(`1d20 + ${entry.attack}[Attack bonus]`).evaluate();
        rolls.push(roll);
        const defense = Number(actor.system.defense[entry.defense]?.total) || 0;
        Object.assign(context, {
            attack: rollView(roll), defense: entry.defense.titleCase(), against: defense,
            hit: roll.total >= defense, margin: signed(roll.total - defense)
        });
    }
    if (entry.damage) {
        const roll = await new Roll(entry.damage).evaluate();
        rolls.push(roll);
        Object.assign(context, {damage: rollView(roll), amount: roll.total});
    }
    return postCard({
        actor, rolls, flags: context, messageMode: entry.hidden ? "gm" : "public",
        content: await foundry.applications.handlebars.renderTemplate("systems/sagaedition/templates/chat/hazard-card.hbs", context)
    });
}

/** The GM's buttons on that card. */
export async function applyHazard(message, type) {
    const context = message.flags.sagaedition.context;
    const actor = fromUuidSync(context.actorUuid);
    if (!game.user.isGM || !actor) return;
    if (type === "step") {
        const entry = afflictionsOf(actor).find(e => e.id === context.afflictionId);
        // Everybody sees this card, so it doesn't name what is still a secret.
        await actor._postDamage({
            damage: 0, steps: 1, text: message.whisper.length || entry?.hidden ? "feels worse" : `suffers from ${context.name}`,
            lines: ["Persistent condition"]
        });
        if (entry) await change(actor, entry.id, {persistent: true});
        return;
    }
    // It is already in or on the body, so an energy shield doesn't help.
    await actor.applyDamage({damage: context.amount, halfDamage: type === "half", affectDamageThreshold: true, skipShields: true});
}
