import {hasStatus} from "../actor/situation.mjs";
import {SWSE} from "../common/config.mjs";
import {postCard} from "../chat/cards.mjs";
import {isPersistent} from "./afflictions.mjs";
import {restFor} from "./party-rules.mjs";
import {restoreUses, takeBackUses, usedOf} from "../ability-use/ability-use.mjs";

const HUD = "token-action-hud-swse";
const {renderTemplate} = foundry.applications.handlebars;
const TEMPLATES = "systems/sagaedition/templates/actor/party";

/** The HUD has a rest button for one character. Follow its house rule here too, when it is in use. */
const healsFully = () => !!game.modules.get(HUD)?.active && game.settings.settings.has(`${HUD}.fullHealingRest`)
    && game.settings.get(HUD, "fullHealingRest");

const BOTTOM = SWSE.conditionTrack.indexOf("OUT");

const stepsDown = actor => Math.max(SWSE.conditionTrack.indexOf(`${actor.condition}`), 0);

const stateOf = actor => ({
    health: Number(actor.system.health.value) || 0,
    max: Number(actor.system.health.max) || 0,
    level: Number(actor.characterLevel) || 0,
    steps: stepsDown(actor),
    droid: actor.isDroid,
    dead: hasStatus(actor, "dead")
});

/** Ask who rests, and then do it for all of them at once. */
export async function restParty(party) {
    if (!game.user.isGM) return;
    if (!party.members.length) return ui.notifications.warn(`${party.name} has no members yet.`);
    const members = party.members.map(actor => {
        const state = stateOf(actor);
        return {id: actor.id, name: actor.name, img: actor.img, ...state, condition: state.steps ? `${actor.condition}` : "", persistent: isPersistent(actor)};
    });
    const answer = await foundry.applications.api.DialogV2.prompt({
        window: {title: "Eight hours of rest"},
        classes: ["swse", "swse-party-dialog"],
        position: {width: 520},
        content: await renderTemplate(`${TEMPLATES}/rest-dialog.hbs`, {members, full: healsFully()}),
        ok: {
            label: "Rest", icon: "fa-solid fa-bed",
            callback: (event, button) => {
                const checked = name => [...button.form.querySelectorAll(`input[name="${name}"]:checked`)].map(i => i.value);
                return {resting: checked("resting"), persistent: checked("persistent"), full: checked("full").length > 0};
            }
        },
        rejectClose: false
    });
    if (!answer) return;
    const results = [];
    for (const member of party.members.filter(m => answer.resting.includes(m.id))) {
        const result = await restMember(member, {full: answer.full, persistent: answer.persistent.includes(member.id)});
        if (result) results.push(result);
    }
    if (!results.length) return;
    const context = {type: "party-rest", party: party.name, results};
    await postCard({actor: party, content: await restCard(context), flags: context});
}

const restCard = context => renderTemplate("systems/sagaedition/templates/chat/party-rest-card.hbs", context);

async function restMember(actor, {full, persistent}) {
    const plan = restFor({...stateOf(actor), persistent}, full);
    if (!plan.rests) return null;
    // What can be used once a day comes back.
    const uses = {};
    for (const [key, count] of [["secondWinds", actor.secondWind.perDay], ["firstAid", actor.firstAid.perDay]]) {
        for (let i = 0; i < count; i++) if (actor.system.toggles?.[key]?.[i]) uses[`system.toggles.${key}.${i}`] = false;
    }
    const fight = actor.getFlag("sagaedition", "secondWindFight") ?? null;
    if (Object.keys(uses).length || fight) await actor.update({...uses, "flags.sagaedition.secondWindFight": null});
    const abilities = await restoreUses(actor);
    // Let the damage code do the rest, so that it can also be undone the same way.
    const change = await actor.resolveDamage({
        damage: -plan.heal, shields: 0, steps: -plan.steps, healing: true, lines: [], fate: null,
        // A persistent condition at the bottom of the track keeps somebody down, whatever their hit points.
        revive: plan.heal > 0 && hasStatus(actor, "unconscious", "conditionHelpless") && stepsDown(actor) - plan.steps < BOTTOM
    });
    const notes = [];
    if (plan.steps) notes.push("back to a normal condition");
    if (persistent) notes.push("persistent condition remains");
    if (Object.keys(uses).some(key => key.includes("secondWinds"))) notes.push("Second Wind ready");
    const ready = abilities.filter(e => usedOf(e));
    if (ready.length) notes.push(ready.length === 1 ? `${ready[0].name} ready` : `${ready.length} abilities ready`);
    if (change.after.removed.includes("unconscious")) notes.push("awake again");
    return {
        uuid: actor.uuid, name: actor.name, img: actor.img, heal: plan.heal,
        health: change.after.health, max: actor.system.health.max, notes: notes.join(", "),
        uses: Object.keys(uses), fight, change, abilities
    };
}

/** Take back what the rest did to everybody, leaving anything that happened since as it is. */
export async function undoRest(message) {
    const context = foundry.utils.deepClone(message.flags.sagaedition.context);
    if (!game.user.isGM || context.undone) return;
    for (const result of context.results) {
        const actor = fromUuidSync(result.uuid);
        if (!actor) continue;
        await actor.undoDamage(result.change);
        const uses = Object.fromEntries(result.uses.map(key => [key, true]));
        if (result.uses.length || result.fight) await actor.update({...uses, "flags.sagaedition.secondWindFight": result.fight});
        await takeBackUses(actor, result.abilities);
    }
    context.undone = true;
    await message.update({content: await restCard(context), "flags.sagaedition.context.undone": true});
}
