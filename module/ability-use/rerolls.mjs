import {attackFromContext} from "../actor/attack/strike.mjs";
import {fightOf} from "../active-effect/effect-ending.mjs";
import {getInheritableAttribute} from "../attribute-helper.mjs";
import {findSkill} from "../party/party-check.mjs";
import {naturalD20} from "../roll/roll-parts.mjs";
import {markUsed, usesOf} from "./ability-use.mjs";
import {effectData, startOngoing} from "./grants.mjs";
import {plainText} from "./limits.mjs";
import {keepText, rerollsFor, skillName} from "./reroll-rules.mjs";

/**
 * The buttons under a roll for what lets its character roll again. By the book this is declared right after the roll and
 * before anything comes of it, so only the character's newest roll has them, until damage is rolled.
 */

const ROLLS = ["check", "attack-roll"];
const SUCCESSES = ["hit", "critical", "evaded"];

const documentFrom = uuid => {
    try {
        return uuid ? fromUuidSync(uuid) : null;
    } catch {
        return null;
    }
};

/** What a card was made from. Foundry posts initiative itself, so for that it is put together here. */
export function rollContext(message) {
    const context = message?.flags?.swse?.context;
    if (context || !message?.flags?.core?.initiativeRoll) return context;
    const {speaker} = message;
    const combatant = game.combats.contents.flatMap(c => [...c.combatants])
        .find(c => speaker.token ? c.tokenId === speaker.token : !!speaker.actor && c.actorId === speaker.actor);
    const {actor} = combatant ?? {};
    if (!actor || !message.rolls[0]) return undefined;
    return {
        type: "check", actorUuid: actor.uuid, title: "Initiative", subtitle: "Check", img: combatant.img ?? actor.img, notes: [], dc: null,
        initiative: combatant.uuid, roll: JSON.stringify(message.rolls[0].toJSON()),
        messageMode: message.blind ? "blind" : (message.whisper.length ? "gm" : undefined)
    };
}

/** Whose abilities count: on a vehicle those of the crew. */
function rollerOf(context, attack) {
    if (attack) return attack.operator ?? attack.actor;
    const actor = documentFrom(context.actorUuid);
    const position = /\((pilot|copilot|commander|system operator|engineer)\)$/i.exec(context.title ?? "");
    if (!position || !actor?.crew) return actor;
    const name = position[1].toLowerCase() === "system operator" ? "Systems Operator" : position[1].titleCase();
    const crew = actor.crew.crewman(name);
    return crew?.items ? crew : null;
}

function describeAttack(context, attack) {
    // A player only knows whether it hit when the card says so.
    const shown = context.showTargets || game.user.isGM;
    const known = shown && context.outcomes?.length;
    return {
        skill: null,
        weapon: {name: `${attack.item.name}`.toLowerCase(), unarmed: !!attack.isUnarmed, vehicle: attack.item.type === "vehicleSystem", fullAttack: !!context.fullAttack},
        failed: known ? !context.outcomes.some(o => SUCCESSES.includes(o.outcome)) : (context.autoMiss ? true : null)
    };
}

function describeCheck(context, actor, total) {
    const item = documentFrom(context.itemUuid);
    const power = item?.type === "forcePower" ? item : null;
    const defending = /\b(block|deflect)\b/i.test(context.title) && context.subtitle === "Use the Force";
    const skill = power || defending ? "use the force" : skillName(context.title);
    const data = findSkill(actor, skill);
    const known = Number.isFinite(context.dc) && (!context.dcHidden || game.user.isGM);
    return {
        skill, defending,
        isSkill: !!data || ["use the force", "initiative"].includes(skill),
        ability: data?.ability, trained: !!data?.trained,
        power: power && {
            name: power.name.toLowerCase(),
            tags: getInheritableAttribute({entity: power, attributeKey: "tag", reduce: "VALUES"}).map(tag => `${tag}`.toLowerCase()),
            fear: /\bfear effect\b/i.test(plainText(power.system.description))
        },
        failed: known ? total < context.dc : null
    };
}

/** Once per round or turn is read from the cards of this fight, so there is nothing to keep track of. */
function usedLately(actor, {item, per}) {
    const fight = fightOf(actor);
    if (!fight) return false;
    return game.messages.contents.some(m => (m.flags?.swse?.context?.rerolls ?? []).some(r => r.item === item && r.actor === actor.uuid
        && r.combat === fight.id && r.round === fight.round && (per === "round" || r.turn === fight.turn)));
}

function isLeft(actor, offer) {
    if (["round", "turn"].includes(offer.per)) return !usedLately(actor, offer);
    if (!offer.per) return true;
    const uses = usesOf(actor, actor.items.get(offer.item));
    if (!uses) return true;
    return offer.option ? !uses.spent.includes(offer.option) : uses.left !== 0;
}

/** Whether this is still the moment to roll again. */
function isOpen(message, context) {
    if (context.resolved) return false;
    const all = game.messages.contents;
    for (let i = all.length - 1; i >= 0; i--) {
        if (all[i] === message) return true;
        const other = rollContext(all[i]);
        if (!ROLLS.includes(other?.type) || other.actorUuid !== context.actorUuid) continue;
        // The attacks of one full attack can each be rolled again.
        return !!context.volley && other.volley === context.volley;
    }
    return true;
}

/** @return {{actor: SWSEActor, offers: object[]}|null} */
export function rerollsOn(message) {
    const context = rollContext(message);
    if (!ROLLS.includes(context?.type) || !context.roll || !message.isAuthor || !documentFrom(context.actorUuid)?.isOwner) return null;
    if (!isOpen(message, context)) return null;
    const attack = context.type === "attack-roll" ? attackFromContext(context) : null;
    if (context.type === "attack-roll" && !attack) return null;
    const actor = rollerOf(context, attack);
    if (!actor?.isOwner) return null;
    const items = actor.items.filter(i => ["feat", "talent", "trait"].includes(i.type)).map(i => ({
        id: i.id, name: i.name, type: i.type,
        choices: [...Object.values(i.system.selectedChoices ?? {}), /\((.*)\)$/.exec(i.finalName ?? "")?.[1]].filter(c => !!c).map(c => `${c}`),
        active: actor.effects.some(e => !e.disabled && e.flags?.swse?.ongoing === i.uuid)
    }));
    const roll = Roll.fromJSON(context.roll);
    const seen = new Set();
    const offers = rerollsFor(items, {
        ...(attack ? describeAttack(context, attack) : describeCheck(context, actor, roll.total)),
        natural: naturalD20(roll), forcePoint: !!context.forcePoint, used: (context.rerolls ?? []).map(r => r.key)
    }).filter(offer => {
        if (offer.force && !(actor.forcePoints?.quantity > 0)) return false;
        // The same trait twice, from a species and from a template, is still one trait.
        const same = `${offer.name}.${offer.keep}.${offer.when ?? ""}.${offer.force ?? ""}`;
        if (!offer.per && seen.has(same)) return false;
        seen.add(same);
        return isLeft(actor, offer);
    });
    return offers.length ? {actor, offers} : null;
}

const capital = text => text.charAt(0).toUpperCase() + text.slice(1);

/** Put the buttons under a card. Only whoever made the roll gets them. */
export function showRerolls(message, html) {
    const found = rerollsOn(message);
    if (!found) return;
    const box = document.createElement("div");
    box.className = "swse-rerolls";
    box.dataset.messageId = message.id;
    for (const offer of found.offers) {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.swseAction = "reroll";
        button.dataset.offer = offer.key;
        button.dataset.keep = offer.keep;
        const icon = document.createElement("i");
        icon.className = "fa-solid fa-dice-d20";
        const text = document.createElement("span");
        const title = document.createElement("b");
        title.textContent = `Reroll: ${offer.name.replace(/ \([^()]*(?:Talent Tree|Near-Human)\)$/i, "")}${offer.through ? `, with ${offer.through.replace(/ \([^()]*Talent Tree\)$/i, "")}` : ""}`;
        const detail = document.createElement("small");
        detail.textContent = capital([
            offer.when, offer.force ? "costs a Force Point" : "", offer.cost ? `costs ${offer.cost}` : "",
            offer.bonus ? `+${bonusOf(found.actor, offer)} on the reroll` : "", keepText(offer.keep)
        ].filter(t => !!t).join("; "));
        text.append(title, detail);
        button.append(icon, text);
        box.append(button);
    }
    (html.querySelector(".message-content") ?? html).append(box);
}

/** Take the buttons away from cards whose moment has passed. */
export function tidyRerolls() {
    for (const box of document.querySelectorAll(".swse-rerolls[data-message-id]")) {
        const message = game.messages.get(box.dataset.messageId);
        const context = rollContext(message);
        if (!context || !isOpen(message, context)) box.remove();
    }
}

export function bonusOf(actor, {bonus}) {
    if (!bonus) return 0;
    return bonus === "str" ? Math.max(Number(actor.system.abilities?.str?.mod) || 0, 1) : bonus;
}

/** Pay for a reroll and write down that it was used. @return {Promise<object>} what the new card remembers of it */
export async function payForReroll(actor, offer) {
    if (offer.force) await actor.safeUpdate({"system.forcePoints": actor.forcePoints.quantity - 1});
    if (["encounter", "day"].includes(offer.per)) {
        const uses = usesOf(actor, actor.items.get(offer.item));
        if (uses) await markUsed(actor, uses, offer.option ? {name: offer.option} : null);
    }
    const fight = fightOf(actor);
    return {
        key: offer.key, item: offer.item, actor: actor.uuid, name: offer.name, text: `Rerolled with ${offer.name}: ${keepText(offer.keep)}.`,
        ...(fight ? {combat: fight.id, round: fight.round, turn: fight.turn} : {})
    };
}

/** What a reroll brings with it, once both results are known. */
export async function afterReroll(actor, offer, {before, after}) {
    if (offer.refund && after === 20) await actor.safeUpdate({"system.forcePoints": actor.forcePoints.quantity + 1});
    if (offer.after === "gambit") {
        const changes = [{key: "reflexDefenseBonus", type: "add", value: before === 1 ? "-5" : "-2"}];
        await startOngoing(actor, effectData(actor, actor.items.get(offer.item), {},
            {spec: {give: {changes}}, choice: null, lasting: {ending: "nextTurnEnd", self: true}, text: ""}));
    }
}
