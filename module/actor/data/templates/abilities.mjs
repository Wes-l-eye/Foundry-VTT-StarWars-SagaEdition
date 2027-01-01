import {keepTypedTens} from "../legacy.mjs";
import {getInheritableAttribute} from "../../../attribute-helper.mjs";
import {getLongKey, inheritableItems, resolveValueArray, toNumber} from "../../../common/util.mjs";

const fields = foundry.data.fields;

export class AbilityFields {
    static migrateData(source) {
        function coerceOldAttributes(attributes) {

            for (let [key, value] of Object.entries(attributes)) {
                if(value.manual === "-"){
                    value.manual = null;
                }
            }
            return attributes;
        }

        // Seed `abilities` from the legacy `attributes` field ONLY on first migration (when
        // `abilities` is absent). The old code overwrote unconditionally, which reverted every
        // saved ability edit on reload: `delete source.attributes` is in-memory only, so the
        // legacy field lingers in the DB and re-clobbered `abilities` on each load.
        if (source.attributes) {
            if (source.abilities === undefined) {
                source.abilities = coerceOldAttributes(source.attributes);
                keepTypedTens(source);
            }
            delete source.attributes;
        }
    }


    static #abilityProperties(ability) {
        return new fields.SchemaField({
            value: new fields.NumberField({
                initial: 10,
                integer: true,
                min: 0,
                label: `${ability} Score`,
            }),
            manual: new fields.NumberField({
                nullable: true,
                initial: null,
                integer: true,
                min: 0,
                label: `${ability} manual`,
            }),
            base: new fields.NumberField({
                nullable: true,
                initial: 10,
                integer: true,
                min: 0,
                label: `${ability} Base`,
            }),
            customBonus: new fields.NumberField({
                initial: 0,
                integer: true,
                label: `${ability} Custom`,
            }),
        });
    }

    static get physical() {
        return {
            str: this.#abilityProperties("Strength"),
            dex: this.#abilityProperties("Dexterity"),
            con: this.#abilityProperties("Constitution"),
        };
    }

    static get mental() {
        return {
            int: this.#abilityProperties("Intelligence"),
            wis: this.#abilityProperties("Wisdom"),
            cha: this.#abilityProperties("Charisma"),
        };
    }

    static get darkside() {
        return {
            darkside: new fields.SchemaField({
                value: new fields.NumberField({
                    initial: 0,
                    min: 0,
                    integer: true,
                    label: "Darkside Score",
                }),
            }),
        };
    }
}
export class AbilityFunctions {
    _prepareAbilityDerivedData() {
        let actor = this.parent;
        let abilityGenType = this.settings.abilityGeneration?.value;
        if(abilityGenType === "Default"){
            abilityGenType = game.settings.get("sagaedition", "defaultAttributeGenerationType") || "Manual";
        }


        // The condition track lives on a status effect; nothing stores it on system.health.
        // It lowers ability checks (the ROLL value), not the modifier used for damage and prerequisites.
        const conditionPenalty = toNumber(actor.condition === "OUT" ? 0 : actor.condition);

        // Loop through ability scores, and add their modifiers to our sheet output.
        for (let [key, ability] of Object.entries(this.abilities)) {
            if (abilityGenType !== "Manual") {
                let longKey = getLongKey(key);
                if (!longKey) continue;

                let bonuses = getInheritableAttribute({
                    entity: actor,
                    attributeKey: `${longKey}Bonus`,
                    reduce: "VALUES",
                });

                ability.bonus = resolveValueArray(bonuses, actor);
            }

            // Legacy/NPC actors store the FINAL ability score in `manual` (already includes any
            // species adjustment) while `base` is left at the default 10. Treat `manual` as
            // authoritative only when `base` is still default — a non-default `base` means the score
            // was set via point-buy/editing (pre-racial) and `bonus` must be added. `manual === 10`
            // is treated as a stale default, not an override.
            const manual = ability.manual;
            const manualIsScore = (ability.base === 10 || ability.base === null)
                && typeof manual === "number" && manual !== 10;

            if (manualIsScore) {
                ability.value = manual;
            }
            else if (ability.base === null) {
                // for certain actors: droids, vehicles
                // set to 10 for no bonuses
                ability.value = 10;
            }
            // Assign the end total. Base is the manual number in case of 'Manual'
            else ability.value = ability.base + (ability.bonus ?? 0);

            // Calculate the modifier using d20 rules.
            ability.mod = Math.floor(
                (ability.value + ability.customBonus - 10) / 2
            );

            // Prepare the roll data
            let totalModifiers = ability.mod + conditionPenalty;
            let label = game.i18n.localize(CONFIG.SWSE.Abilities.abilitiesShort[key]);

            // The sheet's ability rollable renders `data-roll="1d20 + {{attribute.roll}}"`,
            // so expose the modifier here (was undefined -> produced the invalid "1d20 + " formula).
            ability.roll = totalModifiers;

            ability.label = key.toUpperCase();
            let rollLabel = label;
            actor.setResolvedVariable(
                "@" + key.toUpperCase() + "ROLL",
                "1d20" + (totalModifiers < 0 ? " - " : " + ") + Math.abs(totalModifiers),
                rollLabel,
                rollLabel
            );
            actor.resolvedModifiers.set("@" + key.toUpperCase() + "ROLL", [
                {label, value: ability.mod},
                {label: "Condition", value: conditionPenalty}
            ]);
            rollLabel = label + " Modifer";
            actor.setResolvedVariable(
                "@" + key.toUpperCase() + "MOD",
                ability.mod,
                rollLabel,
                rollLabel
            );
            rollLabel = label + " Score";
            actor.setResolvedVariable(
                "@" + key.toUpperCase() + "SCORE",
                ability.value,
                rollLabel,
                rollLabel
            );
            // @<KEY>TOTAL is an alias for the full ability score, used by some prerequisite
            // expressions (e.g. Dark Side Score caps at @WISTOTAL). Register it so they resolve.
            rollLabel = label + " Total";
            actor.setResolvedVariable(
                "@" + key.toUpperCase() + "TOTAL",
                ability.value,
                rollLabel,
                rollLabel
            );
        }


        //move this somewhere else.  this is prepped too early
        this.darkside.max = this.abilities.wis.value;
        this.darkside.taint = getInheritableAttribute({
            entity: actor,
            attributeKey: "darksideTaint",
            reduce: "SUM"}
        )
        this.darkside.finalScore = this.darkside.value + this.darkside.taint;
    }
}
