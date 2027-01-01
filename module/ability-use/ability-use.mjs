import {postCard} from "../chat/cards.mjs";
import {hasBoost} from "./boosts.mjs";
import {affected, effectData, grant, onlyTarget, registerGrants, resolve, spendForcePoint, startOngoing} from "./grants.mjs";
import {lastingOf, limitOf, optionsOf} from "./limits.mjs";

/**
 * Abilities that can be used so many times per encounter or per day. What has been used is kept as an effect on the
 * character, so everybody's screen agrees and nothing new has to be stored. These are only shown on the character's
 * own screen. An ability that goes on for a while also gets an effect of its own, and that one shows on the token.
 */

const TYPES = ["feat", "talent", "trait"];
const {renderTemplate} = foundry.applications.handlebars;

export const usedOf = effect => effect?.flags?.sagaedition?.abilityUsed ?? null;
export const isOngoing = effect => !!effect?.flags?.sagaedition?.ongoing;

const usedEffects = actor => (actor?.effects ?? []).filter(e => usedOf(e));
const modifier = (actor, ability) => Number(actor.system.abilities?.[ability]?.mod) || 0;
const sameName = (a, b) => `${a}`.trim().toLowerCase() === `${b}`.trim().toLowerCase();

/** What other feats add to the number of uses. */
function extraUses(actor, item) {
    const feats = actor.items.filter(i => i.type === "feat");
    const rage = item.name === "Rage" ? feats.filter(i => i.name === "Extra Rage").length : 0;
    const again = feats.filter(i => i.name === "Recurring Success" && [i.finalName, ...Object.values(i.system.selectedChoices ?? {})]
        .some(text => sameName(text, item.name) || `${text}`.toLowerCase().includes(`(${item.name.toLowerCase()})`))).length;
    return rage + again;
}

/** What a use is counted under: Channel Rage uses up a Rage for the day. */
const countedAs = (actor, item) => (item.name === "Channel Rage" && actor.items.find(i => i.type === "trait" && i.name === "Rage")) || item;

/** @return {object|null} the limit of an ability and how much of it is left, or null when it has none */
export function usesOf(actor, item) {
    if (!actor || !TYPES.includes(item?.type)) return null;
    item = countedAs(actor, item);
    const limit = limitOf(item.system.description);
    if (!limit) return null;
    const options = optionsOf(item.system.description);
    const extra = extraUses(actor, item);
    let max = limit.max;
    if (limit.formula) max = Math.max(modifier(actor, limit.formula.ability), 1);
    if (options.length) max = options.length;
    if (max !== null) max += extra;
    const effect = usedEffects(actor).find(e => usedOf(e).item === item.id) ?? null;
    const used = effect ? usedOf(effect).count : 0;
    return {item, per: limit.per, max, used, options, spent: effect ? usedOf(effect).options ?? [] : [], effect,
        left: max === null ? null : Math.max(max - used, 0)};
}

/** @return {boolean} whether the ability gets a button to use it */
export const isUsable = (actor, item) => TYPES.includes(item?.type)
    && (hasBoost(item) || !!limitOf(item.system.description) || !!lastingOf(item.system.description));

export function countLabel(uses) {
    if (uses.max === null) return uses.used ? `Used ${uses.used}×` : "";
    return uses.max > 1 ? `${uses.left} of ${uses.max} left` : (uses.left ? "Ready" : "Used");
}

export const backAgain = per => per === "encounter" ? "Ready again when the encounter ends or after a rest."
    : "Ready again after eight hours of rest.";

/** Everything with a limit or a bonus to switch on, for the list on the Actions tab. */
export function limitedAbilities(actor) {
    const list = [];
    for (const item of actor.items) {
        const uses = usesOf(actor, item);
        if (uses) list.push({id: item.id, name: item.finalName ?? item.name, img: item.img, per: uses.per,
            count: countLabel(uses), used: uses.left === 0});
        else if (hasBoost(item) && TYPES.includes(item.type)) list.push({id: item.id, name: item.finalName ?? item.name, img: item.img});
    }
    return list.sort((a, b) => a.name.localeCompare(b.name));
}

async function chooseOption(item, options, spent = []) {
    const content = await renderTemplate("systems/sagaedition/templates/chat/ability-options.hbs", {
        options: options.map((option, index) => ({...option, index, spent: spent.includes(option.name)}))
    });
    const index = await foundry.applications.api.DialogV2.prompt({
        window: {title: item.finalName ?? item.name},
        classes: ["swse", "swse-ability-dialog"],
        position: {width: 480},
        content,
        ok: {label: "Use", icon: "fa-solid fa-bolt", callback: (event, button) => button.form.elements.option?.value ?? null},
        rejectClose: false
    });
    return index === null || index === undefined || index === "" ? null : options[Number(index)];
}

function confirmAgain(actor, name, per) {
    const text = `${foundry.utils.escapeHTML(actor.name)} has already used ${foundry.utils.escapeHTML(name)} ${per === "day" ? "today" : "this encounter"}. Use it anyway?`;
    return foundry.applications.api.DialogV2.confirm({window: {title: "Already used"}, content: `<p>${text}</p>`, rejectClose: false});
}

const working = new Set();

/** Use an ability: say so in chat, mark it as used, and show it on the token while it lasts. */
export async function useAbility(actor, item) {
    if (!actor?.isOwner || !item || working.has(item.uuid)) return;
    working.add(item.uuid);
    try {
        const uses = usesOf(actor, item);
        const {spec} = resolve(actor, item);
        const target = spec?.against || spec?.to === "target" ? onlyTarget(actor) : null;
        if ((spec?.against || spec?.to === "target") && !target) return;
        let option = null;
        const options = spec?.choices ?? uses?.options ?? [];
        if (options.length) {
            option = await chooseOption(item, options, uses?.spent);
            if (!option) return;
        }
        const over = uses && (uses.options.length ? uses.spent.includes(option.name) : uses.left === 0);
        if (over && !await confirmAgain(actor, uses.options.length ? option.name : uses.item.name, uses.per)) return;
        const notes = spec?.needs ? [`Needs ${spec.needs}.`] : [];
        if (spec?.force || option?.force) {
            const cost = await spendForcePoint(actor, item.name);
            if (!cost) return;
            notes.push(cost);
        }
        if (uses) await markUsed(actor, uses, uses.options.length ? option : null);

        const request = {actor: actor.uuid, item: item.id, option: spec ? option?.name : undefined, against: spec?.against ? target.uuid : undefined};
        const resolved = resolve(actor, item, request);
        // The actions of an ability each say for themselves how long they last.
        if (!spec && option) resolved.lasting = lastingOf(option.text);
        const {lasting} = resolved;
        const own = !spec || ["self", "selfAndAllies"].includes(spec.to);
        const ongoing = lasting ? effectData(actor, item, request, resolved, spec ? null : option) : null;
        if (ongoing && own && lasting.self) await startOngoing(actor, ongoing);
        if (spec && spec.to !== "self") {
            const names = await grant(request, spec.to === "target" ? [target] : affected(actor, spec));
            notes.push(names.length ? `${spec.to === "enemies" ? "Affects" : "Given to"}: ${names.join(", ")}` : "Nobody else on this map is affected.");
        }
        // What only ever affects the user needs no button to put it on others.
        const canSpread = !!ongoing && !(spec?.to === "self" && lasting.self);
        await postUse(actor, item, option, {ongoing, canSpread, request: spec ? request : null, shown: !!ongoing && own && lasting.self, notes});
    } finally {
        working.delete(item.uuid);
    }
}

/** Count a use. `option` is one of the actions of an ability that has several. */
export async function markUsed(actor, uses, option) {
    const {item} = uses;
    const spent = option ? [...new Set([...uses.spent, option.name])] : uses.spent;
    const flag = {item: item.id, per: uses.per, max: uses.max, count: option ? spent.length : uses.used + 1, options: spent};
    // The effect may have gone while a window was open.
    const effect = usedEffects(actor).find(e => usedOf(e).item === item.id);
    if (effect) return effect.update({"flags.sagaedition.abilityUsed": flag});
    return actor.createEmbeddedDocuments("ActiveEffect", [{
        name: item.finalName ?? item.name,
        img: item.img,
        description: item.system.description,
        showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.NEVER,
        flags: {sagaedition: {abilityUsed: flag}}
    }]);
}

/** What was started before the fight and lasts a number of turns counts from the moment its bearer joins in. */
async function startCounting(combat, combatants) {
    if (!game.users.activeGM?.isSelf) return;
    for (const combatant of combatants) {
        const start = {...getDocumentClass("ActiveEffect").getEffectStart(combat), combatant: combatant.id};
        const updates = (combatant.actor?.effects ?? []).filter(e => e.flags?.sagaedition?.counts)
            .map(e => ({_id: e.id, duration: {...e.flags.sagaedition.counts}, start, "flags.sagaedition.counts": null}));
        if (updates.length) await combatant.actor.updateEmbeddedDocuments("ActiveEffect", updates);
    }
}

async function postUse(actor, item, option, {ongoing, canSpread, request, shown, notes}) {
    const uses = usesOf(actor, item);
    const content = await renderTemplate("systems/sagaedition/templates/chat/ability-card.hbs", {
        name: item.finalName ?? item.name, img: item.img, option: option?.name ?? "",
        description: option?.text ? foundry.utils.escapeHTML(option.text) : item.system.description, open: !!option?.text,
        count: uses && uses.max !== 1 ? countLabel(uses) : "", back: uses ? backAgain(uses.per) : "",
        ongoing: canSpread, shown, notes
    });
    await postCard({actor, content, flags: {type: "ability-use", actorUuid: actor.uuid, ongoing, request}});
}

/** The button on the card: put the ongoing ability on the tokens that are selected, or else on the ones that are targeted. */
export async function showOngoing(message) {
    const {ongoing: data, request} = message.flags.sagaedition.context;
    const selected = canvas.tokens?.controlled.map(t => t.document).filter(t => t.actor?.isOwner) ?? [];
    const targeted = [...game.user.targets].map(t => t.document).filter(t => t.actor);
    // An ability without a request is one that nothing was worked out for, so there is only the picture to show.
    const tokens = request && targeted.length ? targeted : selected;
    if (!tokens.length) {
        ui.notifications.warn(request ? "Select or target the tokens that this affects first." : "Select the tokens that this affects first.");
        return;
    }
    if (request) {
        const names = await grant(request, tokens);
        if (names.length) ui.notifications.info(`${message.flags.sagaedition.context.title ?? data?.name ?? "The effect"} is on: ${names.join(", ")}`);
        return;
    }
    for (const actor of new Set(tokens.map(t => t.actor))) {
        const copy = foundry.utils.deepClone(data);
        // The fight it was used in may be over.
        if (!game.combats.has(copy.start?.combat)) delete copy.start;
        await startOngoing(actor, copy);
    }
}

/**
 * Give back what comes back: "encounter" when a fight ends, or "day" after a rest, which includes the first. Nothing
 * that was started goes on through a rest.
 * @return {Promise<object[]>} the effects this took away
 */
export async function restoreUses(actor, per = "day") {
    const back = per === "day" ? actor.effects.filter(e => usedOf(e) || (isOngoing(e) && !e.flags.sagaedition.keeps))
        : usedEffects(actor).filter(e => usedOf(e).per === "encounter");
    const data = back.map(e => e.toObject());
    if (back.length) await actor.deleteEmbeddedDocuments("ActiveEffect", back.map(e => e.id));
    return data;
}

/** Bring back what restoreUses took away, except for what has been used since. */
export async function takeBackUses(actor, data) {
    const now = new Set(usedEffects(actor).map(e => usedOf(e).item));
    const missing = (data ?? []).filter(e => usedOf(e) ? !now.has(usedOf(e).item) && actor.items.has(usedOf(e).item)
        : !actor.effects.some(old => isOngoing(old) && old.name === e.name));
    if (missing.length) await actor.createEmbeddedDocuments("ActiveEffect", missing);
}

export function registerAbilityUse() {
    registerGrants();
    Hooks.on("deleteCombat", async combat => {
        if (!game.users.activeGM?.isSelf) return;
        const actors = new Set(combat.combatants.map(c => c.actor).filter(a => a));
        for (const actor of actors) {
            await restoreUses(actor, "encounter");
            // Foundry ends what lasts for the encounter. Anything counted in turns has none to wait for any more.
            const turns = actor.effects.filter(e => isOngoing(e) && !e.flags.sagaedition.keeps && e.duration.expiry !== "combatEnd").map(e => e.id);
            if (turns.length) await actor.deleteEmbeddedDocuments("ActiveEffect", turns);
        }
    });
    Hooks.on("updateCombat", (combat, changed) => {
        if (changed.round === 1 && !combat.previous?.round) startCounting(combat, combat.combatants);
    });
    Hooks.on("createCombatant", combatant => {
        if (combatant.combat?.started) startCounting(combatant.combat, [combatant]);
    });
    // An ability that is gone has nothing left to count.
    Hooks.on("deleteItem", (item, options, userId) => {
        if (userId !== game.user.id || !item.actor) return;
        const ids = usedEffects(item.actor).filter(e => usedOf(e).item === item.id).map(e => e.id);
        if (ids.length) item.actor.deleteEmbeddedDocuments("ActiveEffect", ids);
    });
}
