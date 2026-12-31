import {ENDINGS, fightOf, sayEnded} from "../active-effect/effect-ending.mjs";
import {canFight, inSight, others, squaresBetween, tokenOf} from "../actor/nearby.mjs";
import {hasFeat} from "../actor/attack/attack-options.mjs";
import {boostOf} from "./boosts.mjs";
import {lastingOf, plainText} from "./limits.mjs";

/**
 * Puts an ability or a Force power that goes on for a while on whoever it affects. Players may only change their own
 * characters, so the GM's client does the rest. It is told which ability of which character it is and works out what
 * that gives by itself.
 *
 * A request: {actor, item, option, against, total, spent}, with uuids for actor and against, the id of the item, the name
 * of what was chosen, and for a Force power the total of the check.
 */

const modifier = (actor, ability) => Number(actor.system.abilities?.[ability]?.mod) || 0;

const classLevels = actor => name => actor.items.filter(i => i.type === "class" && i.name === name)
    .reduce((sum, i) => sum + (i.system.levelsTaken?.length || 0), 0);

/** What a power gives at this result, or without results, what its description says before the part on Force Points. */
function powerTexts(item, total) {
    const {tiers} = item.checkResults(total ?? 0);
    return tiers.length ? tiers.filter(t => t.reached).map(t => plainText(t.text)) : [plainText(item.system.description).split(/\bSpecial:/)[0]];
}

/**
 * Work out what a request stands for.
 * @param bearer {SWSEActor} who gets it, because some bonuses depend on that
 * @return {{spec: object|null, choice: object|null, lasting: object|null, text: string, reached: boolean}}
 */
export function resolve(actor, item, {option, total, spent} = {}, bearer = actor) {
    const isPower = item.type === "forcePower";
    const texts = isPower ? powerTexts(item, total) : [item.system.description];
    // A better result repeats what the one before it gave, with a higher number.
    const text = texts.at(-1) ?? "";
    const spec = boostOf(item, {
        has: name => hasFeat(actor, name), level: Number(bearer.characterLevel) || 0, classLevel: classLevels(actor), text, spent: !!spent
    });
    const choice = spec?.choices?.find(c => c.name === option) ?? null;
    const lasting = spec?.keeps ? {ending: "never", self: true} : (spec?.ending ? {ending: spec.ending, self: true}
        : (spec?.rounds ? {...spec.rounds, self: true} : lastingOf(text)));
    return {spec, choice, lasting: texts.length ? lasting : null, text: texts.join(" "), reached: !!texts.length};
}

/** The effect that shows on the token. `option` is one of the actions of an ability, see optionsOf. */
export function effectData(actor, item, request, {spec, choice, lasting, text}, option = null) {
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
    let name = option?.name ?? item.finalName ?? item.name;
    const gives = choice?.give ?? spec?.give;
    if (spec) {
        flags.gives = gives;
        if (choice) name = `${name}: ${choice.name}`;
        if (spec.keeps) flags.keeps = true;
        if (spec.holds || spec.whileUp) {
            const near = spec.holds === true && spec.within;
            flags.from = {actor: actor.uuid, within: near || null, sight: !!spec.holds && !!spec.sight, whileUp: !!spec.whileUp};
        }
    }
    const opponent = spec?.against && request.against ? fromUuidSync(request.against) : null;
    if (opponent?.actor) {
        flags.against = {actor: opponent.actor.uuid, name: opponent.name};
        name = `${name} (${opponent.name})`;
    }
    return {
        ...(start ? {start} : {}),
        name, img: item.img, duration, changes: gives?.changes ?? [],
        description: option ? `<p>${foundry.utils.escapeHTML(option.text)}</p>`
            : (item.type === "forcePower" ? `<p>${foundry.utils.escapeHTML(text)}</p>` : item.system.description),
        showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS,
        flags: {swse: flags}
    };
}

/** Show an ongoing ability on somebody. Starting it again only starts its time again. */
export async function startOngoing(actor, data) {
    const {ongoing, gives} = data.flags.swse;
    const same = e => gives ? e.flags?.swse?.ongoing === ongoing || (e.flags?.swse?.gives && e.name === data.name)
        : e.flags?.swse?.ongoing === ongoing && e.name === data.name;
    const old = actor.effects.filter(same).map(e => e.id);
    if (old.length) await actor.deleteEmbeddedDocuments("ActiveEffect", old);
    await actor.createEmbeddedDocuments("ActiveEffect", [data]);
}

/** @return {Promise<string|null>} a line for the card, or null when there is none to spend and it isn't used */
export async function spendForcePoint(actor, name) {
    const {quantity} = actor.forcePoints;
    if (quantity > 0) {
        await actor.safeUpdate({"system.forcePoints": quantity - 1});
        return `Cost a Force Point (${quantity - 1} left).`;
    }
    const text = `${foundry.utils.escapeHTML(actor.name)} has no Force Points left. Use ${foundry.utils.escapeHTML(name)} anyway?`;
    const use = await foundry.applications.api.DialogV2.confirm({window: {title: "No Force Points"}, content: `<p>${text}</p>`, rejectClose: false});
    return use ? "Used without a Force Point." : null;
}

/** @return {TokenDocument|null} the one selected target, for what is about somebody else */
export function onlyTarget(actor, {quiet = false} = {}) {
    const targets = [...game.user.targets].map(t => t.document).filter(t => t.actor && t.actor !== actor);
    if (targets.length === 1) return targets[0];
    if (!quiet) ui.notifications.warn("Target the one character that this is about first.");
    return null;
}

/** Who on this map an ability affects, besides the one who uses it. */
export function affected(actor, spec) {
    const token = tokenOf(actor);
    if (!token) return [];
    if (spec.to === "target") return [...game.user.targets].map(t => t.document).filter(t => t.actor && t.actor !== actor);
    return others(token, spec.to === "enemies" ? "enemies" : "allies")
        .filter(other => (!spec.within || squaresBetween(token, other) <= spec.within) && (!spec.sight || inSight(token, other)));
}

async function carryOut(request, uuids) {
    const actor = fromUuidSync(request.actor);
    const item = actor?.items.get(request.item);
    if (!item) return [];
    const names = [];
    for (const uuid of uuids) {
        const token = fromUuidSync(uuid);
        if (!token?.actor) continue;
        const resolved = resolve(actor, item, request, token.actor);
        if (!resolved.lasting) continue;
        await startOngoing(token.actor, effectData(actor, item, request, resolved));
        names.push(token.name);
    }
    return names;
}

/** @return {Promise<string[]>} the names of those who got it */
export async function grant(request, tokens) {
    if (!tokens.length) return [];
    const uuids = tokens.map(t => t.uuid);
    if (tokens.every(t => t.actor.isOwner)) return carryOut(request, uuids);
    if (!game.users.activeGM || !game.user.hasPermission("QUERY_USER")) {
        ui.notifications.warn("A GM has to be online to change other people's characters.");
        return carryOut(request, tokens.filter(t => t.actor.isOwner).map(t => t.uuid));
    }
    return await game.users.activeGM.query("swse.grant", {request, uuids}) ?? [];
}

/* -------------------------------------------- */
/*  Losing it again                             */
/* -------------------------------------------- */

const lost = effects => {
    const byActor = new Map();
    for (const effect of effects) byActor.set(effect.parent, [...(byActor.get(effect.parent) ?? []), effect]);
    return Promise.all([...byActor].map(([actor, list]) => {
        list.forEach(sayEnded);
        return actor.deleteEmbeddedDocuments("ActiveEffect", list.map(e => e.id));
    }));
};

const given = actor => actor?.effects.filter(e => e.flags?.swse?.from) ?? [];

/** Everybody on the map and in the sidebar, each once. */
const everybody = () => new Set([...game.actors, ...game.scenes.contents.flatMap(s => s.tokens.contents)
    .filter(t => !t.actorLink).map(t => t.actor)].filter(a => a));

/** Somebody moved: check the bonuses that need the two to stay together. Only on the map the GM looks at. */
function checkDistance(moved) {
    if (!game.users.activeGM?.isSelf || moved.parent !== canvas.scene || !canvas.ready) return;
    const gone = [];
    const seen = new Set();
    for (const token of moved.parent.tokens) {
        for (const effect of given(token.actor)) {
            const {actor, within, sight} = effect.flags.swse.from;
            if (seen.has(effect) || (!within && !sight) || actor === token.actor.uuid) continue;
            seen.add(effect);
            const source = moved.parent.tokens.find(t => t.actor?.uuid === actor);
            if (!source || (source !== moved && token !== moved)) continue;
            if ((within && squaresBetween(source, token) > within) || (sight && !inSight(source, token))) gone.push(effect);
        }
    }
    if (gone.length) lost(gone);
}

/** The one who gave it is down. */
function checkSource(actor) {
    if (!game.users.activeGM?.isSelf || actor?.documentName !== "Actor" || canFight(actor)) return;
    const gone = [...everybody()].flatMap(given).filter(e => e.flags.swse.from.whileUp && e.flags.swse.from.actor === actor.uuid);
    if (gone.length) lost(gone);
}

export function registerGrants() {
    CONFIG.queries["swse.grant"] = async ({request, uuids}, {user}) => {
        if (!fromUuidSync(request?.actor)?.testUserPermission(user, "OWNER") || !Array.isArray(uuids)) return [];
        return carryOut(request, uuids);
    };
    Hooks.on("updateToken", (token, changed) => {
        if (["x", "y", "elevation"].some(key => key in changed)) checkDistance(token);
    });
    Hooks.on("createActiveEffect", effect => {
        if (effect.statuses.size) checkSource(effect.parent);
    });
    Hooks.on("updateActor", (actor, changed) => {
        if (foundry.utils.hasProperty(changed, "system.health.value")) checkSource(actor);
    });
}
