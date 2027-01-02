import {attackFromContext, damageOf} from "../actor/attack/strike.mjs";
import {canFight, inSight, squaresBetween} from "../actor/nearby.mjs";
import {fightOf} from "../active-effect/effect-ending.mjs";
import {getInheritableAttribute} from "../attribute-helper.mjs";
import {findSkill} from "../party/party-check.mjs";
import {diceIn, naturalD20} from "../roll/roll-parts.mjs";
import {markUsed, usesOf} from "./ability-use.mjs";
import {effectData, startOngoing} from "./grants.mjs";
import {itemRerolls} from "./item-rolls.mjs";
import {plainText} from "./limits.mjs";
import {AGAINST_ENEMIES, FOR_ALLIES, keepText, rerollsFor, skillName} from "./reroll-rules.mjs";

/**
 * The buttons under a roll for what lets it be rolled again: an ability of whoever rolled, of an ally, or of somebody it
 * is against. By the book this is declared right after the roll and before anything comes of it, so only a character's
 * newest roll has them, until its damage is rolled or applied.
 */

const ROLLS = ["check", "attack-roll", "damage-roll"];
const SUCCESSES = ["hit", "critical", "evaded"];

const documentFrom = uuid => {
    try {
        return uuid ? fromUuidSync(uuid) : null;
    } catch {
        return null;
    }
};
const actorOf = uuid => {
    const document = documentFrom(uuid);
    return document?.documentName === "Token" ? document.actor : document;
};

/** What a card was made from. Foundry posts initiative itself, so for that it is put together here. */
export function rollContext(message) {
    const context = message?.flags?.sagaedition?.context;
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

/** Every reroll that led to this card. */
const historyOf = context => [...(context?.rerolls ?? []), ...(context?.damage?.rerolls ?? [])];

/* -------------------------------------------- */
/*  What was rolled                             */
/* -------------------------------------------- */

/** Whose abilities count: on a vehicle those of the crew. A crew without names is no character, and then it is the vehicle. */
function rollerOf(context, attack) {
    const real = person => person?.documentName === "Actor" ? person : null;
    if (attack) return real(attack.operator) ?? attack.actor;
    const actor = actorOf(context.actorUuid);
    const position = /\((pilot|copilot|commander|system operator|engineer)\)$/i.exec(context.title ?? "");
    if (!position || !actor?.crew) return actor;
    const name = position[1].toLowerCase() === "system operator" ? "Systems Operator" : position[1].titleCase();
    const crew = actor.crew.crewman(name);
    return real(crew) ?? actor;
}

function weaponOf(attack, context) {
    const melee = attack.effectiveRange === "Melee Weapons";
    const name = `${attack.item.name}`.toLowerCase();
    return {
        name, melee, ranged: !melee, unarmed: !!attack.isUnarmed, vehicle: attack.item.type === "vehicleSystem", fullAttack: !!context.fullAttack,
        lightsaber: /lightsaber/.test(`${name} ${attack.item.system?.subtype ?? ""}`.toLowerCase())
    };
}

/** Whether an attack missed. A player only knows when the card says so. `uuid` asks about one of the targets. */
function missed(context, user, uuid) {
    const outcomes = (context.outcomes ?? []).filter(o => !uuid || o.uuid === uuid);
    if ((context.showTargets || user.isGM) && outcomes.length) return !outcomes.some(o => SUCCESSES.includes(o.outcome));
    return context.autoMiss ? true : null;
}

function describeCheck(context, actor, total, user) {
    const item = documentFrom(context.itemUuid);
    const power = item?.type === "forcePower" ? item : null;
    const defending = /\b(block|deflect)\b/i.test(context.title) && context.subtitle === "Use the Force";
    const skill = power || defending ? "use the force" : skillName(context.title);
    const data = findSkill(actor, skill);
    const known = Number.isFinite(context.dc) && (!context.dcHidden || user.isGM);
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

const itemsOf = actor => actor.items.filter(i => ["feat", "talent", "trait"].includes(i.type)).map(i => ({
    id: i.id, name: i.name, type: i.type, rerolls: itemRerolls(i),
    choices: [...Object.values(i.system.selectedChoices ?? {}), /\((.*)\)$/.exec(i.finalName ?? "")?.[1]].filter(c => !!c).map(c => `${c}`),
    active: actor.effects.some(e => !e.disabled && e.flags?.sagaedition?.ongoing === i.uuid)
}));

/* -------------------------------------------- */
/*  Who is where                                */
/* -------------------------------------------- */

const tokensFor = (scene, uuid) => scene?.tokens.filter(t => t.actor?.uuid === uuid || t.uuid === uuid) ?? [];

function placeOf(message, context) {
    const scene = game.scenes.get(message.speaker.scene) ?? canvas.scene;
    const token = scene?.tokens.get(message.speaker.token) ?? tokensFor(scene, context.actorUuid)[0] ?? null;
    // Walls and distances are only known for the map that is open.
    return {scene, token, open: !!scene && scene === canvas.scene && canvas.ready};
}

/** The characters aboard a vehicle. */
const aboard = vehicle => (vehicle?.actorLinks ?? []).map(link => ({actor: game.actors.get(link.id), position: link.position}))
    .filter(({actor}) => ["character", "npc"].includes(actor?.type));

/** Everybody on the side of this token, also those who sit in a vehicle. */
function friendsOf(token) {
    const found = new Map();
    for (const other of token.parent.tokens) {
        if (other.hidden || other.disposition !== token.disposition || !other.actor) continue;
        const people = ["character", "npc"].includes(other.actor.type) ? [{actor: other.actor}] : aboard(other.actor);
        for (const {actor, position} of people) {
            if (!canFight(actor)) continue;
            const pilot = position === "Pilot";
            if (!found.has(actor.uuid) || pilot) found.set(actor.uuid, {actor, token: other, pilot});
        }
    }
    return [...found.values()];
}

/* -------------------------------------------- */
/*  What is left                                */
/* -------------------------------------------- */

/** What was done with an ability in this fight is read from the cards, so there is nothing to keep track of. */
function usedInFight(item, actor) {
    const fight = fightOf(actor);
    if (!fight) return [];
    return game.messages.contents.flatMap(m => historyOf(m.flags?.sagaedition?.context)).filter(r => r.item === item && r.combat === fight.id)
        .map(r => ({...r, thisRound: r.round === fight.round, thisTurn: r.round === fight.round && r.turn === fight.turn}));
}

function isLeft(holder, offer, actor, targets) {
    if (offer.force && !(holder.forcePoints?.quantity > 0)) return false;
    const mine = list => list.filter(r => r.actor === holder.uuid);
    if (offer.per === "round") return !mine(usedInFight(offer.item, actor)).some(r => r.thisRound);
    if (offer.per === "turn") return !mine(usedInFight(offer.item, actor)).some(r => r.thisTurn);
    if (offer.each) return !mine(usedInFight(offer.item, actor)).some(r => r.by === actor.uuid);
    if (offer.group) {
        const before = mine(usedInFight(offer.item, actor));
        if (before.length) return before.every(r => r.by !== actor.uuid && r.targets?.some(t => targets.includes(t)));
    } else if (!offer.per) return true;
    const uses = usesOf(holder, holder.items.get(offer.item));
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
        // The attacks of one full attack and their damage can each be rolled again.
        return !!context.volley && other.volley === context.volley;
    }
    return true;
}

/* -------------------------------------------- */
/*  Which buttons                               */
/* -------------------------------------------- */

function ownOffers(actor, roll) {
    const seen = new Set();
    return rerollsFor(itemsOf(actor), roll).filter(offer => {
        // The same trait twice, from a species and from a template, is still one trait.
        const same = `${offer.name}.${offer.keep}.${offer.when ?? ""}.${offer.force ?? ""}`;
        if (!offer.per && seen.has(same)) return false;
        seen.add(same);
        return true;
    }).map(offer => ({...offer, holder: actor, side: "own"}));
}

function allyOffers(actor, roll, place, targets) {
    if (!place.token) return [];
    const own = itemsOf(actor);
    const friends = friendsOf(place.token);
    const aimedAt = targets.flatMap(uuid => tokensFor(place.scene, uuid));
    const reaches = (offer, {actor: holder, token, pilot}) => {
        const self = holder.uuid === actor.uuid;
        if (self && !offer.group) return false;
        if (offer.pilot && !pilot) return false;
        if (offer.holderTurn && fightOf(holder)?.combatant?.actor?.uuid !== holder.uuid) return false;
        if (offer.hazed) {
            const haze = holder.items.find(i => i.name === "Force Haze")?.uuid;
            if (!haze || !actor.effects.some(e => !e.disabled && e.flags?.sagaedition?.ongoing === haze)) return false;
        }
        if (offer.group && !aimedAt.length) return false;
        // Whoever clicked has the map open and has checked the rest.
        if (!place.open) return true;
        if (offer.within && token !== place.token && squaresBetween(token, place.token) > offer.within) return false;
        if (offer.sight && token !== place.token && !inSight(token, place.token)) return false;
        if (!offer.group) return true;
        const sees = other => aimedAt.some(target => inSight(other, target));
        return sees(token) && (!self || friends.some(f => f.actor.uuid !== actor.uuid && sees(f.token)));
    };
    return friends.flatMap(friend => rerollsFor(itemsOf(friend.actor), roll, {table: FOR_ALLIES, own})
        .filter(offer => reaches(offer, friend))
        .map(offer => ({...offer, key: `${friend.actor.uuid}.${offer.key}`, holder: friend.actor, side: "ally"})));
}

/** What this user's characters can do about a roll against them. */
function defenderOffers(context, actor, roll, user) {
    const attack = context.type === "attack-roll";
    const uuids = attack ? context.ranges.flatMap(r => r.targets).filter(t => !t.totalCover).map(t => t.uuid) : (roll.power ? context.targets ?? [] : []);
    const offers = new Map();
    for (const uuid of uuids) {
        const target = actorOf(uuid);
        const people = ["character", "npc"].includes(target?.type) ? [target] : aboard(target).map(a => a.actor);
        for (const holder of people) {
            if (holder.uuid === actor?.uuid || !canFight(holder) || !isInCharge(holder, user)) continue;
            const facts = attack ? {...roll, failed: missed(context, user, uuid)} : roll;
            for (const offer of rerollsFor(itemsOf(holder), facts, {table: AGAINST_ENEMIES})) {
                const key = `${holder.uuid}.${offer.key}`;
                offers.set(key, {...offer, key, holder, side: "enemy"});
            }
        }
    }
    return [...offers.values()];
}

/** The player of a character, or the GM when there is none at the table. */
function isInCharge(actor, user) {
    if (!actor.testUserPermission(user, "OWNER")) return false;
    return !user.isGM || !game.users.some(u => u.active && !u.isGM && actor.testUserPermission(u, "OWNER"));
}

/**
 * @param user {User} for whom, because the GM's client checks what a player asks for
 * @return {{actor: SWSEActor, targets: string[], offers: object[]}|null} each offer also has `holder`, whose ability it is,
 *     and `side`: "own", "ally" or "enemy"
 */
export function rerollsOn(message, user = game.user) {
    const context = rollContext(message);
    if (!ROLLS.includes(context?.type) || !context.roll || !isOpen(message, context)) return null;
    const isDamage = context.type === "damage-roll";
    const damage = damageOf(context);
    // Cards from before damage could be rolled again don't know enough.
    if (isDamage && !damage.source) return null;
    const attack = context.type === "check" ? null : attackFromContext(isDamage ? damage.source : context);
    if (context.type !== "check" && !attack) return null;
    const actor = rollerOf(context, attack);
    if (!actor?.items) return null;
    const mine = message.author === user && !!actorOf(context.actorUuid)?.testUserPermission(user, "OWNER") && actor.testUserPermission(user, "OWNER");
    const place = placeOf(message, context);
    const targets = attack ? (isDamage ? damage.source : context).ranges.flatMap(r => r.targets).map(t => t.uuid) : [];
    const offers = [];

    if (!isDamage && !damage?.rerolls?.length) {
        const d20 = Roll.fromJSON(context.roll);
        const roll = {
            ...(attack ? {skill: null, weapon: weaponOf(attack, context), failed: missed(context, user)} : describeCheck(context, actor, d20.total, user)),
            natural: naturalD20(d20), forcePoint: !!context.forcePoint
        };
        if (mine) offers.push(...ownOffers(actor, roll), ...allyOffers(actor, roll, place, targets));
        offers.push(...defenderOffers(context, actor, roll, user));
    }
    if (mine && damage?.source && damage.roll && (isDamage || missed(context, user) !== true)) {
        const dice = diceIn(Roll.fromJSON(damage.roll));
        const beside = target => friendsOf(place.token).some(f => f.token !== place.token && f.actor.uuid !== actor.uuid && squaresBetween(f.token, target) === 1);
        const alliesBeside = place.open && !!place.token && targets.flatMap(uuid => tokensFor(place.scene, uuid)).some(beside);
        if (dice) offers.push(...ownOffers(actor, {skill: "damage", weapon: {...weaponOf(attack, context), dice, alliesBeside}}));
    }
    const used = new Set(historyOf(context).map(r => r.key));
    const left = offers.filter(offer => !used.has(offer.key) && isLeft(offer.holder, offer, actor, targets));
    return left.length ? {actor, targets, offers: left} : null;
}

const capital = text => text.charAt(0).toUpperCase() + text.slice(1);
const shortName = name => name.replace(/ \([^()]*(?:Talent Tree|Near-Human)\)$/i, "");
const dieText = "rolls the lowest die again; the new one counts, even if it is worse";

/**
 * Put the buttons under a card, for whoever can use them.
 * @param onClick {function(Event)}
 */
export function showRerolls(message, html, onClick) {
    let found;
    try {
        found = rerollsOn(message);
    } catch (error) {
        // The rest of the card has to work without them.
        console.error("SWSE | could not work out the rerolls for a card", error);
    }
    html.querySelector(".swse-rerolls")?.remove();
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
        const whose = {ally: ` from ${offer.holder === found.actor ? "you" : offer.holder.name}`, enemy: ` (${offer.holder.name})`}[offer.side] ?? "";
        title.textContent = `${offer.side === "enemy" ? "Make them reroll" : "Reroll"}: ${shortName(offer.name)}${offer.through ? `, with ${shortName(offer.through)}` : ""}${whose}`;
        const detail = document.createElement("small");
        detail.textContent = capital([
            offer.when, offer.check?.text, offer.force ? "costs a Force Point" : "", offer.cost ? `costs ${offer.cost}` : "",
            offer.bonus ? `+${bonusOf(found.actor, offer)} on the reroll` : "", offer.die ? dieText : keepText(offer.keep)
        ].filter(t => !!t).join("; "));
        text.append(title, detail);
        button.append(icon, text);
        button.addEventListener("click", onClick);
        box.append(button);
    }
    (html.querySelector(".message-content") ?? html).append(box);
}

/** Take away the buttons whose moment has passed or that are used up. */
export function tidyRerolls() {
    clearTimeout(waiting);
    waiting = setTimeout(tidy, 50);
}

let waiting;

function tidy() {
    for (const box of document.querySelectorAll(".swse-rerolls[data-message-id]")) {
        const keys = new Set(rerollsOn(game.messages.get(box.dataset.messageId))?.offers.map(o => o.key));
        for (const button of [...box.children]) if (!keys.has(button.dataset.offer)) button.remove();
        if (!box.children.length) box.remove();
    }
}

/* -------------------------------------------- */
/*  Using one                                   */
/* -------------------------------------------- */

export function bonusOf(actor, {bonus}) {
    if (!bonus) return 0;
    return bonus === "str" ? Math.max(Number(actor.system.abilities?.str?.mod) || 0, 1) : bonus;
}

/** Pay for a reroll and write down that it was used. @return {Promise<object>} what the new card remembers of it */
export async function payForReroll({actor, targets}, offer) {
    const {holder} = offer;
    if (offer.force) await holder.safeUpdate({"system.forcePoints": holder.forcePoints.quantity - 1});
    if (["encounter", "day"].includes(offer.per) || offer.group) {
        const uses = usesOf(holder, holder.items.get(offer.item));
        // All who use Triangulate share one use.
        if (uses && !(offer.group && uses.left === 0)) await markUsed(holder, uses, offer.option ? {name: offer.option} : null);
    }
    if (offer.ends) {
        const item = holder.items.get(offer.item);
        const ids = holder.effects.filter(e => e.flags?.sagaedition?.ongoing === item?.uuid).map(e => e.id);
        if (ids.length) await holder.deleteEmbeddedDocuments("ActiveEffect", ids);
    }
    const fight = fightOf(actor);
    const name = shortName(offer.name);
    const how = {
        own: `Rerolled with ${name}`, enemy: `${holder.name} made them reroll with ${name}`,
        ally: `Rerolled with ${name}${holder === actor ? "" : ` from ${holder.name}`}`
    }[offer.side];
    return {
        key: offer.key, item: offer.item, actor: holder.uuid, by: actor.uuid, name: offer.name, targets,
        text: `${how}: ${offer.die ? "the lowest die, and the new one counts" : keepText(offer.keep)}.`,
        ...(fight ? {combat: fight.id, round: fight.round, turn: fight.turn} : {})
    };
}

/** What a reroll brings with it, once both results are known. */
export async function afterReroll(offer, {before, after}) {
    const {holder} = offer;
    if (offer.refund && after === 20) await holder.safeUpdate({"system.forcePoints": holder.forcePoints.quantity + 1});
    if (offer.after === "gambit") {
        const changes = [{key: "reflexDefenseBonus", type: "add", value: before === 1 ? "-5" : "-2"}];
        await startOngoing(holder, effectData(holder, holder.items.get(offer.item), {},
            {spec: {give: {changes}}, choice: null, lasting: {ending: "nextTurnEnd", self: true}, text: ""}));
    }
}
