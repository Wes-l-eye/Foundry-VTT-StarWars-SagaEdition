/**
 * When an effect ends. Foundry counts the time and marks an effect as expired; this offers the usual endings by name,
 * and says so in chat when one is over.
 */

/** The endings to choose from, as Foundry's duration fields. */
export const ENDINGS = {
    never: {value: null, units: "seconds", expiry: null},
    thisTurn: {value: 0, units: "rounds", expiry: "turnEnd"},
    nextTurnStart: {value: 1, units: "rounds", expiry: "turnStart"},
    nextTurnEnd: {value: 1, units: "rounds", expiry: "turnEnd"},
    encounter: {value: null, units: "seconds", expiry: "combatEnd"}
};

/** @return {Combat|null} the fight that an actor is in, once it has started */
export function fightOf(actor) {
    const includes = combat => !!combat?.started && combat.combatants.some(c => c.actor?.uuid === actor?.uuid);
    return includes(game.combat) ? game.combat : (game.combats?.find(includes) ?? null);
}

/** @return {string} the key of the ending these duration fields stand for, or "custom" */
export function endingOf(duration = {}) {
    const value = Number.isFinite(duration.value) ? duration.value : null;
    const expiry = duration.expiry ?? null;
    if (value === null && !expiry) return "never";
    return Object.keys(ENDINGS).find(key => {
        const ending = ENDINGS[key];
        return ending.value === value && ending.expiry === expiry && (value === null || ending.units === duration.units);
    }) ?? "custom";
}

/** @return {boolean} whether an update sets the effect's time running again from now */
export function restartsTime(changed, effect) {
    if (changed.start) return false;
    if (changed.disabled === false && effect.disabled) return true;
    const duration = changed.duration;
    if (!duration || duration.expired === true) return false;
    const old = effect._source.duration;
    return ["value", "units", "expiry"].some(key => key in duration && duration[key] !== old[key]);
}

const ended = new Map();

let announce;

async function announceEnded() {
    const actors = [...ended.values()];
    ended.clear();
    for (const {actor, names} of actors) {
        const content = document.createElement("div");
        content.className = "swse-effects-ended";
        const icon = document.createElement("i");
        icon.className = "fas fa-hourglass-end";
        const text = document.createElement("span");
        text.textContent = game.i18n.format(names.length > 1 ? "SWSE.Effect.EndedMany" : "SWSE.Effect.EndedOne",
            {names: names.join(", ")});
        content.append(icon, text);
        await ChatMessage.create({
            speaker: ChatMessage.getSpeaker({actor, token: actor.token}),
            content: content.outerHTML,
            // What happens to the GM's own characters is the GM's to tell.
            whisper: actor.hasPlayerOwner ? [] : ChatMessage.getWhisperRecipients("GM").map(user => user.id)
        });
    }
}

/** Tell in chat that an effect is over. */
export function sayEnded(effect) {
    const actor = effect.actor;
    const entry = ended.get(actor.uuid) ?? {actor, names: []};
    entry.names.push(game.i18n.localize(effect.name));
    ended.set(actor.uuid, entry);
    announce();
}

/** An effect has run out: take a condition away, and switch anything that can be used again off. */
async function endEffect(effect) {
    const actor = effect.actor;
    if (!actor) return;
    // A choice made for one round, such as Power Attack, needs no message every time.
    if (effect.flags?.sagaedition?.attackOption) return effect.delete();
    sayEnded(effect);
    const given = effect.origin || effect.flags?.core?.originText;
    if (effect.parent === actor && ((effect.statuses.size && !given) || effect.flags?.sagaedition?.ongoing)) await effect.delete();
    else await effect.disable(true);
}

export function registerEffectEnding() {
    // Effects that end at the same moment share a message.
    announce = foundry.utils.debounce(announceEnded, 100);
    Hooks.on("updateActiveEffect", (effect, changed) => {
        if (changed.duration?.expired === true && !effect.disabled && game.users.activeGM?.isSelf) endEffect(effect);
    });
}
