import {applyChoices, promptRoll, wantsDialog} from "./roll-dialog.mjs";
import {checkCard, postCard} from "../chat/cards.mjs";
import {naturalD20} from "./roll-parts.mjs";
import {getInheritableAttribute} from "../attribute-helper.mjs";
import {skillBoosts, useUpBoosts} from "../ability-use/active-boosts.mjs";
import {powerContext, usePower} from "../ability-use/powers.mjs";
import {defaultChoices, resolveOptions} from "./feat-options.mjs";

/** Build a d20 roll that remembers where each bonus comes from. */
function checkRoll(formula, modifiers) {
    const plain = new Roll(formula);
    if (plain.terms[0]?.faces !== 20 || !modifiers?.length) return plain;
    // Only trust the list of bonuses when it adds up to the number on the sheet.
    const sum = modifiers.reduce((total, m) => total + m.value, 0);
    const flat = plain.terms.slice(1).reduce((state, term) => {
        if (term.operator) return {...state, sign: term.operator === "-" ? -state.sign : state.sign};
        return {total: state.total + state.sign * term.number, sign: 1};
    }, {total: 0, sign: 1}).total;
    if (sum !== flat) return plain;
    const {OperatorTerm, NumericTerm} = foundry.dice.terms;
    return Roll.fromTerms([plain.terms[0], ...modifiers.filter(m => m.value).flatMap(m => [
        new OperatorTerm({operator: m.value < 0 ? "-" : "+"}),
        new NumericTerm({number: Math.abs(m.value), options: {flavor: m.label}})
    ])]);
}

/** Exceptional Skill: a die of 2 to 7 counts as an 8. */
function raiseToEight(roll) {
    const natural = naturalD20(roll);
    if (natural <= 1 || natural >= 8) return false;
    const die = roll.terms.find(t => t.faces === 20);
    die.results = [{result: 8, active: true}];
    roll._total = roll._evaluateTotal();
    return true;
}

/**
 * Roll a skill, ability or other check and post its card.
 * @param options.actor {SWSEActor}
 * @param options.title {string}
 * @param options.formula {string}
 * @param options.modifiers {{label: string, value: number}[]} what the bonus is made of
 * @param options.item {SWSEItem} a Force power, when the check is made to use one
 * @param options.dcHidden {boolean} only the GM may see the DC and whether it was reached
 * @param options.request {string} the id of the chat message in which the GM asked for this check
 * @return {Promise<{message: ChatMessage, roll: Roll}|null>} null when the player closed the window
 */
export async function rollCheck({actor, title, subtitle, formula, modifiers = [], notes = [], item, dc, dcHidden = false, request, skipDialog = false}) {
    const base = checkRoll(formula, modifiers);
    const isCheck = base.terms[0]?.faces === 20;
    const options = isCheck ? skillBoosts(actor, title) : [];
    let picked = null;
    if (isCheck && !skipDialog && wantsDialog("check")) {
        picked = await promptRoll({title, roll: base, options, dc: dcHidden ? undefined : dc ?? ""});
        if (!picked) return null;
    }
    const chosen = picked?.options ?? defaultChoices(options);
    const extras = resolveOptions(options, chosen).attack;
    const roll = applyChoices(base, extras.length ? {...picked, extras: [...extras, ...(picked?.extras ?? [])]} : picked);
    await roll.evaluate();
    await useUpBoosts(actor, options, chosen);

    notes = [...notes].filter(note => !!note);
    const exceptional = getInheritableAttribute({entity: actor, attributeKey: "exceptionalSkill", reduce: "VALUES_TO_LOWERCASE"});
    const raises = isCheck && exceptional.includes(`${title}`.toLowerCase());
    if (raises && raiseToEight(roll)) notes.push("Exceptional Skill");

    const context = {
        type: isCheck ? "check" : "roll",
        actorUuid: actor.uuid,
        itemUuid: item?.uuid,
        title: item?.name ?? title,
        subtitle: subtitle ?? (item ? title : (isCheck ? "Check" : "Roll")),
        img: item?.img ?? actor.token?.texture?.src ?? actor.img,
        notes,
        dc: picked?.dc ?? (Number.isFinite(dc) ? dc : null),
        ...(dcHidden ? {dcHidden} : {}),
        ...(request ? {request} : {}),
        ...(item?.type === "forcePower" ? {targets: [...game.user.targets].map(t => t.actor?.uuid).filter(uuid => !!uuid)} : {}),
        raises,
        messageMode: picked?.messageMode
    };
    const message = await postCard({actor, token: actor.token, ...await buildCheck(roll, context), messageMode: picked?.messageMode});
    if (item?.type === "forcePower") await usePower(context, {quiet: true});
    return {message, roll};
}

/** The parts of a check message that depend on the roll. */
export async function buildCheck(roll, context) {
    const item = context.itemUuid ? fromUuidSync(context.itemUuid) : null;
    if (item?.type === "forcePower") {
        Object.assign(context, item.checkResults(roll.total), powerContext(fromUuidSync(context.actorUuid), item, roll.total, context.power?.spent));
    }
    context.roll = JSON.stringify(roll.toJSON());
    return {content: await checkCard(context, roll), rolls: [roll], flags: context};
}

/** Initiative goes to the combat tracker while the character is in the fight, and to chat otherwise. */
export function isInCombat(actor) {
    return !!game.combat?.combatants.some(c => c.actor === actor || (!actor.isToken && c.actorId === actor.id));
}

/** Use the Force for a power. */
export function rollForcePower(actor, item, options = {}) {
    const variable = "@UseTheForce";
    return rollCheck({
        actor, item, title: "Use the Force",
        formula: actor.resolvedVariables.get(variable) ?? "1d20",
        modifiers: actor.resolvedModifiers.get(variable),
        notes: actor.resolvedNotes.get(variable) ?? [],
        ...options
    });
}
