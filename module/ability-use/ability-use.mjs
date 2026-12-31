import {ENDINGS, fightOf} from "../active-effect/effect-ending.mjs";
import {postCard} from "../chat/cards.mjs";
import {lastingOf, limitOf, optionsOf} from "./limits.mjs";

/**
 * Abilities that can be used so many times per encounter or per day. What has been used is kept as an effect on the
 * character, so everybody's screen agrees and nothing new has to be stored. These are only shown on the character's
 * own screen. An ability that goes on for a while also gets an effect of its own, and that one shows on the token.
 */

const TYPES = ["feat", "talent", "trait"];
const {renderTemplate} = foundry.applications.handlebars;

export const usedOf = effect => effect?.flags?.swse?.abilityUsed ?? null;
export const isOngoing = effect => !!effect?.flags?.swse?.ongoing;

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
    && (!!limitOf(item.system.description) || !!lastingOf(item.system.description));

export function countLabel(uses) {
    if (uses.max === null) return uses.used ? `Used ${uses.used}×` : "";
    return uses.max > 1 ? `${uses.left} of ${uses.max} left` : (uses.left ? "Ready" : "Used");
}

export const backAgain = per => per === "encounter" ? "Ready again when the encounter ends or after a rest."
    : "Ready again after eight hours of rest.";

/** Everything with a limit, for the list on the Actions tab. */
export function limitedAbilities(actor) {
    const list = [];
    for (const item of actor.items) {
        const uses = usesOf(actor, item);
        if (uses) list.push({id: item.id, name: item.finalName ?? item.name, img: item.img, per: uses.per,
            count: countLabel(uses), used: uses.left === 0});
    }
    return list.sort((a, b) => a.name.localeCompare(b.name));
}

async function chooseOption(actor, item, uses) {
    const content = await renderTemplate("systems/swse/templates/chat/ability-options.hbs", {
        options: uses.options.map((option, index) => ({...option, index, spent: uses.spent.includes(option.name)}))
    });
    const index = await foundry.applications.api.DialogV2.prompt({
        window: {title: item.finalName ?? item.name},
        classes: ["swse", "swse-ability-dialog"],
        position: {width: 480},
        content,
        ok: {label: "Use", icon: "fa-solid fa-bolt", callback: (event, button) => button.form.elements.option?.value ?? null},
        rejectClose: false
    });
    return index === null || index === undefined || index === "" ? null : uses.options[Number(index)];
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
        let option = null;
        if (uses?.options.length) {
            option = await chooseOption(actor, item, uses);
            if (!option) return;
        }
        const over = uses && (option ? uses.spent.includes(option.name) : uses.left === 0);
        if (over && !await confirmAgain(actor, option?.name ?? uses.item.name, uses.per)) return;
        if (uses) await markUsed(actor, uses, option);
        const lasting = lastingOf(option?.text ?? item.system.description);
        const ongoing = lasting ? ongoingData(actor, item, option, lasting) : null;
        if (ongoing && lasting.self) await startOngoing(actor, ongoing);
        await postUse(actor, item, option, ongoing, lasting);
    } finally {
        working.delete(item.uuid);
    }
}

async function markUsed(actor, uses, option) {
    const {item} = uses;
    const spent = option ? [...new Set([...uses.spent, option.name])] : uses.spent;
    const flag = {item: item.id, per: uses.per, max: uses.max, count: option ? spent.length : uses.used + 1, options: spent};
    // The effect may have gone while a window was open.
    const effect = usedEffects(actor).find(e => usedOf(e).item === item.id);
    if (effect) return effect.update({"flags.swse.abilityUsed": flag});
    return actor.createEmbeddedDocuments("ActiveEffect", [{
        name: item.finalName ?? item.name,
        img: item.img,
        description: item.system.description,
        showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.NEVER,
        flags: {swse: {abilityUsed: flag}}
    }]);
}

function ongoingData(actor, item, option, lasting) {
    const duration = lasting.ending ? {...ENDINGS[lasting.ending]}
        : {value: Math.max(lasting.rounds + modifier(actor, lasting.ability), 1), units: "rounds", expiry: "turnStart"};
    const flags = {ongoing: item.uuid};
    const fight = fightOf(actor);
    let start;
    if (fight) {
        // "Your next turn" is that of whoever uses it, and may still come this round when it is used as a reaction.
        const own = fight.combatants.find(c => c.actor?.uuid === actor.uuid);
        start = {...getDocumentClass("ActiveEffect").getEffectStart(fight), combatant: own.id};
        if (lasting.ending?.startsWith("nextTurn") && own.turnNumber > fight.turn) duration.value = 0;
    } else if (duration.units === "rounds") {
        // Foundry ends this on the first turn of a fight that starts later, so only count from there.
        flags.counts = {...duration};
        Object.assign(duration, ENDINGS.encounter);
    }
    return {
        ...(start ? {start} : {}),
        name: option?.name ?? item.finalName ?? item.name,
        img: item.img,
        description: option ? `<p>${foundry.utils.escapeHTML(option.text)}</p>` : item.system.description,
        duration,
        showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS,
        flags: {swse: flags}
    };
}

/** Show an ongoing ability on somebody. Starting it again only starts its time again. */
async function startOngoing(actor, data) {
    const old = actor.effects.filter(e => e.flags?.swse?.ongoing === data.flags.swse.ongoing && e.name === data.name).map(e => e.id);
    if (old.length) await actor.deleteEmbeddedDocuments("ActiveEffect", old);
    await actor.createEmbeddedDocuments("ActiveEffect", [data]);
}

/** What was started before the fight and lasts a number of turns counts from the moment its bearer joins in. */
async function startCounting(combat, combatants) {
    if (!game.users.activeGM?.isSelf) return;
    for (const combatant of combatants) {
        const start = {...getDocumentClass("ActiveEffect").getEffectStart(combat), combatant: combatant.id};
        const updates = (combatant.actor?.effects ?? []).filter(e => e.flags?.swse?.counts)
            .map(e => ({_id: e.id, duration: {...e.flags.swse.counts}, start, "flags.swse.counts": null}));
        if (updates.length) await combatant.actor.updateEmbeddedDocuments("ActiveEffect", updates);
    }
}

async function postUse(actor, item, option, ongoing, lasting) {
    const uses = usesOf(actor, item);
    const content = await renderTemplate("systems/swse/templates/chat/ability-card.hbs", {
        name: item.finalName ?? item.name, img: item.img, option: option?.name ?? "",
        description: option ? foundry.utils.escapeHTML(option.text) : item.system.description,
        count: uses && uses.max !== 1 ? countLabel(uses) : "", back: uses ? backAgain(uses.per) : "",
        ongoing: !!ongoing, shown: !!lasting?.self
    });
    await postCard({actor, content, flags: {type: "ability-use", actorUuid: actor.uuid, ongoing}});
}

/** The button on the card: show the ongoing ability on the tokens that are selected. */
export async function showOngoing(message) {
    const data = message.flags.swse.context.ongoing;
    if (!data) return;
    const actors = [...new Set(canvas.tokens?.controlled.map(t => t.actor).filter(a => a?.isOwner) ?? [])];
    if (!actors.length) {
        ui.notifications.warn("Select the tokens that this affects first.");
        return;
    }
    for (const actor of actors) {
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
    const back = per === "day" ? actor.effects.filter(e => usedOf(e) || isOngoing(e))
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
    Hooks.on("deleteCombat", async combat => {
        if (!game.users.activeGM?.isSelf) return;
        const actors = new Set(combat.combatants.map(c => c.actor).filter(a => a));
        for (const actor of actors) {
            await restoreUses(actor, "encounter");
            // Foundry ends what lasts for the encounter. Anything counted in turns has none to wait for any more.
            const turns = actor.effects.filter(e => isOngoing(e) && e.duration.expiry !== "combatEnd").map(e => e.id);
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
