import {secondWind} from "../roll/second-wind.mjs";
import {hasStatus} from "./situation.mjs";
import {currentFight} from "./attack/attack-options.mjs";

const FIGHT = "secondWindFight";

/** Catch a second wind: heal, mark it as used and say so in chat. The card's undo takes all of it back. */
export async function catchSecondWind(actor) {
    const spent = actor.system.toggles?.secondWinds ?? {};
    const index = Array.from({length: actor.secondWind.perDay}, (_, i) => i).find(i => !spent[i]);
    if (index === undefined) {
        ui.notifications.warn(`${actor.name} has no second wind left today.`);
        return;
    }
    const fight = currentFight(actor)?.id ?? null;
    const plan = secondWind({
        names: actor.items.filter(i => ["feat", "talent", "trait"].includes(i.type)).map(i => i.name),
        health: Number(actor.system.health.value) || 0,
        max: Number(actor.system.health.max) || 0,
        con: actor.isDroid ? 0 : Number(actor.system.abilities?.con?.value) || 0,
        level: Number(actor.characterLevel) || 0,
        usedThisFight: !!fight && actor.getFlag("sagaedition", FIGHT) === fight,
        unconscious: hasStatus(actor, "unconscious", "conditionHelpless")
    });
    if (hasStatus(actor, "dead")) {
        ui.notifications.warn(`${actor.name} is dead.`);
        return;
    }
    if (plan.reasons.length) {
        const list = game.i18n.getListFormatter({type: "conjunction"}).format(plan.reasons);
        const anyway = await foundry.applications.api.DialogV2.confirm({
            window: {title: "Second Wind"},
            content: `<p>${foundry.utils.escapeHTML(actor.name)} ${list}. Catch a second wind anyway?</p>`,
            rejectClose: false
        });
        if (!anyway) return;
    }
    const lines = ["Second Wind", ...plan.notes];
    let heal = plan.heal;
    const dice = plan.dice ? Math.min(actor.forcePoints.quantity, 10) : 0;
    if (dice > 0) {
        const roll = await new Roll(`${dice}d6`).evaluate();
        heal += roll.total;
        lines.splice(1, 0, `Force Recovery: ${roll.total} of these (${dice}d6)`);
    }
    await actor.update({[`system.toggles.secondWinds.${index}`]: true, ...(fight ? {[`flags.sagaedition.${FIGHT}`]: fight} : {})});
    await actor.applyHealing({heal, lines, steps: plan.steps, secondWind: index});
}

/** Give a second wind back after its card was undone. */
export const returnSecondWind = (actor, index) =>
    actor.update({[`system.toggles.secondWinds.${index}`]: false, [`flags.sagaedition.${FIGHT}`]: null});
