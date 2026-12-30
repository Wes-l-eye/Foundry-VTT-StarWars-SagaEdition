import {Attack, outOfRange} from "./attack.mjs";
import {getInheritableAttribute} from "../../attribute-helper.mjs";
import {
    applyChoices as chooseModifiers,
    promptRoll,
    wantsDialog
} from "../../roll/roll-dialog.mjs";
import {attackOutcome, naturalD20, OUTCOMES, shareOfDamage} from "../../roll/roll-parts.mjs";
import {attackCard, damageCard, postCard} from "../../chat/cards.mjs";
import {resolveOptions} from "../../roll/feat-options.mjs";
import {attackOptions, rememberPowerAttack} from "./attack-options.mjs";

/**
 * Attacks in two steps: the attack roll is a chat card of its own, and damage is rolled from that card. The card keeps
 * everything needed to do so in its flags, so it still works after a reload and for the GM.
 */

function targetData(actor) {
    const token = actor.token ?? [...game.user.targets].find(t => t.actor === actor)?.document;
    return {
        uuid: actor.uuid,
        name: token?.name ?? actor.name,
        vehicle: ["vehicle", "npc-vehicle"].includes(actor.type),
        defense: actor.system.defense?.reflex?.total ?? 10,
        conditional: getInheritableAttribute({
            entity: actor,
            attributeKey: ["reflexDefenseBonus"],
            attributeFilter: attr => !!attr.modifier,
            reduce: "VALUES"
        }).map(value => `${value}`)
    };
}

/** Targets grouped by their range category, because range changes both the attack and the damage. */
async function targetsByRange(attack) {
    const single = attack.targetType.type === Attack.TARGET_TYPES.SINGLE_TARGET;
    // One target and none selected: roll anyway, and let the player choose the range.
    if (single && !game.user.targets.size) return [];
    const groups = [];
    for (const {actors, location} of await attack.targetedActors()) {
        const {penalty, range} = await attack.getDistanceModifier(attack.actor, location);
        let group = groups.find(g => g.range === range);
        if (!group) groups.push(group = {range, penalty, targets: []});
        group.targets.push(...actors.map(targetData));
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
    return context.ranges.map(({range, penalty, targets}) => {
        const variant = attack.makeVariantRoll(roll, {range}, penalty);
        return {
            range,
            roll: variant,
            targets: targets.map(target => ({
                ...target,
                margin: variant.total - target.defense,
                outcome: attackOutcome({
                    total: variant.total, defense: target.defense,
                    autoHit: context.autoHit, autoMiss: context.autoMiss, critical: context.critical, area: context.area
                })
            }))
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
    attack.temporaryChanges = context.changes ?? [];
    return attack.actor && attack.item ? attack : undefined;
}

/** The parts of an attack message that depend on the roll. Used for a new attack and again for a reroll. */
export async function buildAttack(attack, roll, context) {
    Object.assign(context, readDie(attack, roll, context.area));
    context.roll = JSON.stringify(roll.toJSON());
    const groups = resolveGroups(attack, roll, context);
    context.outcomes = groups.flatMap(g => g.targets.map(t => ({uuid: t.uuid, outcome: t.outcome})));
    // With one range the card and the message show the same total.
    return {content: await attackCard(context, groups), rolls: [groups.length === 1 ? groups[0].roll : roll]};
}

/**
 * Roll one attack and post its card.
 * @param options.changes {{key: string, value: string}[]} bonuses for this attack only
 * @param options.label {string} such as "Attack 1 of 2"
 * @param options.skipDialog {boolean}
 * @param options.carry {object} shared by the attacks of a full attack, so that Power Attack counts for all of them
 * @return {Promise<ChatMessage|null>} null when the player backed out
 */
export async function rollAttack(attack, {changes = [], label = "", skipDialog = false, carry = {}} = {}) {
    attack.temporaryChanges = changes ?? [];
    const area = attack.targetType.type !== Attack.TARGET_TYPES.SINGLE_TARGET;
    let ranges = await targetsByRange(attack);
    const choices = ranges.length ? [] : rangeChoices(attack);
    const base = attack.attackRoll;
    if (!base) return null;

    const options = attackOptions(attack, {powerAttack: carry.powerAttack});
    const known = ranges.length === 1 ? ranges[0] : null;
    let picked = null;
    if (!skipDialog && wantsDialog("check")) {
        const names = ranges.flatMap(g => g.targets.map(t => t.name));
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

    // Without the window, Power Attack still counts when it was chosen earlier this round.
    const powerAttack = options.find(o => o.id === "powerAttack");
    const effects = resolveOptions(options, picked?.options ?? {powerAttack: powerAttack?.value, twoHands: powerAttack?.gripped});
    if (picked && powerAttack) {
        carry.powerAttack = {amount: Number(picked.options.powerAttack) || 0, twoHands: !!picked.options.twoHands};
        await rememberPowerAttack(attack.operator, carry.powerAttack);
    }
    // Two hands on a one-handed weapon also double the Strength bonus to damage.
    attack.hands = powerAttack?.canGrip && (picked ? picked.options.twoHands : powerAttack.gripped && powerAttack.value) ? 2 : undefined;
    const roll = chooseModifiers(base, withExtras(picked, effects.attack));
    await roll.evaluate();

    const combined = game.settings.get("swse", "attackAndDamageTogether");
    const item = attack.item;
    const context = {
        type: "attack-roll",
        attack: attack.toJSON,
        actorUuid: attack.actor.uuid,
        hands: attack.hands,
        changes: attack.temporaryChanges,
        bonusDamage: effects.damage,
        title: attack.name,
        subtitle: [label, area ? "Area attack" : ""].filter(s => !!s).join(" · ") || "Attack",
        img: item.img || item.actor?.img || attack.actor.img,
        tags: [attack.effectiveRange === "Melee Weapons" ? "Melee" : attack.range, ...`${attack.type ?? ""}`.split(",")]
            .map(t => `${t ?? ""}`.trim()).filter(t => !!t).distinct(),
        notes: attack.notes.map(({href, value}) => ({href, value})),
        area,
        ranges: ranges.map(r => ({...r, range: r.range ?? ""})),
        outOfRange: ranges.some(r => isOutOfRange(r.range)),
        messageMode: picked?.messageMode,
        showTargets: game.settings.get("swse", "showAttackResults"),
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

const withExtras = (picked, extras) => extras.length ? {...picked, extras: [...extras, ...(picked?.extras ?? [])]} : picked;

/** Damage from feats like Power Attack. What never counts against vehicles starts switched off when they are the target. */
function featDamage({bonusDamage = [], ranges}) {
    const targets = ranges.flatMap(r => r.targets);
    const vehicles = targets.length > 0 && targets.every(t => t.vehicle);
    return bonusDamage.map(bonus => ({...bonus, off: !!bonus.off || (!!bonus.notVehicles && vehicles)}));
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
    await base.evaluate();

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
                return {uuid: t.uuid, name: t.name, outcome, amount: shareOfDamage(roll.total, {outcome})};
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
        hasTargets: groups.some(g => g.targets.length),
        groups: groups.map(g => ({
            total: g.roll.total, targets: g.targets.map(({uuid, outcome}) => ({uuid, outcome}))
        }))
    };
    return {
        context,
        content: await damageCard(context, groups),
        rolls: [groups.length === 1 ? groups[0].roll : base],
        messageMode: picked?.messageMode
    };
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
    const context = message.flags?.swse?.context;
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
    const powerAttack = options.find(o => o.id === "powerAttack");
    const twoHands = !!(powerAttack?.gripped && powerAttack.value);
    attack.hands = twoHands ? 2 : undefined;
    const bonusDamage = options.flatMap(option => resolveOptions([option], {twoHands, [option.id]: option.amount ? option.value : true}).damage
        .map(bonus => ({...bonus, off: !option.amount})));
    const damage = await buildDamage(attack, {
        bonusDamage,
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
