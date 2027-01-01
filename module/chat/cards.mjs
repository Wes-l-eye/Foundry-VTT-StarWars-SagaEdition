import {describeParts, naturalD20, OUTCOMES, shortFormula, signed} from "../roll/roll-parts.mjs";

const renderTemplate = (...args) => foundry.applications.handlebars.renderTemplate(...args);
const PATH = "systems/sagaedition/templates/chat";

/** What the shared roll template needs to show a roll and, when it is opened, what went into it. */
export function rollView(roll, css = "") {
    return {
        formula: shortFormula(roll.terms),
        total: roll.total,
        css,
        dice: roll.terms.filter(term => term.faces).map(term => ({
            faces: term.faces,
            results: term.results.map(r => ({
                value: r.result,
                dropped: r.active === false || !!r.discarded,
                max: r.result === term.faces,
                min: r.result === 1
            }))
        })),
        modifiers: describeParts(roll).filter(part => !part.base).map(part => ({
            label: part.label || "Modifier", value: part.value
        }))
    };
}

const targetView = target => ({
    ...target,
    ...(OUTCOMES[target.outcome] ?? {}),
    marginText: target.margin === undefined ? "" : signed(target.margin)
});

/** The results that no longer count. Older cards have only one. */
const discardedOf = context => [context.discarded ?? []].flat();

/** The attack roll: context is the message's own sagaedition flag, see strike.mjs. */
export function attackCard(context, groups) {
    const natural = naturalD20(groups[0].roll);
    const css = natural === 20 ? "critical-success" : (context.autoMiss ? "critical-failure" : "");
    const outcomes = groups.flatMap(g => g.targets.map(t => t.outcome));
    return renderTemplate(`${PATH}/attack-card.hbs`, {
        ...context,
        groups: groups.map(group => ({
            range: group.range,
            roll: rollView(group.roll, css),
            targets: context.showTargets ? group.targets.map(targetView) : []
        })),
        discarded: discardedOf(context),
        canCrit: !context.area,
        // The button that fits the result is marked. Without a target only the die can say.
        cueDamage: outcomes.length ? outcomes.some(o => ["hit", "evaded", "half"].includes(o)) : !context.critical,
        cueCritical: outcomes.length ? outcomes.includes("critical") : context.critical
    });
}

export function damageCard(context, groups) {
    return renderTemplate(`${PATH}/damage-card.hbs`, {
        ...context,
        discarded: discardedOf(context),
        groups: groups.map(group => ({
            range: groups.length > 1 ? group.range : "",
            roll: rollView(group.roll, context.critical ? "critical-success" : ""),
            targets: group.targets.map(targetView)
        }))
    });
}

export function checkCard(context, roll) {
    const natural = naturalD20(roll);
    const known = Number.isFinite(context.dc);
    const success = known && roll.total >= context.dc;
    return renderTemplate(`${PATH}/check-card.hbs`, {
        ...context,
        discarded: discardedOf(context),
        roll: rollView(roll, natural === 20 ? "critical-success" : (natural === 1 ? "critical-failure" : "")),
        result: known ? {
            label: success ? "Success" : "Failure",
            css: success ? "success" : "failure",
            margin: signed(roll.total - context.dc)
        } : null
    });
}

export function damageTakenCard(context) {
    return renderTemplate(`${PATH}/damage-taken-card.hbs`, {
        ...context, pending: context.state === "pending",
        canSurvive: context.state === "done" && !!context.fate?.canSurvive
    });
}

/**
 * Post a card, following the message mode the player chose.
 * @param options.like {ChatMessage} take over who wrote this one and who may see it, when the GM's client replaces it
 */
export function postCard({actor, token, content, rolls = [], flags, messageMode, like, sound = CONFIG.sounds.dice}) {
    const cls = getDocumentClass("ChatMessage");
    const speaker = like ? like.speaker : cls.getSpeaker(token ? {token, actor} : {actor});
    return cls.create({
        author: like ? like.author.id : game.user.id,
        ...(like ? {whisper: [...like.whisper], blind: like.blind} : {}),
        speaker,
        content,
        rolls,
        sound: rolls.length ? sound : null,
        flags: {sagaedition: {context: flags}}
    }, like ? {} : {messageMode: messageMode || game.settings.get("core", "messageMode")});
}
