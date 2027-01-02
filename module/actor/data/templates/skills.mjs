import {getInheritableAttribute} from "../../../attribute-helper.mjs";
import {SWSE} from "../../../common/config.mjs";
import {
    allDefaultSkills,
    defaultAttributes, defaultSkills,
    getGroupedSkillMap,
    NEW_LINE,
    PHYSICAL_SKILLS,
    skillDetails,
    skills,
    vehicleSkillDetails
} from "../../../common/constants.mjs";
import {resolveValueArray, toNumber} from "../../../common/util.mjs";
import {generateArmorCheckPenalties} from "../../armor-check-penalty.mjs";
import {titleCase} from "../../../common/helpers.mjs";
import {DEFAULT_SKILL} from "../../../common/classDefaults.mjs";
import {MERGED_SKILLS, settleSkills} from "../../../common/merged-skills.mjs";
import * as options from "../../../common/constants.mjs";

const fields = foundry.data.fields;

export class SkillFields {

    static migrateData(source) {

        const entries = Object.entries(source.skills ?? {});
        for (const skill of entries) {
            const [key, value] = skill;
            if(allDefaultSkills.includes(key)){
                continue;
            }

            const matchedskill = allDefaultSkills.find(skill => skill.toLowerCase() === key.toLowerCase());
            if(matchedskill){
                source.skills[matchedskill] = value;
            }

            delete source.skills[key];
        }

        // These two started out with the wrong ability, which no sheet lets anybody choose.
        for (const [name, wrong, right] of [["Endurance", "str", "con"], ["Gather Information", "int", "cha"]]) {
            if (source.skills?.[name]?.ability === wrong) source.skills[name].ability = right;
        }

        if(false){
            source.darkside = {
                value: source.darkSideScore
            }
            delete source.darkSideScore;
        }
    }
    static #_skillProperties(ability, skill, {merged = false} = {}) {
        return new fields.SchemaField({
            ability: new fields.StringField({
                initial: ability,
                blank: false,
                label: "Related Ability",
            }),
            // Of a merged skill it is unknown until somebody ticks or unticks it: see settleSkills.
            trained: new fields.BooleanField({
                initial: merged ? null : false,
                nullable: merged,
                label: "Trained",
            }),
            manualBonus: new fields.NumberField({
                initial: 0,
                integer: true,
                label: `Manual ${skill} Bonus`,
            }),
            trainedOnly: new fields.BooleanField({
                initial: false,
                label: "Trained Only",
            }),
            armorPenalty: new fields.BooleanField({
                initial: false,
                label: "Armor Penalty",
            }),
            value: new fields.NumberField({
                initial: 0,
                integer: true,
                label: `${skill} Mod`,
            })
        });
    }

    static get character() {
        return {
            Acrobatics: this.#_skillProperties("dex", "Acrobatics"),
            Climb: this.#_skillProperties("str", "Climb"),
            Deception: this.#_skillProperties("cha", "Deception"),
            Endurance: this.#_skillProperties("con", "Endurance"),
            "Gather Information": this.#_skillProperties("cha", "Gather Information"),
            Initiative: this.#_skillProperties("dex", "Initiative"),
            Jump: this.#_skillProperties("str", "Jump"),
            "Knowledge (Bureaucracy)": this.#_skillProperties("int", "Knowledge (Bureaucracy)"),
            "Knowledge (Galactic Lore)": this.#_skillProperties("int", "Knowledge (Galactic Lore)"),
            "Knowledge (Life Sciences)": this.#_skillProperties("int", "Knowledge (Life Sciences)"),
            "Knowledge (Physical Sciences)": this.#_skillProperties("int", "Knowledge (Physical Sciences)"),
            "Knowledge (Social Sciences)": this.#_skillProperties("int", "Knowledge (Social Sciences)"),
            "Knowledge (Tactics)": this.#_skillProperties("int", "Knowledge (Tactics)"),
            "Knowledge (Technology)": this.#_skillProperties("int", "Knowledge (Technology)"),
            Mechanics: this.#_skillProperties("int", "Mechanics"),
            Perception: this.#_skillProperties("wis", "Perception"),
            Persuasion: this.#_skillProperties("cha", "Persuasion"),
            Pilot: this.#_skillProperties("dex", "Pilot"),
            Ride: this.#_skillProperties("dex", "Ride"),
            Stealth: this.#_skillProperties("dex", "Stealth"),
            Survival: this.#_skillProperties("wis", "Survival"),
            Swim: this.#_skillProperties("str", "Swim"),
            "Treat Injury": this.#_skillProperties("wis", "Treat Injury"),
            "Use Computer": this.#_skillProperties("int", "Use Computer"),
            "Use the Force": this.#_skillProperties("cha", "Use the Force"),
            ...Object.fromEntries(Object.entries(MERGED_SKILLS)
                .map(([name, {ability}]) => [name, this.#_skillProperties(ability, name, {merged: true})])),
        };
    }

    static get vehicle() {
        return {
            ...Object.fromEntries(Object.entries(vehicleSkillDetails)
                .map(([name, {ability}]) => [name, this.#_skillProperties(ability ?? "int", name)])),
        };
    }
}

export class SkillFunctions {
    get availableTrainedSkillCount() {
        const system = this;
        const actor = system.parent;
        const intBonus = system.abilities.int.mod;
        let classBonus = 0;
        for (let co of actor.itemTypes.class) {
            if (co.levelsTaken.includes(1)) {
                classBonus = getInheritableAttribute({
                    entity: co,
                    attributeKey: "trainedSkillsFirstLevel",
                    reduce: "SUM",
                });
                break;
            }
        }
        let classSkills = Math.max(
            toNumber(resolveValueArray([classBonus, intBonus])),
            1
        );
        let automaticTrainedSkill = getInheritableAttribute({
            entity: actor,
            attributeKey: "automaticTrainedSkill",
            reduce: "VALUES_TO_LOWERCASE",
        }).filter((value) => value === "#payload#").length;
        let otherSkills = getInheritableAttribute({
            entity: actor,
            attributeKey: "trainedSkills",
            reduce: "SUM",
        });
        return toNumber(
            resolveValueArray([classSkills, otherSkills, automaticTrainedSkill])
        );
    }

    get trainedSkills() {
        let result = [];
        for (let skill of Object.values(this.skills)) {
            if (skill.trained) result.push(skill);
        }
        return result;
    }

    get untrainedSkills() {
        let result = [];
        for (let skill of Object.values(this.skills)) {
            if (!skill.trained) result.push(skill);
        }
        return result;
    }

    get focusedSkills() {
        let skillFocuses = getInheritableAttribute({
            entity: this.parent,
            attributeKey: "skillFocus",
            reduce: "VALUES",
        }).map((skill) => (skill || "").toLowerCase());
        return skillFocuses;
    }

    get classSkills() {
        let classSkills = new Set();
        let skills = getInheritableAttribute({
            entity: this.parent,
            attributeKey: "classSkill",
            reduce: "VALUES",
        });

        for (let skill of skills) {
            if (
                [
                    "knowledge (all skills, taken individually)",
                    "knowledge (all types, taken individually)",
                ].includes(skill.toLowerCase())
            ) {
                classSkills.add("knowledge (galactic lore)");
                classSkills.add("knowledge (bureaucracy)");
                classSkills.add("knowledge (life sciences)");
                classSkills.add("knowledge (physical sciences)");
                classSkills.add("knowledge (social sciences)");
                classSkills.add("knowledge (tactics)");
                classSkills.add("knowledge (technology)");
            } else {
                classSkills.add(skill.toLowerCase());
            }
        }

        return classSkills;
    }

    /** Leaves only the skills that this table uses. Before anything asks what a character is trained in. */
    _settleSkills() {
        this.skills = settleSkills(this.skills, getGroupedSkillMap());
    }

    _prepareSkillDerivedData(options = {}) {
        let actor = this.parent;
        let system = this;

        let groupedSkillMap = options.groupedSkillMap ?? getGroupedSkillMap()

        let heavyLoadAffected = actor.hasHeavyLoad;
        let halfCharacterLevel = Math.floor(system.level.value / 2);

        let classSkills = system.classSkills;
        let automaticTrainedSkill = getInheritableAttribute({
            entity: actor,
            attributeKey: "automaticTrainedSkill",
            reduce: "VALUES_TO_LOWERCASE",
        });
        let skillBonus = getInheritableAttribute({
            entity: actor,
            attributeKey: "skillBonus",
            reduce: "VALUES",
        }).map((skill) => (skill?.replace(" ", "") || "").toLowerCase());
        let skillBonusAttr = getInheritableAttribute({
            entity: actor,
            attributeKey: "skillBonus",
            reduce: "VALUES"
        })
        let untrainedSkillBonuses = getInheritableAttribute({
            entity: actor,
            attributeKey: "untrainedSkillBonus",
            reduce: "VALUES",
        }).map((skill) => (skill || "").toLowerCase());
        let reRollSkills = getInheritableAttribute({
            entity: actor,
            attributeKey: "skillReRoll",
        });
        //Skill Focus
        let skillFocuses = getInheritableAttribute({
            entity: actor,
            attributeKey: "skillFocus",
            reduce: "VALUES",
        }).map((skill) => (skill || "").toLowerCase());

        // The condition track lives on a status effect; nothing stores it on system.health.
        // "OUT" is not numeric and carries no skill penalty of its own.
        const conditionPenalty = toNumber(actor.condition === "OUT" ? 0 : actor.condition);
        let acPenalty = generateArmorCheckPenalties(actor);
        let builtSkills = {};

        const skillMap = new Map();
        const resolvedSkills = this.applyGroupedSkills(options.skills ?? skills(actor.type), groupedSkillMap);

        const nonSituationalSkills = [];
        const distinctSkillBonuses = skillBonusAttr.map(bonus => bonus.split(":")[0]).distinct()
        for (const distinctSkillBonus of distinctSkillBonuses) {
            let isSub = false;
            let isAttribute = defaultAttributes.includes(this.standardizedAttribute(distinctSkillBonus));

            for (const resolvedSkill of resolvedSkills) {
                if (distinctSkillBonus.toLowerCase().startsWith(resolvedSkill.toLowerCase())) {
                    isSub = true
                    break;
                }
            }
            // A bonus on a part of a merged skill goes in that skill's list.
            isSub ||= [...groupedSkillMap?.values() ?? []].some(({grouped = []}) => grouped.some(part => distinctSkillBonus.toLowerCase().startsWith(part.toLowerCase())));
            if(!isSub && !isAttribute){
                nonSituationalSkills.push(distinctSkillBonus)
            }
        }

        resolvedSkills.push(...nonSituationalSkills);

        for (let resSkill of resolvedSkills) {
            let key = resSkill.toLowerCase();

            const customSkill = groupedSkillMap?.get(resSkill)
            const skill = this.createNewSkill(resSkill, actor.system.skills[resSkill] || {}, customSkill)
            let abilityMod = system.abilities[skill.ability]?.mod;
            let notes = [];

            // What counts for a skill counts for the merged skill it is part of. Flat bonuses don't: they stay with the part.
            const parts = customSkill?.grouped ?? [];
            const names = [key, ...parts.map(part => part.toLowerCase())];

            skill.isClass = names.some(name => this.isClassSkill(name, actor, classSkills))
                || actor.itemTypes.class.some(c => customSkill?.classes?.includes(c.name));
            if (key === "use the force" && !skill.isClass) {
                skill.hide = true;
            }

            let situationalSkillNames = [];

            let bonuses = [];

            //Level Bonus - Always
            bonuses.push({
                value: halfCharacterLevel,
                description: `Half character level: ${halfCharacterLevel}`,
            });

            //Ability Modifier - Always
            bonuses.push({
                value: abilityMod,
                description: `Ability Mod: ${abilityMod}`,
            });
            skill.abilityBonus = abilityMod;

            if (names.some(name => automaticTrainedSkill.includes(name))) {
                skill.trained = true;
                skill.locked = true;
                if (!skill.isClass) {
                    skill.blockedSkill = true;
                }
            }

            let trainedSkillBonus = skill.trained === true ? 5 : 0;
            bonuses.push({
                value: trainedSkillBonus,
                description: `Trained Skill Bonus: ${trainedSkillBonus}`,
            });

            //UntrainedBonus or 0 - Untrained only
            let untrainedSkillBonus =
                !skill.trained && names.some(name => untrainedSkillBonuses.includes(name)) ? 2 : 0; //<<<TODO add support for other untrained bonuses
            bonuses.push({
                value: untrainedSkillBonus,
                description: `Untrained Skill Bonus: ${untrainedSkillBonus}`,
            });
            skill.trainedBonus = trainedSkillBonus + untrainedSkillBonus;

            //Ability Skill Bonus - sneak or perception - only if exists
            let abilitySkillBonus = actor.getAbilitySkillBonus(key);
            bonuses.push({
                value: abilitySkillBonus,
                description: `Ability Skill Modifier: ${abilitySkillBonus}`,
            });

            //Condition modifier - always
            bonuses.push({
                value: conditionPenalty,
                description: `Condition Modifier: ${conditionPenalty}`,
            });

            //Armor and Weight penalty - only if exists
            if (skill.acp) {
                bonuses.push({
                    value: acPenalty,
                    description: `Armor Class Penalty: ${acPenalty}`,
                });
                skill.armorPenalty = acPenalty;

                if (heavyLoadAffected) {
                    bonuses.push({
                        value: -10,
                        description: `Heavy Load Penalty: -10`,
                    });
                }
            }

            //Skill Focus bonus - Skill Focus only
            if (names.some(name => skillFocuses.includes(name))) {
                let skillFocusBonus = 5;
                let skillFocusCalculationOption = game.settings.get(
                    "sagaedition",
                    "skillFocusCalculation"
                );
                if (skillFocusCalculationOption === "charLevelUp") {
                    skillFocusBonus = Math.ceil(system.level.value / 2);
                } else if (skillFocusCalculationOption === "charLevelDown") {
                    skillFocusBonus = Math.floor(system.level.value / 2);
                }
                if (system.level.value < 7 && game.settings.get("sagaedition", "skillFocusDelay")) skillFocusBonus = 0;
                bonuses.push({
                    value: skillFocusBonus,
                    description: `Skill Focus Bonus: ${skillFocusBonus}`,
                });
                skill.focusBonus = skillFocusBonus;
                skill.focus = true;
            }

            //Other Skill Bonuses from inherited - only if exists
            // let miscBonuses = skillBonus
            //     .filter((bonus) => bonus.startsWith(dirtyKey))
            //     .map((bonus) => bonus.split(":")[1]);
            // let miscBonus = miscBonuses.reduce(
            //     (prev, curr) => prev + toNumber(curr),
            //     0
            // );

            const rawSkillBonuses = skillBonusAttr.filter(bonus => {
                const bonusKey = bonus.split(":")[0].toLowerCase();
                return bonusKey === resSkill.toLowerCase() || this.standardizedAttribute(bonusKey) === this.standardizedAttribute(skill.ability) || bonusKey === "all"
            })

            let miscBonuses = this.resolveBonusesAndHandleModifiers(rawSkillBonuses);

            situationalSkillNames.push(... skillBonusAttr.map(bonus => bonus.split(":")[0]).filter(bonus =>
                bonus.toLowerCase() !== resSkill.toLowerCase() && bonus.toLowerCase().startsWith(resSkill.toLowerCase())).map(bonus => bonus.split(":")[0]))
            let miscBonus = miscBonuses.reduce((prev, curr) => prev + toNumber(curr), 0);

            bonuses.push({
                value: miscBonus,
                description: `Miscellaneous Bonus: ${miscBonus}`,
            });
            skill.miscBonus = miscBonus;

            //Character Sheet adjustment - only if exists
            if (skill.manualBonus) {
                bonuses.push({
                    value: skill.manualBonus,
                    description: `Manual Bonus: ${skill.manualBonus}`,
                });
            }

            //----------------------------------------------------------------
            //END Skill adjustments

            //Rerolls
            system._addSkillRerollNotes(reRollSkills, names, notes, skill);

            //Final skill calculations
            let nonZeroBonuses = bonuses.filter((bonus) => bonus.value !== 0);

            this.configureSkill(skill, nonZeroBonuses, actor, resSkill, abilityMod);

            for (const part of parts) skill.situationalSkills.push(...this._partOfSkill(part, skill, nonZeroBonuses, skillBonusAttr, resSkill, abilityMod));

            for (const situationalSkillName of situationalSkillNames) {
                const modifiedSkill = JSON.parse(JSON.stringify(skill));
                modifiedSkill.isClass = false;
                delete modifiedSkill.situationalSkills
                delete modifiedSkill.grouped
                delete modifiedSkill.classes


                const resolvedName = situationalSkillName.startsWith(resSkill) ? situationalSkillName : `${resSkill} (${situationalSkillName})`
                const situationalBonuses = [...nonZeroBonuses]
                //if(modifiedSkill.manualBonus){
                const situationalKey = resolvedName.toLowerCase()

                let miscBonuses = skillBonusAttr.filter(bonus => bonus.split(":")[0] === resolvedName).map(bonus => {return {value: bonus.split(":")[1], description: "Situational Bonuses"}});
                situationalBonuses.push(...miscBonuses)
                modifiedSkill.manualBonus = actor.system.skills[situationalKey]?.manualBonus || 0

                situationalBonuses.push({value: modifiedSkill.manualBonus, description: "Situational Manual Bonus"})
                //}


                this.configureSkill(modifiedSkill, situationalBonuses, actor, resolvedName, abilityMod);
                skill.situationalSkills.push(modifiedSkill)
            }

            //Roll Data
            system._prepareSkillRollData(key, skill, notes);

            builtSkills[resSkill] = skill
            //system.skills[resSkill] = skill;
        }

        //Remaining Skills
        system._prepareRemainingSkills();
        system.skills = builtSkills;
    }

    /**
     * One part of a merged skill, with the bonuses for that part only, and its own special uses. It keeps its variable, so
     * that macros and adventures that ask for a Climb check find it.
     */
    _partOfSkill(part, whole, wholeBonuses, skillBonuses, wholeName, abilityMod) {
        const actor = this.parent;
        const nameOf = bonus => bonus.split(":")[0].trim();
        const only = name => this.resolveBonusesAndHandleModifiers(skillBonuses.filter(bonus => nameOf(bonus).toLowerCase() === name.toLowerCase()))
            .map(value => ({value: toNumber(value), description: `${name.titleCase()}: ${value}`}));
        const row = (label, bonuses, variable) => {
            const {parts, grouped, situationalSkills, ...skill} = whole;
            const made = {...skill, isClass: false};
            this.configureSkill(made, bonuses.filter(b => b.value), actor, label, abilityMod);
            if (variable) {
                for (const map of [actor.resolvedVariables, actor.resolvedModifiers, actor.resolvedLabels]) {
                    map.set(variable, map.get(made.variable));
                    map.delete(made.variable);
                }
                made.variable = variable;
            }
            return made;
        };
        const manual = Number((whole.parts?.[part] ?? this.skills[part])?.manualBonus) || 0;
        const bonuses = [...wholeBonuses, ...only(part), {value: manual, description: `${part}, Manual Bonus: ${manual}`}];
        const uses = skillBonuses.map(nameOf).filter(name => name.toLowerCase().startsWith(`${part.toLowerCase()} (`)).distinct();
        return [
            row(`${wholeName} (${part})`, bonuses, `@${actor.cleanSkillName(part)}`),
            ...uses.map(use => row(`${wholeName} ${use.slice(part.length + 1)}`, [...bonuses, ...only(use)]))
        ];
    }

    /** Station skills of a vehicle: the crew member's skill plus what the vehicle itself adds. */
    _prepareVehicleSkillDerivedData() {
        const actor = this.parent;
        const conditionPenalty = toNumber(actor.condition === "OUT" ? 0 : actor.condition);
        const sizeModifier = toNumber(getInheritableAttribute({
            entity: actor,
            attributeKey: "shipSkillModifier",
            reduce: "SUM"
        }));
        const skillBonuses = getInheritableAttribute({entity: actor, attributeKey: "skillBonus", reduce: "VALUES"})
            .map(bonus => `${bonus}`.split(":"));

        const builtSkills = {};
        for (const [name, details] of Object.entries(vehicleSkillDetails)) {
            const {position, crewSkill, ability, sizeMod} = details;
            const skill = {...DEFAULT_SKILL, ...(this.skills[name] ?? {}), ...details, ability: ability ?? ""};
            const crew = actor.crew.crewman(position);
            const crewSkills = crew?.system?.skills ?? {};
            // Characters key their skills by name, generic crew by lower-case name.
            const crewBonus = toNumber((crewSkills[crewSkill] ?? crewSkills[crewSkill.toLowerCase()])?.value);
            const abilityMod = ability ? this.abilities[ability].mod : 0;
            const miscBonus = skillBonuses
                .filter(([key]) => [name.toLowerCase(), "all"].includes(key.trim().toLowerCase()))
                .reduce((sum, [, value]) => sum + toNumber(value), 0);

            const bonuses = [
                {value: crewBonus, description: `${position} (${crew?.name ?? "-"}): ${crewBonus}`},
                {value: abilityMod, description: `Ability Mod: ${abilityMod}`},
                {value: sizeMod ? sizeModifier : 0, description: `Ship Size Modifier: ${sizeModifier}`},
                {value: conditionPenalty, description: `Condition Modifier: ${conditionPenalty}`},
                {value: miscBonus, description: `Miscellaneous Bonus: ${miscBonus}`},
                {value: skill.manualBonus ?? 0, description: `Manual Bonus: ${skill.manualBonus}`},
            ].filter(bonus => bonus.value !== 0);

            this.configureSkill(skill, bonuses, actor, name, abilityMod);
            this._prepareSkillRollData(name.toLowerCase(), skill, []);
            builtSkills[name] = skill;
        }
        this.skills = builtSkills;
    }

    configureSkill(skill, nonZeroBonuses, actor, label, skillAttributeMod) {
        skill.title = nonZeroBonuses.map(bonus => bonus.description).join(NEW_LINE);
        skill.value = resolveValueArray(nonZeroBonuses.map(bonus => bonus.value), actor);
        skill.variable = `@${actor.cleanSkillName(label)}`;
        actor.resolvedVariables.set(skill.variable, "1d20 + " + skill.value);
        skill.modifiers = nonZeroBonuses.map(bonus => ({
            label: `${bonus.description}`.replace(/: [^:]*$/, ""),
            value: resolveValueArray([bonus.value], actor)
        }));
        actor.resolvedModifiers.set(skill.variable, skill.modifiers);
        skill.label = label.replace(/\(/g, "( ").titleCase().replace(/\( /g, "(")
        skill.key = label.toLowerCase()
        actor.resolvedLabels.set(skill.variable, skill.label);
        skill.abilityBonus = skillAttributeMod;
        skill.rowColor = label === "Initiative" || label === "Perception" ? "highlighted-skill" : "";
        skill.situationalSkills = [];

    }

     applyGroupedSkills(skills, skillMap) {
        const skillsCopy = [...skills];
        if (!skillMap || skillMap.keys().length === 0){
            return skillsCopy.sort();
        }
        //add groupers
        skillsCopy.push(...Array.from(skillMap.keys()).flat())
        //remove
        const groupedSkills = Array.from(skillMap.values().map(skill => skill.grouped)).flat().distinct()

        return skillsCopy.filter(s => !groupedSkills.includes(s)).sort()

    }

     resolveBonusesAndHandleModifiers(rawSkillBonuses) {
        const skillBonuses = [];

        let implant = 0;
        for (const skillBonus of rawSkillBonuses) {
            const toks = skillBonus.split(":");
            if (toks.length > 2) {
                const modifier = toks[2].toLowerCase().trim();
                switch (modifier) {
                    case "implant":
                        implant = implant + parseInt(toks[1]);
                        break;
                }
                continue;
            }
            skillBonuses.push(toks[1]);
        }
        if (implant) {
            skillBonuses.push(Math.max(implant, -5));
        }
        return skillBonuses;
    }

     createNewSkill(skill, actualSkill = {}, customSkill = {}) {

        return {...DEFAULT_SKILL, ...(skillDetails[skill] || {}), ...customSkill, ...actualSkill}

    }


     configureSkill(skill, nonZeroBonuses, actor, label, skillAttributeMod) {
        skill.title = nonZeroBonuses.map(bonus => bonus.description).join(NEW_LINE);
        skill.value = resolveValueArray(nonZeroBonuses.map(bonus => bonus.value), actor);
        skill.variable = `@${actor.cleanSkillName(label)}`;
        actor.resolvedVariables.set(skill.variable, "1d20 + " + skill.value);
        skill.modifiers = nonZeroBonuses.map(bonus => ({
            label: `${bonus.description}`.replace(/: [^:]*$/, ""),
            value: resolveValueArray([bonus.value], actor)
        }));
        actor.resolvedModifiers.set(skill.variable, skill.modifiers);
        skill.label = label.replace(/\(/g, "( ").titleCase().replace(/\( /g, "(")
        skill.key = label.toLowerCase()
        actor.resolvedLabels.set(skill.variable, skill.label);
        skill.abilityBonus = skillAttributeMod;
        skill.rowColor = label === "Initiative" || label === "Perception" ? "highlighted-skill" : "";
        skill.situationalSkills = [];
    }

     standardizedAttribute(rerollKey)
    {
        if (!rerollKey) {
            return rerollKey;
        }
        rerollKey = rerollKey.toLowerCase()
        switch(rerollKey)
        {
            case "dex":
                return "dexterity";
            case "str":
                return "strength";
            case "con":
                return "constitution";
            case "int":
                return "intelligence";
            case "wis":
                return "wisdom";
            case "cha":
                return "charisma";
            default:
                return rerollKey;
        }
    }

    isClassSkill(key, actor, classSkills) {
        return key === "use the force"
            ? actor.isForceSensitive
            : classSkills.has(key);
    }

    _prepareSkillRollData(key, skill, notes) {
        let system = this;
        let actor = system.parent;
        let variable = `@${system.cleanSkillName(key)}`;
        let label = key.titleCase().replace("Knowledge", "K.");

        actor.resolvedVariables.set(variable, "1d20 + " + skill.value);
        actor.resolvedModifiers.set(variable, skill.modifiers ?? []);
        actor.resolvedLabels.set(variable, label);
        actor.resolvedNotes.set(variable, notes);
    }

    _addSkillRerollNotes(reRollSkills, names, notes, skill) {
        let applicableRerolls = reRollSkills.filter(
            (reroll) =>
                names.includes(reroll.value.toLowerCase()) ||
                reroll.value.toLowerCase() === "any"
        );
        for (let reroll of applicableRerolls) {
            notes.push(
                `[[/roll 1d20 + ${skill.value}]] ${reroll.sourceDescription}`
            );
        }
    }

    _prepareRemainingSkills() {
        let system = this;
        //Remaining skills is calculated based on the number of trained skills.
        let remainingSkills =
            system.availableTrainedSkillCount - system.trainedSkills.length;
        system.remainingSkills = remainingSkills < 0 ? false : remainingSkills;
        system.tooManySkills =
            remainingSkills < 0 ? Math.abs(remainingSkills) : false;
    }

    cleanSkillName(key) {
        return this.uppercaseFirstLetters(key)
            .replace("Knowledge ", "K")
            .replace("(", "")
            .replace(")", "")
            .replace(" ", "")
            .replace(" ", "");
    }

    uppercaseFirstLetters(s) {
        const words = s.split(" ");

        for (let i = 0; i < words.length; i++) {
            if (words[i][0] === "(") {
                words[i] =
                    words[i][0] +
                    words[i][1].toUpperCase() +
                    words[i].substr(2);
            } else {
                words[i] = words[i][0].toUpperCase() + words[i].substr(1);
            }
        }
        return words.join(" ");
    }
}
