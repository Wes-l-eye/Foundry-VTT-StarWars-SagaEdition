import {getInheritableAttribute} from "../attribute-helper.mjs";

/** What a character's situation does to its Reflex Defense. */

const isActive = effect => !effect.disabled && !effect.duration?.expired;

export const hasStatus = (actor, ...ids) =>
    !!actor?.effects?.some?.(effect => isActive(effect) && ids.some(id => effect.statuses?.has(id)));

const hasUncannyDodge = actor => !!actor?.items?.some?.(i => i.type === "talent" && i.name === "Uncanny Dodge I");

/** Flat-footed and helpless characters lose their Dexterity bonus, and dodge bonuses with it. */
/** The Dark Side Score is kept in one of two fields, depending on the kind of actor and its age. */
export const darkSideOf = actor => Math.max(Number(actor?.system?.darkside?.value) || 0, Number(actor?.system?.darkSide?.value) || 0);

export const isDeniedDexterity = actor => hasStatus(actor, "conditionHelpless", "unconscious")
    || (hasStatus(actor, "flatFooted") && !hasUncannyDodge(actor) && !hasUncannyDodge(actor.pilot));

/** Cover does not add up: the best one counts. */
export const coverBonus = actor => Number(getInheritableAttribute({entity: actor, attributeKey: "coverBonus", reduce: "MAX"})) || 0;

/** The parts of Reflex Defense that are left without a Dexterity bonus. */
export const withoutDexterity = bonuses => bonuses.filter(b =>
    !(["Ability", "Dodge"].includes(b.type) && Number(b.value) > 0) && b.type !== "Encumbrance");
