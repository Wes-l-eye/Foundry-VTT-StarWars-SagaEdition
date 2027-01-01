import {resultsOf} from "../animation/looks.mjs";
import {hasFeat} from "../actor/attack/attack-options.mjs";
import {isDeniedDexterity} from "../actor/situation.mjs";
import {damageOf, damageTotal, rebuildAttack, rebuildDamage, rollDamage} from "../actor/attack/strike.mjs";
import {buildCheck} from "../roll/check.mjs";
import {copyRoll, naturalD20, rerollDice, OUTCOMES, shareOfDamage} from "../roll/roll-parts.mjs";
import {postCard} from "./cards.mjs";
import {answerRequest, onRenderRequest, recordAnswer, rollMemberSkill} from "../party/party-check.mjs";
import {applyHazard} from "../party/afflictions.mjs";
import {undoRest} from "../party/party-rest.mjs";
import {showOngoing} from "../ability-use/ability-use.mjs";
import {spendOnPower, usePower} from "../ability-use/powers.mjs";
import {afterReroll, bonusOf, payForReroll, rerollsOn, rollContext, showRerolls, tidyRerolls} from "../ability-use/rerolls.mjs";

const contextOf = message => message?.flags?.sagaedition?.context;

/** fromUuidSync, for a card whose scene or actor may be gone. */
function actorFrom(uuid) {
    try {
        const document = uuid ? fromUuidSync(uuid) : null;
        return document?.documentName === "Token" ? document.actor : document;
    } catch {
        return null;
    }
}

export function registerChatMessages() {
    Hooks.on("renderChatMessageHTML", onRender);
    Hooks.on("getChatMessageContextOptions", addContextOptions);
    // The GM's client carries out damage that a player applied to somebody else's character.
    Hooks.on("createChatMessage", message => {
        resolvePending(message);
        recordAnswer(message);
        tidyRerolls();
    });
    CONFIG.queries["sagaedition.changeResult"] = async ({messageId, change}, {user}) => {
        const message = game.messages.get(messageId);
        // Only for a character of the player who asks, and never the same card twice at once.
        if (!actorFrom(contextOf(message)?.damageTarget)?.testUserPermission(user, "OWNER") || running.has(message.id)) return false;
        running.add(message.id);
        try {
            await changeResult(message, change);
        } finally {
            running.delete(message.id);
        }
        return true;
    };
    // A reroll that touches somebody else's card or character.
    CONFIG.queries["sagaedition.reroll"] = async ({messageId, key, keep}, {user}) => {
        const message = game.messages.get(messageId);
        const found = message ? rerollsOn(message, user) : null;
        const offer = found?.offers.find(o => o.key === key && o.keep === keep);
        if (!offer) return false;
        await rerollMessage(message, offer.keep, {...found, offer});
        return true;
    };
    for (const hook of ["createActiveEffect", "deleteActiveEffect", "updateActiveEffect", "updateActor"]) Hooks.on(hook, () => tidyRerolls());
    // Who stands where is only known once the map is there, and chat is drawn before that.
    Hooks.on("canvasReady", () => {
        for (const message of game.messages.contents.slice(-30)) {
            document.querySelectorAll(`.chat-message[data-message-id="${message.id}"]`).forEach(html => showRerolls(message, html, event => onAction(event, message)));
        }
    });
    Hooks.once("ready", () => game.messages.forEach(message => resolvePending(message)));
}

/* -------------------------------------------- */
/*  Showing a card                              */
/* -------------------------------------------- */

function onRender(message, html) {
    showRerolls(message, html, event => onAction(event, message));
    const context = contextOf(message);
    if (!context) return;
    if (context.type === "check-request") onRenderRequest(message, html);
    const hide = {
        gm: !game.user.isGM,
        defense: !game.user.isGM && !game.settings.get("sagaedition", "showDefensesToPlayers"),
        owner: !game.user.isGM && !message.isAuthor && !actorFrom(context.actorUuid)?.isOwner,
        "target-owner": !actorFrom(context.damageTarget)?.isOwner
    };
    // Removed rather than hidden, so that nothing can be read by looking at the page.
    html.querySelectorAll("[data-visibility]").forEach(el => {
        if (hide[el.dataset.visibility]) el.remove();
    });
    if (html.querySelector(".swse-card")) html.classList.add("swse-message");
    html.querySelectorAll("[data-swse-action]:not(.swse-rerolls *)").forEach(el =>
        el.addEventListener("click", event => onAction(event, message)));
    html.querySelectorAll('[data-action="apply-attack"]').forEach(el =>
        el.addEventListener("click", applyLegacyAttack));
}

/** Draw the attack cards in chat again, after a setting changed what they show. */
export async function refreshCards() {
    for (const message of game.messages) {
        if (contextOf(message)?.type === "attack-roll") await ui.chat?.updateMessage(message);
    }
}

const running = new Set();

async function onAction(event, message) {
    event.preventDefault();
    event.stopPropagation();
    const {swseAction, type, skill, offer, keep} = event.currentTarget.dataset;
    // A second click while the first is still being handled would roll or apply twice.
    const key = `${message.id}.${swseAction}`;
    if (running.has(key)) return;
    running.add(key);
    try {
        if (swseAction === "rollDamage") await settle(message, await rollDamage(message));
        else if (swseAction === "rollCritical") await settle(message, await rollDamage(message, {critical: true}));
        else if (swseAction === "apply") await settle(message, await applyFromCard(message, type));
        else if (swseAction === "reroll") await useReroll(message, offer, keep);
        else if (swseAction === "undoDamage") await changeResult(message, "undoDamage");
        else if (swseAction === "surviveDamage") await changeResult(message, "surviveDamage");
        else if (swseAction === "answerRequest") await answerRequest(message, skill);
        else if (swseAction === "undoRest") await undoRest(message);
        else if (swseAction === "showOngoing") await showOngoing(message);
        else if (swseAction === "usePower") await usePower(contextOf(message), {ask: true});
        else if (swseAction === "powerPoint") await addToPower(message);
        else if (swseAction === "applyHazard") await applyHazard(message, type);
    } finally {
        running.delete(key);
    }
}

/** Something came of this attack, so it can no longer be rolled again. */
async function settle(message, result) {
    const context = contextOf(message);
    if (result === null || !["attack-roll", "damage-roll"].includes(context?.type) || context.resolved || !message.canUserModify(game.user, "update")) return;
    await message.update({"flags.sagaedition.context.resolved": true});
}

/* -------------------------------------------- */
/*  Damage                                      */
/* -------------------------------------------- */

async function applyFromCard(message, type) {
    const stored = contextOf(message);
    const context = stored?.type === "damage-roll" ? stored : stored?.damage;
    if (!context) return null;
    let targets = context.groups.flatMap(group => group.targets.map(({uuid, outcome, denied}) =>
        ({actor: actorFrom(uuid), outcome, denied, total: group.total})));
    if (!targets.length) {
        targets = canvas.tokens.controlled.filter(t => t.actor).map(t => ({
            actor: t.actor, outcome: "hit", denied: context.denied || isDeniedDexterity(t.actor), total: context.groups[0].total
        }));
        if (!targets.length) {
            ui.notifications.warn("Select the tokens that take this damage first.");
            return null;
        }
    }
    for (const {actor, outcome, denied, total} of targets) {
        if (!actor) {
            ui.notifications.warn("One of the targets no longer exists.");
            continue;
        }
        const amount = shareOfDamage(total, {outcome, type});
        if (type === "heal") await actor.applyHealing({heal: amount});
        else await actor.applyDamage({damage: amount, damageType: context.damageType, affectDamageThreshold: true, denied,
            // An area attack that missed and still deals half damage is not a successful attack.
            effects: ["hit", "critical", "evaded"].includes(outcome) ? context.effects : undefined});
    }
}

/** Cards posted before attack and damage were separate keep working. */
async function applyLegacyAttack(event) {
    const {type, attackSummary} = event.currentTarget.dataset;
    for (const {uuid, damage, damageType, result} of JSON.parse(attackSummary || "[]")) {
        const actor = actorFrom(uuid);
        if (!actor) continue;
        const amount = shareOfDamage(damage, {type, outcome: result === "Half Damage" ? "half" : "hit"});
        if (type === "heal") await actor.applyHealing({heal: amount});
        else await actor.applyDamage({damage: amount, damageType, affectDamageThreshold: true});
    }
}

async function resolvePending(message) {
    const context = contextOf(message);
    if (context?.type !== "damage-result" || context.state !== "pending" || !game.user.isActiveGM) return;
    if (running.has(message.id)) return;
    running.add(message.id);
    const actor = actorFrom(context.damageTarget);
    if (!actor) return;
    const resolved = await actor.resolveDamage(context);
    await message.update({content: await actor.damageCard(resolved), "flags.sagaedition.context": resolved});
}

/** Undo what a damage card did, or let its target survive. */
async function changeResult(message, change) {
    const context = contextOf(message);
    const actor = actorFrom(context?.damageTarget);
    if (!actor?.isOwner || context.state !== "done") return;
    if (!["undoDamage", "surviveDamage"].includes(change)) return;
    // A card from somebody else can only be changed by the GM, so ask the GM's client to do all of it.
    if (!message.canUserModify(game.user, "update") && game.users.activeGM && game.user.hasPermission("QUERY_USER")) {
        await game.users.activeGM.query("sagaedition.changeResult", {messageId: message.id, change});
        return;
    }
    const next = await actor[change](context);
    if (!next) return;
    if (message.canUserModify(game.user, "update")) {
        await message.update({content: await actor.damageCard(next), "flags.sagaedition.context": next});
    } else {
        await postCard({actor, content: await actor.damageCard(next), flags: next});
    }
}

/* -------------------------------------------- */
/*  Rerolls                                     */
/* -------------------------------------------- */

function rerollable(li) {
    const message = game.messages.get(li.dataset.messageId);
    const context = rollContext(message);
    if (!["check", "attack-roll"].includes(context?.type) || !context.roll) return null;
    return message.canUserModify(game.user, "delete") && actorFrom(context.actorUuid)?.isOwner ? message : null;
}

function addContextOptions(app, options) {
    const reroll = (label, icon, keep) => ({
        label, icon,
        visible: li => {
            const message = rerollable(li);
            return !!message && !rollContext(message).discarded;
        },
        onClick: (event, li) => rerollMessage(game.messages.get(li.dataset.messageId), keep)
    });
    options.unshift(
        {
            label: "Add a Force Point",
            icon: "fa-solid fa-jedi",
            visible: li => {
                const message = rerollable(li);
                if (!message || rollContext(message).forcePoint) return false;
                return (actorFrom(rollContext(message).actorUuid).forcePoints?.quantity ?? 0) > 0;
            },
            onClick: (event, li) => addForcePoint(game.messages.get(li.dataset.messageId))
        },
        reroll("Reroll and keep the new result", "fa-solid fa-dice", "new"),
        reroll("Reroll and keep the higher result", "fa-solid fa-angles-up", "higher"),
        reroll("Reroll and keep the lower result", "fa-solid fa-angles-down", "lower")
    );
}

/** Replace a check or attack with the same one around another roll. */
async function replaceRoll(message, roll, changes) {
    const context = {...foundry.utils.deepClone(rollContext(message)), ...changes};
    // For the animation: a card that only replaces another shows it again when the result changed.
    context.before = resultsOf(context);
    const actor = actorFrom(context.actorUuid);
    const built = context.type === "check" ? await buildCheck(roll, context) : await rebuildAttack(context, roll);
    if (!built) {
        ui.notifications.warn("The weapon or character for this roll no longer exists.");
        return;
    }
    await replaceCard(message, {...built, actor});
    const combatant = context.initiative ? fromUuidSync(context.initiative) : null;
    if (combatant) await combatant.combat.setInitiative(combatant.id, roll.total);
    if (built.flags?.power || contextOf(message)?.power) await usePower(built.flags, {again: true, quiet: true});
}

/** A Force Point that makes a Force power stronger, from the button on its card. */
async function addToPower(message) {
    const context = foundry.utils.deepClone(contextOf(message));
    if (!message.canUserModify(game.user, "update") || !await spendOnPower(context)) return;
    context.power.spent = true;
    const {content, flags} = await buildCheck(Roll.fromJSON(context.roll), context);
    await message.update({content, "flags.sagaedition.context": flags});
    await usePower(flags, {again: true, quiet: true});
}

/** The button for something that lets this character roll again. */
async function useReroll(message, key, keep) {
    const found = rerollsOn(message);
    const offer = found?.offers.find(o => o.key === key && o.keep === keep);
    if (!offer) {
        ui.notifications.warn("That can't be used for this roll any more.");
        return;
    }
    if (offer.holder.isOwner && found.actor.isOwner && message.canUserModify(game.user, "delete")) {
        await rerollMessage(message, offer.keep, {...found, offer});
        return;
    }
    if (!game.users.activeGM || !game.user.hasPermission("QUERY_USER")) {
        ui.notifications.warn("A GM has to be online for a reroll that involves somebody else's character.");
        return;
    }
    if (!await game.users.activeGM.query("sagaedition.reroll", {messageId: message.id, key, keep})) {
        ui.notifications.warn("That can't be used for this roll any more.");
    }
}

/**
 * Roll the d20 again, or the damage. `ability` is what allows it and whose roll it is, or nothing when the table decided so.
 */
async function rerollMessage(message, keep, ability) {
    if (running.has(message.id)) return;
    running.add(message.id);
    try {
        const context = rollContext(message);
        let paid;
        if (ability?.offer.check) {
            const {skill, dc} = ability.offer.check;
            paid = await payForReroll(ability, ability.offer);
            const check = await rollMemberSkill(ability.offer.holder, skill, {dc, skipDialog: true});
            if (!(check?.roll.total >= dc)) return;
        }
        if (ability?.offer.on.includes("damage")) {
            await rerollDamage(message, context, ability);
            return;
        }
        const old = Roll.fromJSON(context.roll);
        const die = old.terms.find(t => t.faces === 20);
        const d20 = new foundry.dice.terms.Die({number: die.number, faces: 20, modifiers: [...die.modifiers]});
        await d20.evaluate();
        if (context.raises && d20.total > 1 && d20.total < 8) d20.results = [{result: 8, active: true}];
        const bonus = ability ? bonusOf(ability.actor, ability.offer) : 0;
        const {OperatorTerm, NumericTerm} = foundry.dice.terms;
        const fresh = copyRoll(old, {d20, extra: bonus
            ? [new OperatorTerm({operator: "+"}), new NumericTerm({number: bonus, options: {flavor: ability.offer.name}})] : []});
        const keepsNew = keep === "new" || (["higher", "better"].includes(keep) ? fresh.total > old.total : fresh.total < old.total);
        const [kept, dropped] = keepsNew ? [fresh, old] : [old, fresh];
        const used = ability ? [paid ?? await payForReroll(ability, ability.offer)] : [];
        await replaceRoll(message, kept, {
            discarded: [context.discarded ?? [], {total: dropped.total, reason: keepsNew ? "The earlier roll" : "The reroll"}].flat(),
            rerolls: [...(context.rerolls ?? []), ...used]
        });
        if (ability) await afterReroll(ability.offer, {before: naturalD20(old), after: naturalD20(fresh)});
    } finally {
        running.delete(message.id);
    }
}

/** Roll damage again, all of it or the lowest die. */
async function rerollDamage(message, context, ability) {
    const {offer} = ability;
    const damage = damageOf(context);
    const old = Roll.fromJSON(damage.roll);
    const fresh = await rerollDice(old, {lowest: !!offer.die});
    const [was, is] = [damageTotal(context, old), damageTotal(context, fresh)];
    const keepsNew = offer.keep === "new" || is > was;
    const paid = await payForReroll(ability, offer);
    const built = await rebuildDamage(context, keepsNew ? fresh : old, {
        discarded: [...(damage.discarded ?? []), {total: keepsNew ? was : is, reason: keepsNew ? "The earlier roll" : "The reroll"}],
        rerolls: [...(damage.rerolls ?? []), paid]
    });
    if (built) await replaceCard(message, built);
}

/** Post a card in the place of another. Only its author or a GM can do this. Who wrote it and who sees it stays the same. */
async function replaceCard(message, {actor = actorFrom(rollContext(message).actorUuid), ...built}) {
    await postCard({actor, token: actor.token, ...built, like: message});
    await message.delete();
}

async function addForcePoint(message) {
    if (running.has(message.id)) return;
    running.add(message.id);
    try {
        const context = rollContext(message);
        const actor = actorFrom(context.actorUuid);
        const {quantity, roll: formula} = actor.forcePoints;
        if (quantity <= 0) return;
        const bonus = new Roll(formula);
        const die = bonus.terms[0];
        // Reliable Boon: no Force Point die for a skill check stays on a 1.
        if (context.type === "check" && hasFeat(actor, "Reliable Boon")) die.modifiers.unshift("rr=1");
        await bonus.evaluate();
        die.options.flavor = "Force Point";
        const plus = new foundry.dice.terms.OperatorTerm({operator: "+"});
        await actor.safeUpdate({"system.forcePoints": quantity - 1});
        await replaceRoll(message, copyRoll(Roll.fromJSON(context.roll), {extra: [plus, die]}), {forcePoint: true});
    } finally {
        running.delete(message.id);
    }
}
