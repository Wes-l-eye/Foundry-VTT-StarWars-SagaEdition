import SystemDataModel from "./abstract.mjs";
import CommonActorData from "./commondata.mjs";
import {resolveDefenses} from "../defense.mjs";
import {getInheritableAttribute} from "../../attribute-helper.mjs";
import {toNumber} from "../../common/util.mjs";

import {AbilityFunctions} from "./templates/abilities.mjs";
import {DefenseFields, DefenseFunctions} from "./templates/defenses.mjs";
import {DetailFunctions, DetailFields} from "./templates/details.mjs";
import {HealthFunctions} from "./templates/health.mjs";
import {ShieldFunctions} from "./templates/shields.mjs";
import {SkillFunctions, SkillFields} from "./templates/skills.mjs";
import {TraitsFields, TraitsFunctions} from "./templates/traits.mjs";

const fields = foundry.data.fields;
const text = () => new fields.StringField({initial: ""});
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

    static migrateData(source) {
        this.cleanOperators(source);
        DetailFields.migrateDescription(source);
        SkillFields.migrateData(source); // skill keys used to be lower case
        return super.migrateData(source);
    }

    static defineSchema() {
        return {
            ...CommonActorData.commonData,
            defense: new fields.SchemaField({
                ...DefenseFields.npc,
            }),
            skills: new fields.SchemaField({
                ...SkillFields.vehicle,
            }),
            details: new fields.SchemaField({
                ...DetailFields.npc,
            }),
            ...TraitsFields.npc,
            // Statistics typed on the sheet or copied from the vehicle base type; a blank one is read from the base
            // type each time. Free text, e.g. "1,200 km/h".
            vehicle: new fields.SchemaField({
                crew: text(),
                passengers: text(),
                cost: text(),
                consumables: text(),
                emplacementPoints: text(),
                maximumVelocity: text(),
                cargoCapacity: new fields.SchemaField({value: text(), capacity: text()}),
                fightingSpace: new fields.SchemaField({characterScale: text(), starshipScale: text()}),
                speed: new fields.SchemaField({characterScale: text(), starshipScale: text()}),
            }),
            captain: text(),
            subType: text(),
            hasAstromech: new fields.BooleanField({initial: false}),
            crewQuality: new fields.SchemaField({
                quality: new fields.StringField({initial: "-"}),
            }),
            // Cover per station, keyed by position and slot number, e.g. {Pilot0: "+5 Cover Bonus"}
            crewCover: new fields.ObjectField(),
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

        this._applyBaseTypeStatistics();

        // Order matters: abilities first (defenses/health read ability mods).
        // Vehicle Str/Dex/Int come from the base type's `manual` values (manual-as-score path).
        this._prepareAbilityDerivedData();

        this._prepareVehicleSkillDerivedData();

        // Vehicle-aware defenses: Fortitude uses Str (ignoreCon), Reflex from armor/size/pilot,
        // Damage Threshold = Fortitude + size mod; Will is skipped for vehicles. (legacy resolveDefenses)
        resolveDefenses(actor);

        // Shields, then hull HP (HP comes from the base type's hitPointEq override; no class HP).
        this._prepareShieldsDerivedData();
        this._prepareHealthDerivedData();
    }

    /**
     * Fill statistics the vehicle doesn't store itself from its base type. Shipped vehicles only have them there.
     */
    _applyBaseTypeStatistics() {
        const baseTypes = this.parent.items.filter(item => item.type === "vehicleBaseType");
        const base = {};
        for (const change of baseTypes.flatMap(item => item.changes)) base[change.key] ??= change.value;

        const abilities = {str: "Strength", dex: "Dexterity", int: "Intelligence"};
        for (const [key, name] of Object.entries(abilities)) {
            const score = base[`base${name}`];
            if (score === undefined || this.abilities[key].manual !== null) continue;
            const bonus = getInheritableAttribute({
                entity: this.parent,
                attributeKey: `${name.toLowerCase()}Bonus`,
                reduce: "SUM"
            });
            this.abilities[key].manual = toNumber(score) + toNumber(bonus);
        }

        const vehicle = this.vehicle;
        for (const key of ["crew", "passengers", "cost", "consumables", "emplacementPoints", "maximumVelocity"]) {
            vehicle[key] ||= `${base[key] ?? ""}`;
        }
        vehicle.cargoCapacity.capacity ||= `${base.cargoCapacity ?? ""}`;
        vehicle.speed.characterScale ||= `${base.speedCharacterScale ?? ""}`;
        vehicle.speed.starshipScale ||= `${base.speedStarshipScale ?? ""}`;
        this.subType ||= `${base.vehicleSubType ?? ""}`;
        if (this.crewQuality.quality === "-" && base.crewQuality) this.crewQuality.quality = base.crewQuality;
    }
}
