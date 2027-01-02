import {rollCheck} from "../roll/check.mjs";
import {postCard} from "../chat/cards.mjs";
import {partName} from "../common/merged-skills.mjs";

const {DialogV2} = foundry.applications.api;
const {renderTemplate} = foundry.applications.handlebars;
const contextOf = message => message?.flags?.sagaedition?.context;

/** @return {object|undefined} a character's skill by its lower-case name, also one that is part of a merged skill */
export const findSkill = (actor, key) => {
    const skills = Object.values(actor.system.skills ?? {});
    return skills.find(skill => skillName(skill) === key)
        ?? skills.flatMap(skill => skill?.situationalSkills ?? []).find(skill => partName(skillName(skill)) === key);
};
const skillName = skill => `${skill.label ?? ""}`.toLowerCase();

/** Roll one member's skill, the same way as on their own sheet. */
export async function rollMemberSkill(actor, key, options = {}) {
    const skill = findSkill(actor, key);
    if (!skill) return ui.notifications.warn(`${actor.name} doesn't have that skill.`);
    return rollCheck({
        actor, title: skill.label,
        formula: actor.resolvedVariables.get(skill.variable),
        modifiers: actor.resolvedModifiers.get(skill.variable),
        notes: actor.resolvedNotes.get(skill.variable) ?? [],
        ...options
    });
}

/* -------------------------------------------- */
/*  Asking for a check                          */
/* -------------------------------------------- */

/** The GM asks members of the party for a check. They get a card in chat with a button to roll it. */
export async function requestCheck(party, rows, key = "", {dc: knownDC = null, reason = ""} = {}) {
    if (!game.user.isGM) return;
    if (!party.members.length) return ui.notifications.warn(`${party.name} has no members yet.`);
    const answer = await DialogV2.prompt({
        window: {title: "Ask for a check"},
        classes: ["swse", "swse-party-dialog"],
        position: {width: 440},
        content: await renderTemplate("systems/sagaedition/templates/actor/party/check-dialog.hbs", {
            skills: rows.map(row => ({key: row.key, label: row.label, selected: row.key === key})),
            members: party.members.map(({id, name, img}) => ({id, name, img})),
            showDC: game.settings.get("sagaedition", "showDefensesToPlayers"),
            dc: knownDC, reason
        }),
        ok: {
            label: "Ask", icon: "fa-solid fa-comment",
            callback: (event, button) => {
                const {elements} = button.form;
                const dc = parseInt(elements.dc.value);
                return {
                    keys: [elements.skill.value, elements.other.value].filter((k, i, all) => k && all.indexOf(k) === i),
                    dc: Number.isFinite(dc) ? dc : null,
                    showDC: elements.showDC.checked,
                    reason: elements.reason.value.trim(),
                    ids: [...button.form.querySelectorAll('input[name="members"]:checked')].map(i => i.value)
                };
            }
        },
        rejectClose: false
    });
    if (!answer) return;
    if (!answer.ids.length) return ui.notifications.warn("Choose at least one character.");
    const context = {
        type: "check-request",
        skills: answer.keys.map(k => ({key: k, label: rows.find(row => row.key === k).label})),
        dc: answer.dc, hidden: answer.dc !== null && !answer.showDC, reason: answer.reason,
        members: party.members.filter(m => answer.ids.includes(m.id)).map(({id, name, img}) => ({id, name, img})),
        results: {}
    };
    return postCard({actor: party, content: await requestCard(context), flags: context, messageMode: "public"});
}

function requestCard(context) {
    return renderTemplate("systems/sagaedition/templates/chat/check-request-card.hbs", {
        ...context,
        hasDC: context.dc !== null,
        title: context.skills.map(skill => skill.label).join(" or "),
        members: context.members.map(member => ({...member, result: context.results[member.id]}))
    });
}

/* -------------------------------------------- */
/*  Answering                                   */
/* -------------------------------------------- */

/** Take away the buttons of somebody who has nobody left to roll for. */
export function onRenderRequest(message, html) {
    const {members, results} = contextOf(message);
    const mine = members.map(m => game.actors.get(m.id)).filter(actor => actor?.isOwner);
    if (!mine.length || (!game.user.isGM && mine.every(actor => results[actor.id]))) html.querySelector(".card-buttons")?.remove();
}

export async function answerRequest(message, key) {
    const context = contextOf(message);
    const mine = context.members.map(m => game.actors.get(m.id)).filter(actor => actor?.isOwner);
    const waiting = mine.filter(actor => !context.results[actor.id]);
    const selected = canvas?.tokens?.controlled.map(token => token.actor).filter(actor => mine.some(m => m.id === actor?.id)) ?? [];
    let actors = selected.length ? selected : (waiting.length ? waiting : mine);
    if (!selected.length && actors.length > 1) {
        const own = actors.find(actor => actor === game.user.character);
        actors = own ? [own] : await chooseMembers(actors);
    }
    for (const actor of actors ?? []) {
        const result = await rollMemberSkill(actor, key, {dc: context.dc ?? undefined, dcHidden: context.hidden, request: message.id});
        if (result === null) break;
    }
}

function chooseMembers(actors) {
    const rows = actors.map(actor => `<label class="party-choice"><input type="checkbox" name="who" value="${actor.id}" checked>
        <img src="${actor.img}" alt=""> ${foundry.utils.escapeHTML(actor.name)}</label>`).join("");
    return DialogV2.prompt({
        window: {title: "Who rolls?"}, classes: ["swse", "swse-party-dialog"], content: rows, rejectClose: false,
        ok: {label: "Roll", callback: (event, button) => {
            const ids = [...button.form.querySelectorAll('input[name="who"]:checked')].map(i => i.value);
            return actors.filter(actor => ids.includes(actor.id));
        }}
    });
}

/** One at a time, because several players may answer at the same moment. */
let writing = Promise.resolve();

/** Write the outcome of an answered request on its card. The GM's client does this for everybody. */
export function recordAnswer(message) {
    const context = contextOf(message);
    if (context?.type !== "check" || !context.request || !game.user.isActiveGM) return;
    const actor = fromUuidSync(context.actorUuid);
    const id = actor?.isToken ? actor.token.actorId : actor?.id;
    writing = writing.then(async () => {
        const request = game.messages.get(context.request);
        const asked = contextOf(request);
        if (asked?.type !== "check-request" || !asked.members.some(m => m.id === id)) return;
        const {total} = message.rolls[0];
        const result = {
            total, skill: asked.skills.length > 1 ? context.title : "",
            // What was rolled in private stays private.
            secret: message.blind || message.whisper.length > 0,
            ...(asked.dc === null ? {} : {success: total >= asked.dc})
        };
        const next = foundry.utils.deepClone(asked);
        next.results[id] = result;
        await request.update({content: await requestCard(next), [`flags.sagaedition.context.results.${id}`]: result});
    }).catch(error => console.error("SWSE | could not write down the result of a check", error));
}
