import SystemDataModel from "./abstract.mjs";
import CommonActorData from "./commondata.mjs";
import {resolveDefenses} from "../defense.mjs";

import {AbilityFunctions} from "./templates/abilities.mjs";
import {DefenseFields, DefenseFunctions} from "./templates/defenses.mjs";
import {DetailFunctions, DetailFields} from "./templates/details.mjs";
import {HealthFunctions} from "./templates/health.mjs";
import {ShieldFunctions} from "./templates/shields.mjs";
import {SkillFunctions, SkillFields} from "./templates/skills.mjs";
import {TraitsFields, TraitsFunctions} from "./templates/traits.mjs";

const fields = foundry.data.fields;
const vehicleFunctionClasses = [
    AbilityFunctions,
    DefenseFunctions,
    DetailFunctions,
    HealthFunctions,
    ShieldFunctions,
    SkillFunctions,
    TraitsFunctions,
];

export class VehicleDataModel extends SystemDataModel.mixin(...vehicleFunctionClasses) {
    static _systemType = "vehicle";

    static defineSchema() {
        return {
            ...CommonActorData.commonData,
            defense: new fields.SchemaField({
                ...DefenseFields.npc,
            }),
            skills: new fields.SchemaField({
                ...SkillFields.npc,
            }),
            details: new fields.SchemaField({
                ...DetailFields.npc,
            }),
            ...TraitsFields.npc,
            ///attacks: new fields.ArrayField({}),
        };
    }

    /**
     * @override
     * This is the final place to manipulate a document's data in a way that is generally
     * accessible within the foundry API. Derived data is the place to calculate modifiers,
     * encumbrance, and all of the other pieces of information you want available.
     *
     * If you have a system data model, you can run type-specific logic here. Keep in mind
     * that you're operating within the system object, so you'll need to call this.parent to
     * access the actual document properties, e.g. this.parent.items to access the items
     * collection.
     */
    prepareDerivedData() {
        const actor = this.parent;
        actor.cache?.invalidateAll?.();

        // Order matters: abilities first (defenses/health read ability mods).
        // Vehicle Str/Dex/Int come from the base type's `manual` values (manual-as-score path).
        this._prepareAbilityDerivedData();

        // Vehicle-aware defenses: Fortitude uses Str (ignoreCon), Reflex from armor/size/pilot,
        // Damage Threshold = Fortitude + size mod; Will is skipped for vehicles. (legacy resolveDefenses)
        resolveDefenses(actor);

        // Shields, then hull HP (HP comes from the base type's hitPointEq override; no class HP).
        this._prepareShieldsDerivedData();
        this._prepareHealthDerivedData();
    }
}
