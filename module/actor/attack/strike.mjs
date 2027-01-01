import {Attack, outOfRange} from "./attack.mjs";
import {getInheritableAttribute} from "../../attribute-helper.mjs";
import {
    applyChoices as chooseModifiers,
    promptRoll,
    wantsDialog
} from "../../roll/roll-dialog.mjs";
import {attackOutcome, naturalD20, OUTCOMES, shareOfDamage} from "../../roll/roll-parts.mjs";
import {attackCard, damageCard, postCard} from "../../chat/cards.mjs";
import {defaultChoices, proneTarget, resolveOptions} from "../../roll/feat-options.mjs";
import {attackHitEffects, attackOptions, endTotalDefense, evadesAreas, hasFeat, rememberOptions} from "./attack-options.mjs";
import {hasStatus, isDeniedDexterity} from "../situation.mjs";
import {coverOf} from "../cover.mjs";
import {concealmentOf} from "../concealment.mjs";
import {tokenOf} from "../nearby.mjs";
import {guardsAgainst, useUpBoosts} from "../../ability-use/active-boosts.mjs";
import {capitalShipPenalty, knownSize} from "../size.mjs";
import {specialKind} from "../../roll/special-damage.mjs";
import {IMPROVED_COVER} from "../../roll/cover-rules.mjs";

/**
 * Attacks in two steps: the attack roll is a chat card of its own, and damage is rolled from that card. The card keeps
 * everything needed to do so in its flags, so it still works after a reload and for the GM.
 */

/** An Archaic Vehicle's weapons can't score critical hits against modern vehicles. */
function isArchaic(actor) {
    return getInheritableAttribute({entity: actor, attributeKey: "criticalHits", reduce: "VALUES"})
        .some(value => `${value}`.toLowerCase() === "false");
}

function targetData(actor, attack, {tokens = [], burst} = {}) {
    const token = tokens.find(t => t.actor === actor) ?? actor.token ?? tokenOf(actor);
    const melee = attack.effectiveRange === "Melee Weapons";
    const cover = coverOf(attack.actor, token, actor, {melee, burst});
    const denied = isDeniedDexterity(actor);
    const guards = guardsAgainst(actor, [attack.actor, attack.parent, attack.operator], denied);
    return {
        uuid: actor.uuid,
        name: token?.name ?? actor.name,
        token: token?.id,
        vehicle: ["vehicle", "npc-vehicle"].includes(actor.type),
        defense: (actor.system.defense?.reflex?.total ?? 10) + cover.extra + guards.reduce((sum, guard) => sum + guard.value, 0),
        flatFooted: (actor.system.defense?.reflex?.defenseModifiers?.[0]?.total ?? NaN) + cover.extra || undefined,
        cover: cover.bonus,
        coverFromAllies: cover.fromAllies,
        totalCover: cover.total,
        concealed: concealmentOf(attack.actor, token, actor, {melee}),
        safeInCover: hasFeat(actor, "Advantageous Cover"),
        denied,
        prone: hasStatus(actor, "prone"),
        evasion: evadesAreas(actor),
        ionHarmless: !actor.isAffectedByIon,
        archaic: isArchaic(actor),
        size: knownSize(actor),
        conditional: getInheritableAttribute({
            entity: actor,
            attributeKey: ["reflexDefenseBonus"],
            attributeFilter: attr => !!attr.modifier,
            reduce: "VALUES"
        }).map(value => `${value}`).concat(guards.map(guard => `${guard.label}: +${guard.value} Reflex Defense`))
    };
}

/** What the attacker chose can take a target's cover or its Dexterity bonus away. */
function adjustDefenses(ranges, {ignoresCover, deniesDexterity}) {
    return ranges.map(group => ({...group, targets: group.targets.map(target => {
        const next = {...target, conditional: [...target.conditional]};
        if (deniesDexterity && !target.denied) {
            next.denied = true;
            next.defense = Math.min(target.defense, target.flatFooted ?? target.defense);
            next.conditional.push("Without its Dexterity bonus");
        }
        if (ignoresCover && target.cover) {
            next.defense -= target.cover;
            next.cover = 0;
            next.coverIgnored = true;
        }
        return next;
    })}));
}

/** A point-defense weapon has that as an attached part, as an upgrade, or in its name. */
function isPointDefense(weapon) {
    const attached = (weapon.system?.items ?? []).map(entry => weapon.parent?.items.get(entry?._id ?? entry)?.name ?? entry?.name);
    return [weapon.name, ...attached, ...(weapon.effects ?? []).map(effect => effect.name)].some(name => /point[- ]defense/i.test(name ?? ""));
}

/** The ship whose weapon this is, as capitalShipPenalty() wants it. */
function shipOf(attack) {
    if (attack.item?.type !== "vehicleSystem") return {};
    const ship = attack.item.parent;
    return {attacker: knownSize(ship), pointDefense: isPointDefense(attack.item)};
}

/** Everybody at the table can see who stands behind what, so this is not only for the GM. */
function coverNote({cover, totalCover, coverIgnored, safeInCover, coverFromAllies}, area) {
    if (totalCover) return "Total cover: out of reach";
    if (coverIgnored) return "Cover ignored";
    if (!cover) return "";
    if (coverFromAllies) return `Command Cover: +${cover} Reflex Defense`;
    const spared = area ? (safeInCover ? ", no damage from area attacks" : ", no damage on a miss") : "";
    return `${cover >= IMPROVED_COVER ? "Improved cover" : "Cover"}: +${cover} Reflex Defense${spared}`;
}

/** What only counts for some of the targets, so that it is not part of the roll. */
function situate(ranges, {melee, area, proneInRoll, ship}) {
    return ranges.map(group => ({...group, targets: group.targets.map(target => {
        const next = {...target, conditional: [...target.conditional]};
        if (target.prone && !proneInRoll) {
            next.bonus = proneTarget(melee);
            next.conditional.push(`Prone: ${melee ? "+5" : "-5"} to hit`);
        }
        // An area attack is aimed at a place, which nothing conceals.
        if (target.concealed?.note && !area) {
            if (target.concealed.bonus) next.bonus = (next.bonus ?? 0) + target.concealed.bonus;
            next.conditional.push(target.concealed.note);
        }
        const tooSmall = capitalShipPenalty({...ship, target: target.size});
        if (tooSmall) {
            next.bonus = (next.bonus ?? 0) + tooSmall;
            next.conditional.push(`Small target for a capital ship: ${tooSmall} to hit`);
        }
        if (area && target.evasion) next.conditional.push("Evasion");
        next.coverNote = coverNote(target, area);
        return next;
    })}));
}

/** Targets grouped by their range category, because range changes both the attack and the damage. */
async function targetsByRange(attack) {
    const single = attack.targetType.type === Attack.TARGET_TYPES.SINGLE_TARGET;
    // One target and none selected: roll anyway, and let the player choose the range.
    if (single && !game.user.targets.size) return [];
    const groups = [];
    for (const {actors, location, tokens, burst} of await attack.targetedActors()) {
        const {penalty, range} = await attack.getDistanceModifier(attack.actor, location);
        let group = groups.find(g => g.range === range);
        if (!group) groups.push(group = {range, penalty, targets: [], burst: !!burst});
        // Where it went off, for the animation
        if (burst) (group.blasts ??= []).push(burst);
        group.targets.push(...actors.map(actor => targetData(actor, attack, {tokens, burst})));
    }
    return groups.length ? groups : [{range: "", penalty: 0, targets: []}];
}

function rangeChoices(attack, {withPenalty = true} = {}) {
    const table = CONFIG.SWSE.Combat.range[attack.range];
    if (!table || attack.range === "Melee Weapons") return [];
    return Object.entries(table).map(([key, details], i) => {
        const {range, penalty} = attack.rangePenalty(details.low);
        return {range, penalty, selected: i === 0, label: `${key.titleCase()} (${details.string})${penalty && withPenalty ? ` ${penalty}` : ""}`};
    }).filter(choice => choice.range.toLowerCase() !== outOfRange);
}

const isOutOfRange = range => `${range}`.toLowerCase() === outOfRange;

/** Work out every group's own total, and what it means for each target. */
export function resolveGroups(attack, roll, context) {
    const ion = specialKind(attack.type) === "ion";
    const archaic = !!attack.parent && attack.parent !== attack.operator && isArchaic(attack.parent);
    return context.ranges.map(({range, penalty, targets}) => {
        const variant = attack.makeVariantRoll(roll, {range}, penalty);
        return {
            range,
            roll: variant,
            targets: targets.map(target => {
                const total = variant.total + (target.bonus ?? 0);
                return {
                    ...target,
                    margin: total - target.defense,
                    outcome: attackOutcome({
                        total, defense: target.defense, evasion: target.evasion, cover: !!target.cover && !target.coverFromAllies, outOfReach: !!target.totalCover, safeInCover: !!target.safeInCover,
                        harmlessMiss: ion && !!target.ionHarmless,
                        autoHit: context.autoHit, autoMiss: context.autoMiss, critical: context.critical && !(archaic && target.vehicle && !target.archaic),
                        area: context.area
                    })
                };
            })
        };
    });
}

function readDie(attack, roll, area) {
    const natural = naturalD20(roll);
    return {
        autoHit: natural === 20,
        autoMiss: attack.isAutomaticMiss(natural),
        critical: !area && attack.isCritical(natural)
    };
}

/** @return {Attack} the attack a card was made for, or undefined when the weapon or its owner is gone */
export function attackFromContext(context) {
    const attack = Attack.fromJSON(context.attack);
    attack.hands = context.hands;
    attack.burst = context.burst;
    attack.temporaryChanges = context.changes ?? [];
    return attack.actor && attack.item ? attack : undefined;
}

/** The parts of an attack message that depend on the roll. Used for a new attack and again for a reroll. */
export async function buildAttack(attack, roll, context) {
    Object.assign(context, readDie(attack, roll, context.area));
    context.roll = JSON.stringify(roll.toJSON());
    const groups = resolveGroups(attack, roll, context);
    context.outcomes = groups.flatMap(g => g.targets.map(t => ({uuid: t.uuid, outcome: t.outcome, margin: t.margin})));
    // With one range the card and the message show the same total.
    return {content: await attackCard(context, groups), rolls: [groups.length === 1 ? groups[0].roll : roll]};
}

/**
 * Roll one attack and post its card.
 * @param options.changes {{key: string, value: string}[]} bonuses for this attack only
 * @param options.label {string} such as "Attack 1 of 2"
 * @param options.skipDialog {boolean}
 * @param options.carry {object} shared by the attacks of a full attack, so that Power Attack and the like count for all of them
 * @return {Promise<ChatMessage|null>} null when the player backed out
 */
export async function rollAttack(attack, {changes = [], label = "", skipDialog = false, carry = {}} = {}) {
    attack.temporaryChanges = changes ?? [];
    attack.burst = false;
    let area = attack.targetType.type !== Attack.TARGET_TYPES.SINGLE_TARGET;
    let ranges = await targetsByRange(attack);
    const choices = ranges.length ? [] : rangeChoices(attack);
    const base = attack.attackRoll;
    if (!base) return null;
    // Nobody can be attacked through a wall. The blast of a grenade may still reach somebody else.
    const everyone = ranges.flatMap(g => g.targets);
    if (everyone.length && everyone.every(t => t.totalCover) && !ranges.some(g => g.burst)) {
        const names = everyone.map(t => t.name).join(", ");
        ui.notifications.warn(`${names} ${everyone.length > 1 ? "have" : "has"} total cover, so ${attack.actor.name} can't attack ${everyone.length > 1 ? "any of them" : "from here"}.`);
        return null;
    }

    const options = attackOptions(attack, {remembered: carry.remembered, fullAttack: carry.fullAttack, first: !carry.volley});
    const known = ranges.length === 1 ? ranges[0] : null;
    let picked = null;
    if (!skipDialog && wantsDialog("check")) {
        const names = ranges.flatMap(g => g.targets.map(t => t.totalCover ? `${t.name} (total cover)` : (t.cover ? `${t.name} (cover +${t.cover})` : t.name)));
        picked = await promptRoll({
            title: attack.name,
            subtitle: names.length ? `Against ${names.join(", ")}` : (label || "No target selected"),
            roll: base,
            ranges: choices,
            range: known?.range ?? choices[0]?.range,
            options,
            fixed: known?.penalty ? [{label: `${known.range} range`, value: known.penalty}] : []
        });
        if (!picked) return null;
        if (known && picked.fixedOff.length) known.penalty = 0;
    }
    if (!ranges.length) {
        const range = picked?.range ?? choices[0];
        ranges = [{range: range?.range ?? "", penalty: range?.penalty ?? 0, targets: []}];
    }

    // Without the window, whatever was chosen earlier this round still counts.
    const chosen = picked?.options ?? defaultChoices(options);
    const effects = resolveOptions(options, chosen);
    if (picked) {
        carry.remembered = {...carry.remembered, twoHands: !!chosen.twoHands};
        for (const option of options.filter(o => o.lasts === "keep")) {
            const kept = effects.lasting.find(l => l.id === option.id);
            carry.remembered[option.id] = kept ? kept.amount || true : false;
        }
        await rememberOptions(attack.operator, options, effects.lasting);
    }
    await endTotalDefense(attack.operator);
    ranges = adjustDefenses(ranges, effects);
    if (effects.singleTarget) {
        area = false;
        attack.burst = true;
    }
    ranges = situate(ranges, {
        melee: attack.effectiveRange === "Melee Weapons", area, ship: shipOf(attack), proneInRoll: options.some(o => o.id === "targetProne")
    });
    // Two hands on a one-handed weapon also double the Strength bonus to damage.
    attack.hands = options.some(o => o.canGrip) && chosen.twoHands ? 2 : undefined;
    const roll = chooseModifiers(base, withExtras(picked, effects.attack));
    await roll.evaluate();
    await useUpBoosts(attack.operator, options, chosen);
    if (effects.force) await payForcePoint(attack.operator);

    const combined = game.settings.get("sagaedition", "attackAndDamageTogether");
    const item = attack.item;
    const context = {
        type: "attack-roll",
        attack: attack.toJSON,
        actorUuid: attack.actor.uuid,
        itemUuid: item.uuid,
        melee: attack.effectiveRange === "Melee Weapons",
        damageType: `${attack.type ?? ""}`,
        hands: attack.hands,
        burst: attack.burst,
        changes: attack.temporaryChanges,
        bonusDamage: effects.damage,
        hitEffects: attackHitEffects(attack, {aimed: effects.ignoresCover}),
        denied: effects.deniesDexterity,
        title: attack.name,
        subtitle: [label, area ? "Area attack" : ""].filter(s => !!s).join(" · ") || "Attack",
        img: item.img || item.actor?.img || attack.actor.img,
        tags: [attack.effectiveRange === "Melee Weapons" ? "Melee" : attack.range, ...`${attack.type ?? ""}`.split(",")]
            .map(t => `${t ?? ""}`.trim()).filter(t => !!t).distinct(),
        notes: attack.notes.map(({href, value}) => ({href, value})),
        area,
        volley: carry.volley ??= foundry.utils.randomID(),
        fullAttack: !!carry.fullAttack,
        ranges: ranges.map(r => ({...r, range: r.range ?? ""})),
        outOfRange: ranges.some(r => isOutOfRange(r.range)),
        messageMode: picked?.messageMode,
        showTargets: game.settings.get("sagaedition", "showAttackResults"),
        combined
    };
    const built = await buildAttack(attack, roll, context);
    if (combined) await addDamage(attack, context, built);
    const message = await postCard({
        actor: attack.actor, token: attack.actor.token, flags: context, messageMode: picked?.messageMode, ...built
    });
    await attack.reduceAmmunition(effects.shots);
    return message;
}

/** The attack is already on its way, so this only warns when there is no Force Point to pay with. */
async function payForcePoint(actor) {
    const {quantity} = actor.forcePoints;
    if (quantity > 0) await actor.safeUpdate({"system.forcePoints": quantity - 1});
    else ui.notifications.warn(`${actor.name} has no Force Point left to pay for this attack.`);
}

const withExtras = (picked, extras) => extras.length ? {...picked, extras: [...extras, ...(picked?.extras ?? [])]} : picked;

/** Damage from feats like Power Attack. What never counts against vehicles starts switched off when they are the target. */
function featDamage({bonusDamage = [], ranges}) {
    const targets = ranges.flatMap(r => r.targets);
    const vehicles = targets.length > 0 && targets.every(t => t.vehicle);
    return bonusDamage.map(bonus => ({...bonus, off: !!bonus.off || (!!bonus.notVehicles && vehicles)}));
}

/** What the attacker's talents will do when this damage is applied. */
function effectNotes({threshold = 0, reduction = 0, steps = [], notes = [], zeal = ""} = {}) {
    const when = {denied: "if it had no Dexterity bonus", damage: "if it takes damage", threshold: "if its Damage Threshold is reached"};
    return [
        ...(threshold ? [`Damage Threshold counts as ${threshold} lower`] : []),
        ...(reduction ? [`Damage Reduction counts as ${reduction} lower`] : []),
        ...steps.map(step => `${step.label}: one step down ${when[step.when]}${step.vehicles ? ", vehicles only" : ""}`),
        ...(zeal ? [`Inspire Zeal (${zeal}): one step further if the target moves down the condition track`] : []),
        ...notes
    ];
}

async function buildDamage(attack, attackContext, {critical, skipDialog, choices = []}) {
    let base = attack.damageRoll;
    let picked = null;
    let ranges = attackContext.ranges;
    const presets = featDamage(attackContext);
    if (!skipDialog && wantsDialog("damage")) {
        picked = await promptRoll({
            title: `${attack.name}: ${critical ? "Critical Damage" : "Damage"}`,
            subtitle: critical ? "The critical hit is applied to these" : "",
            roll: base,
            kind: "damage",
            presets,
            ranges: choices,
            range: ranges.length === 1 ? ranges[0].range : undefined
        });
        if (!picked) return null;
        if (picked.range) ranges = [{...ranges[0], range: picked.range.range}];
    } else {
        picked = withExtras(null, presets.filter(preset => !preset.off));
    }
    base = attack.processDamage(critical, chooseModifiers(base, picked), attackContext.area);
    const ones = rerollOnes(attack, base);
    await base.evaluate();
    return {...await assembleDamage(attack, {...attackContext, ranges}, base, {critical, extraNotes: ones}), messageMode: picked?.messageMode};
}

/** Talents that roll every 1 again, without anything to choose. */
function rerollOnes(attack, roll) {
    const brutal = attack.isUnarmed && hasFeat(attack.operator, "Brutal Unarmed Strike");
    const sport = /^sporting blaster pistol\b/i.test(attack.item.name) && hasFeat(attack.operator, "Sport Hunter");
    if (!brutal && !sport) return [];
    for (const term of roll.terms) {
        if (term.faces > 1) term.modifiers.unshift(sport ? "rr=1" : "r=1");
    }
    return [`${sport ? "Sport Hunter" : "Brutal Unarmed Strike"}: every 1 is rolled again`];
}

/** The damage message for a roll. Used for new damage and again for a reroll. */
async function assembleDamage(attack, attackContext, base, {critical, extraNotes = [], discarded, rerolls}) {
    const {ranges} = attackContext;
    const known = new Map((attackContext.outcomes ?? []).map(o => [o.uuid, o.outcome]));
    // Rolling damage after a miss means the table decided otherwise, so then everybody listed is hit.
    const anyHit = [...known.values()].some(o => OUTCOMES[o]?.hits);
    const groups = ranges.map(({range, targets}) => {
        const roll = attack.makeVariantRoll(base, {range});
        return {
            range,
            roll,
            targets: targets.filter(t => !anyHit || OUTCOMES[known.get(t.uuid)]?.hits).map(t => {
                let outcome = anyHit ? known.get(t.uuid) : "hit";
                if (outcome === "critical" || outcome === "hit") outcome = critical && !attackContext.area ? "critical" : "hit";
                return {uuid: t.uuid, name: t.name, denied: !!t.denied, outcome, amount: shareOfDamage(roll.total, {outcome})};
            })
        };
    }).filter(group => group.targets.length || !attackContext.outcomes?.length);
    const context = {
        type: "damage-roll",
        actorUuid: attackContext.actorUuid,
        title: attack.name,
        subtitle: critical ? "Critical damage" : "Damage",
        img: attackContext.img,
        tags: `${attack.type ?? ""}`.split(",").map(t => t.trim()).filter(t => !!t),
        damageType: attack.type ?? "",
        critical,
        effects: attackContext.hitEffects,
        denied: !!attackContext.denied,
        notes: [...effectNotes(attackContext.hitEffects), ...extraNotes],
        extraNotes,
        // What it takes to put this card together again around another roll.
        roll: JSON.stringify(base.toJSON()),
        volley: attackContext.volley ?? foundry.utils.randomID(),
        source: {
            attack: attackContext.attack ?? attack.toJSON, hands: attack.hands, burst: attack.burst, changes: attack.temporaryChanges,
            actorUuid: attackContext.actorUuid, img: attackContext.img, area: attackContext.area, ranges, outcomes: attackContext.outcomes,
            hitEffects: attackContext.hitEffects, denied: attackContext.denied, volley: attackContext.volley
        },
        discarded, rerolls,
        hasTargets: groups.some(g => g.targets.length),
        groups: groups.map(g => ({
            total: g.roll.total, targets: g.targets.map(({uuid, outcome, denied}) => ({uuid, outcome, denied}))
        }))
    };
    return {
        context,
        content: await damageCard(context, groups),
        rolls: [groups.length === 1 ? groups[0].roll : base]
    };
}

/** The damage part of a card: the card itself, or the lower half of one that has both rolls. */
export const damageOf = context => context.type === "damage-roll" ? context : context.damage;

/** @return {number} what a damage roll comes to for the first of the targets */
export function damageTotal(context, roll) {
    const {source} = damageOf(context);
    return attackFromContext(source).makeVariantRoll(roll, {range: source.ranges[0]?.range ?? ""}).total;
}

/** Rebuild a card around another damage roll. */
export async function rebuildDamage(context, roll, {discarded, rerolls}) {
    const old = damageOf(context);
    const attack = attackFromContext(old.source);
    if (!attack) return null;
    const damage = await assembleDamage(attack, old.source, roll, {critical: old.critical, extraNotes: old.extraNotes, discarded, rerolls});
    if (context.type === "damage-roll") return {content: damage.content, rolls: damage.rolls, flags: damage.context};
    const next = foundry.utils.deepClone(context);
    const built = await buildAttack(attackFromContext(next), Roll.fromJSON(next.roll), next);
    next.damage = damage.context;
    return {content: built.content + damage.content, rolls: [...built.rolls, ...damage.rolls], flags: next};
}

/** One card for both rolls, for players who prefer a single click. */
async function addDamage(attack, context, built) {
    const critical = context.critical && (!context.outcomes.length || context.outcomes.some(o => o.outcome === "critical"));
    const damage = await buildDamage(attack, context, {critical, skipDialog: true});
    context.damage = damage.context;
    built.content += damage.content;
    built.rolls.push(...damage.rolls);
}

/** Roll damage for an attack card. */
export async function rollDamage(message, {critical = false, skipDialog = false} = {}) {
    const context = message.flags?.sagaedition?.context;
    const attack = attackFromContext(context);
    if (!attack) {
        ui.notifications.warn("The weapon or character for this attack no longer exists.");
        return null;
    }
    const damage = await buildDamage(attack, context, {critical, skipDialog});
    if (!damage) return null;
    return postCard({
        actor: attack.actor, token: attack.actor.token, flags: damage.context, content: damage.content,
        rolls: damage.rolls, messageMode: damage.messageMode ?? context.messageMode
    });
}

/** Roll a weapon's damage without an attack roll, against whoever is targeted. */
export async function rollWeaponDamage(attack, {critical = false, skipDialog = false} = {}) {
    if (!attack.damageRoll) return null;
    const area = attack.targetType.type !== Attack.TARGET_TYPES.SINGLE_TARGET;
    let ranges = area ? [] : await targetsByRange(attack);
    const choices = ranges.length || area ? [] : rangeChoices(attack, {withPenalty: false}).map(c => ({...c, penalty: 0}));
    if (!ranges.length) ranges = [{range: choices[0]?.range ?? "", penalty: 0, targets: []}];
    const item = attack.item;
    // There was no attack roll to choose feats for, so offer their damage here.
    const options = attackOptions(attack);
    const known = defaultChoices(options);
    attack.hands = options.some(o => o.canGrip) && known.twoHands ? 2 : undefined;
    const bonusDamage = options.flatMap(option => resolveOptions([option], {...known, [option.id]: option.amount ? option.value : true}).damage
        .map(bonus => ({...bonus, off: !known[option.id]})));
    const damage = await buildDamage(attack, {
        bonusDamage,
        hitEffects: attackHitEffects(attack),
        actorUuid: attack.actor.uuid, img: item.img || item.actor?.img || attack.actor.img, area, ranges
    }, {critical, skipDialog, choices});
    if (!damage) return null;
    return postCard({
        actor: attack.actor, token: attack.actor.token, flags: damage.context, content: damage.content,
        rolls: damage.rolls, messageMode: damage.messageMode
    });
}

/** Rebuild an attack card around a new roll. */
export async function rebuildAttack(context, roll) {
    const attack = attackFromContext(context);
    if (!attack) return null;
    const next = foundry.utils.deepClone(context);
    const built = await buildAttack(attack, roll, next);
    if (next.combined) await addDamage(attack, next, built);
    return {...built, flags: next, actor: attack.actor};
}
