import {splitPercentages} from "../../../common/percentages.mjs";
import {getInheritableAttribute} from "../../../attribute-helper.mjs";
import {resolveValueArray} from "../../../common/util.mjs";
import {levelHitPoints} from "../../hit-points.mjs";

const fields = foundry.data.fields;

export class HealthFields {
    static get common() {
        return {
            value: new fields.NumberField({
                initial: 10,
                min: 0,
                integer: true,
                label: "Current HP",
            }),
            max: new fields.NumberField({
                initial: 10,
                min: 0,
                integer: true,
                label: "Maximum HP",
            }),
            bonusHP: new fields.NumberField({
                nullable: true,
                initial: null,
                integer: true,
                min: 0,
                label: "Bonus HP",
            }),
            override: new fields.NumberField({
                nullable: true,
                initial: null,
                integer: true,
                min: 0,
                label: "Override Max HP",
            })
        };
    }
}

export class HealthFunctions {
    _prepareHealthDerivedData() {
        let system = this;
        const actor = system.parent;
        let ignoreCon = actor.isDroid;

        let healthBonuses = [];
        if (actor.isFollower) {
            // Followers have 10 hit points plus their level.
            healthBonuses.push(10, actor.heroicLevel);
        } else {
            const conMod = ignoreCon ? 0 : (Number(system.abilities?.con?.mod) || 0);
            for (let charClass of actor.classes || []) {
                healthBonuses.push(levelHitPoints(charClass.classLevelHealth, conMod));
            }
        }
        healthBonuses.push(
            ...getInheritableAttribute({
                entity: actor,
                attributeKey: "healthHardenedMultiplier",
                reduce: "NUMERIC_VALUES",
            }).map((value) => "*" + value)
        );

        let traitAttributes = getInheritableAttribute({
            entity: actor,
            attributeKey: "hitPointEq",
        });
        // An Advanced Vehicle's extra quarter is rounded up.
        const {flat, applyPercentages} = splitPercentages(traitAttributes.map(change => change.value), Math.ceil);
        traitAttributes = flat.map(value => ({value}));
        let {others, multipliers} = this.extractTraitValues(traitAttributes, healthBonuses);
        //Second Winds
        system._prepareSecondWinds();

        //Update totals
        system.health.bonusHP = resolveValueArray(others, actor);
        system.health.max = system.overrides.health ?? system.health.override ?? resolveValueArray(healthBonuses, actor);
        if (!system.hasTypedHitPoints) system.health.max = applyPercentages(system.health.max);
        system.health.multipliers = multipliers;
        system.health.override = actor.system.health.override;
    }

    extractTraitValues(traitAttributes, healthBonuses) {
        let others = [];
        let multipliers = [];

        for (let item of traitAttributes || []) {
            if (!item) {
                continue;
            }
            const value = item.value;
            others.push(value);
            healthBonuses.push(value);
            if (
                value &&
                (value.startsWith("*") || value.startsWith("/"))
            ) {
                multipliers.push(value);
            }
        }
        return {others, multipliers};
    }

    _prepareSecondWinds() {
        let system = this;
        const bonusSecondWind = getInheritableAttribute({
            entity: this.parent,
            attributeKey: "bonusSecondWind",
            reduce: "SUM",
        });
        system.secondWinds = bonusSecondWind + (system.parent.isHeroic ? 1 : 0);
        system.toggles.secondWinds = system.toggles.secondWinds ?? {};
        for (let i = 0; i < system.secondWinds; ++i)
            system.toggles.secondWinds[i] =
                system.toggles.secondWinds[i] ?? false;
    }
}
