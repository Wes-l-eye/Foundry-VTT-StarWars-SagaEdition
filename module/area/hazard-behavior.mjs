import {areaHit, hasOwnAir} from "./area-rules.mjs";
import {darkSideOf, hasStatus} from "../actor/situation.mjs";

/**
 * A region behavior, "SWSE: Hazard or Cloud". Grenades and Force powers use it, and a GM can add it to any region: a room full
 * of smoke, a pool of acid. The GM's client does the work.
 */

const number = (options = {}) => new foundry.data.fields.NumberField({required: true, nullable: true, integer: true, initial: null, ...options});
const text = (options = {}) => new foundry.data.fields.StringField({required: true, blank: true, initial: "", ...options});
const choice = (group, keys, initial) => text({initial, choices: Object.fromEntries(keys.map(key => [key, `SWSE.Area.Choices.${group}.${key || "none"}`]))});
const box = (initial = false) => new foundry.data.fields.BooleanField({initial});

/** The class is made late, because the unit tests run without Foundry. */
export function createHazardBehavior() {
    const {TOKEN_ENTER, TOKEN_TURN_START} = CONST.REGION_EVENTS;
    return class HazardRegionBehavior extends foundry.data.regionBehaviors.RegionBehaviorType {
        static LOCALIZATION_PREFIXES = ["SWSE.Area"];

        static defineSchema() {
            return {
                conceals: number({nullable: false, initial: 0, choices: {
                    0: "SWSE.Area.Choices.conceals.none", 1: "SWSE.Area.Choices.conceals.some", 2: "SWSE.Area.Choices.conceals.total"
                }}),
                attack: number(),
                defense: choice("defense", ["fortitude", "reflex", "will"], "fortitude"),
                damage: text({validate: value => !value || Roll.validate(value), validationError: "must be dice, such as 2d6"}),
                damageType: text(),
                miss: choice("miss", ["", "half"], ""),
                steps: number({nullable: false, initial: 0, min: 0, max: 5}),
                enters: box(),
                turn: box(true),
                breathing: box(),
                only: choice("only", ["", "others", "darkSide"], "")
            };
        }

        static async #onEnter(event) {
            // It also counts as entering when the area appears around somebody, but that is not walking into it.
            if (this.enters && event.data.movement) await strike(this, event.data.token);
        }

        static async #onTurn(event) {
            if (this.turn) await strike(this, event.data.token);
        }

        static events = {[TOKEN_ENTER]: this.#onEnter, [TOKEN_TURN_START]: this.#onTurn};
    };
}

const plain = item => ({name: item.name, text: item.system?.description});

/** What somebody wears, with what is built into it. */
function gearOf(actor) {
    const worn = actor.items.filter(item => ["armor", "equipment"].includes(item.type) && item.system.equipped);
    const built = worn.flatMap(item => (item.system.items ?? []).map(entry => actor.items.get(entry?._id ?? entry) ?? entry)).filter(item => item?.name);
    return [...worn, ...built].map(plain);
}

const isSafe = (area, actor) => area.breathing && (actor.isDroid || hasOwnAir(gearOf(actor)));

function isMeant(area, token) {
    if (area.only === "others") return token.id !== area.region.attachment.token?.id;
    if (area.only === "darkSide") return darkSideOf(token.actor) > 0;
    return true;
}

/** The area does to one token what it does. */
async function strike(area, token) {
    const actor = token.actor;
    if (!game.users.activeGM?.isSelf || (!area.damage && !area.steps) || !["character", "npc"].includes(actor?.type)) return;
    if (hasStatus(actor, "dead") || !isMeant(area, token) || isSafe(area, actor)) return;
    const {cloud, penalty} = area.behavior.flags.sagaedition ?? {};
    const name = cloud ?? (area.behavior._source.name || area.region.name);
    const messageMode = token.hidden ? "gm" : "public";
    const attack = Number.isFinite(area.attack) ? await new Roll(`1d20 + ${area.attack}`).evaluate() : null;
    const {hit, share} = areaHit(area, attack?.total, Number(actor.system.defense?.[area.defense]?.total) || 0);
    const rolled = area.damage ? (await new Roll(area.damage).evaluate()).total : 0;
    const label = game.i18n.localize(`SWSE.Area.Choices.defense.${area.defense}`);
    const lines = [attack ? `${name}: ${attack.total} against ${label}, ${hit ? "a hit" : (share ? "a miss, half damage" : "a miss")}` : name];
    if (hit && area.steps) lines.push(`${name}: ${area.steps === 1 ? "one step" : `${area.steps} steps`} down the condition track`);
    const before = actor.system.health.value;
    await actor.applyDamage({
        damage: Math.floor(rolled * share), damageType: area.damageType, affectDamageThreshold: true,
        // What is breathed in gets past an energy shield.
        skipShields: area.breathing, steps: hit ? area.steps : 0, lines, messageMode
    });
    if (penalty && actor.system.health.value < before) await weaken(actor, area, name, penalty);
}

/** A penalty that lasts as long as the area does; area.mjs takes it away again. */
async function weaken(actor, area, name, {changes, text}) {
    const from = area.region.flags.sagaedition?.areaOf;
    if (!from || actor.effects.some(e => e.flags?.sagaedition?.weakenedBy === from)) return;
    await actor.createEmbeddedDocuments("ActiveEffect", [{
        name: `${name}: ${text}`, img: area.behavior.flags.sagaedition.img, changes, showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS,
        flags: {sagaedition: {ongoing: from, weakenedBy: from}}
    }]);
}
