import {stepsTaken} from "../roll/feat-options.mjs";
import {damageEffect, FATES, specialKind} from "../roll/special-damage.mjs";
import {returnSecondWind} from "./second-wind.mjs";
import {hasStatus} from "./situation.mjs";
import {hasFeat} from "./attack/attack-options.mjs";
import {energyResistance} from "../ability-use/active-boosts.mjs";
import {reductionNear} from "../ability-use/nearby-boosts.mjs";
import {migrateMounts, mountStation} from "./data/legacy.mjs";
import {pictureVehicle} from "./data/vehicle-picture.mjs";
import {correctVehicle} from "./data/vehicle-corrections.mjs";
import {resolveShield} from "./health.mjs";
import {isPremade} from "./npc-page.mjs";
import {
    ALPHA_FINAL_NAME,
    COMMMA_LIST,
    convertOverrideToMode,
    filterItemsByTypes,
    getActorFromId,
    getVariableFromActorData,
    inheritableItems,
    innerJoin,
    mergeColor,
    resolveExpression,
    toChat,
    toNumber,
    toShortAttribute,
    unique
} from "../common/util.mjs";
import {formatPrerequisites, meetsPrerequisites} from "../prerequisite.mjs";
import {generateArmorBlock} from "./defense.mjs";
import {SWSEItem} from "../item/item.mjs";
import {CLASSES_BY_STARTING_FEAT, COLORS, sizeArray, skillInUse, skills} from "../common/constants.mjs";
import {getInheritableAttribute, getResolvedSize} from "../attribute-helper.mjs";
import {activateChoices} from "../choice/choice.mjs";
import {errorsFromActor, warningsFromActor} from "./warnings.mjs";
import {SimpleCache} from "../common/simple-cache.mjs";
import {SWSE} from "../common/config.mjs";
import {AttackDelegate, makeAttack} from "./attack/attackDelegate.mjs";
import {cleanItemName, resolveEntity} from "../compendium/compendium-util.mjs";
import {DarksideDelegate} from "./darkside-delegate.js";
import {VALIDATORS} from "./actor-item-validation.js";
import {generateAction} from "../action/generate-action.mjs";
import {ActorAmmunitionDelegate} from "../item/ammunition/ammunitionDelegate.mjs";
import {WeightDelegate} from "./weightDelegate.mjs";
import {getGridSizeFromSize, knownSize, SMALL_GRAPPLE_PENALTY} from "./size.mjs";
import {bypassShields} from "../common/conditionalHelpers.mjs";
import {depthMerge, titleCase} from "../common/helpers.mjs";
import {CrewDelegate, getCrewByQuality} from "./crewDelegate.mjs";
import {getEffectChanges} from "../active-effect/effect-changes.mjs";
import {countStarshipManeuvers, featCategory, isStarshipManeuver, reduceAvailable, startingFeatProvision} from "./available-items.mjs";
import {damageTakenCard, postCard} from "../chat/cards.mjs";

export function getEntityKey(entity) {
    return `${entity.type}:${entity.name}`;
}

/**
 * Extend the base Actor entity
 * @extends {Actor}
 */
class SWSEActor extends Actor {

    /** Set at startup, see party-actor.mjs. */
    static partyClass = null;

    constructor(data, context) {
        // Foundry has one class for every type of actor, but a party has next to nothing in common with the others.
        if (new.target === SWSEActor && data?.type === "party" && SWSEActor.partyClass) return new SWSEActor.partyClass(data, context);
        super(data, context);
    }

    /**
     * Augment the basic actor data with additional dynamic data.
     */
    async prepareData() {

        this._pendingUpdates = {};
        if (this.skipPrepare) {
            return;
        }

        //TODO compartmentalize these and make the amll dynamic formulas and defined in a single place
        this.initializeCharacterSettings()
        this.handleAbilityScore()
        this.formulaFunctions = new Map();
        this.formulaFunctions['@charLevel'] = (actor) => actor.characterLevel;
        this.resolvedVariables = new Map();
        this.resolvedNotes = new Map();
        this.resolvedModifiers = new Map();
        this.resolvedLabels = new Map();

        this.cache = new SimpleCache()

        this.attack = new AttackDelegate(this);
        this.weight = new WeightDelegate(this);
        this.ammunitionDelegate = new ActorAmmunitionDelegate(this);
        this.crew = new CrewDelegate(this);



        // if (this.updateLegacyActor()) {
        //     return;
        // }
        // const system = this.system;
        // system.description = system.description || ""
        //
        //
        //
        //
        // if (this.type === 'character') this.darkside = new DarksideDelegate(this);
        // if (this.type === 'computer') this._prepareComputerData(system);
        // if (this.type === 'vehicle')

            //this.initializeCharacterSettings();


        this.handleActorLinks(this.system);
        await this.handleTokenupdates();

        super.prepareData();

        // if(Object.values(this._pendingUpdates).length > 0){
        //     this.safeUpdate(this._pendingUpdates);
        // }
    }


    handleActorLinks(system) {
        // This method only dispatches reconciliation DB writes (no derived display data).
        // Synthetic/token actors run prepareData during construction before the canvas/DB
        // are ready; writing then throws v14 "semaphore" / PIXI.UPDATE_PRIORITY.OBJECTS
        // errors. Skip for token actors — the primary world actor handles reconciliation.
        if (this.isToken || this.pack) return;
        for (let link of this.actorLinks) {
            let linkedActor = fromUuidSync(link.uuid);
            if (!linkedActor) continue;
            let reciLink = linkedActor.actorLinks?.find(link => link.uuid === this.uuid)

            if (!reciLink) continue;
            const oldLink = JSON.stringify(reciLink);
            let system = this.getCachedLinkData(this.type, link.position, this, reciLink)

            if (oldLink !== JSON.stringify(system)) {
                let actorLinks = linkedActor.actorLinks;
                linkedActor.safeUpdate({"system.actorLinks": actorLinks});
            }
        }

        if (this.id) {
            if (this.type === "npc" || this.type === "npc-vehicle") {
                this._convertLegacyNpcType();
            } else if (system.settings?.isNPC && this.prototypeToken.actorLink) {
                const documents = canvas.tokens?.placeables
                    ?.filter(t => t.actor?.id === this.id)
                    .map(t => t.document) ?? [];
                this.setActorLinkOnActorAndTokens(documents, false);
            } else if (!system.settings?.isNPC && !this.prototypeToken.actorLink) {
                const documents = canvas.tokens?.placeables
                    ?.filter(t => t.actor?.id === this.id)
                    .map(t => t.document) ?? [];
                this.setActorLinkOnActorAndTokens(documents, true);
            }
        }
    }

    /** @override */
    async _preCreate(data, options, user) {
        if (await super._preCreate(data, options, user) === false) return false;
        // A premade character is an NPC: every token on the map then has hit points of its own.
        if (this.type === "character" && !options.pack && isPremade(this._stats.compendiumSource)) {
            this.updateSource({"system.settings.isNPC": true, "prototypeToken.actorLink": false, "flags.sagaedition.npcMarked": true});
        }
        if (!["vehicle", "npc-vehicle"].includes(this.type) || options.pack) return;
        // Compendium vehicles have no hit points or shields of their own yet, just the default 10 and 0. Macros and
        // modules often copy them without saying where they came from, so anything but a copy of a vehicle that was
        // already in play (a duplicate, or a file it was exported to) counts as new.
        const {duplicateSource, exportSource} = this._stats;
        if (!options.fromCompendium && (duplicateSource || exportSource)) return;
        const {health, shields} = this.system;
        const stored = this._source.system;
        if (stored.health?.value === 10 && health.max > 0) this.updateSource({"system.health.value": health.max});
        if (!stored.shields?.value && shields?.max > 0) this.updateSource({"system.shields.value": shields.max});
    }

    /** @override */
    static migrateData(source) {
        migrateMounts(source);
        correctVehicle(source);
        pictureVehicle(source);
        return super.migrateData(source);
    }

    /**
     * NPCs are characters with a mark, so Foundry can't give them a sheet of their own by type. A sheet someone chose
     * for this actor, or a default sheet from a module, comes first.
     * @override
     */
    _getSheetClass() {
        const cls = super._getSheetClass();
        const sheets = SWSEActor.npcSheets;
        if (!sheets || cls !== sheets.full || !["character", "npc"].includes(this.type) || !this.isNPC) return cls;
        const chosen = this.flags.core?.sheetClass;
        if (chosen && chosen in (CONFIG.Actor.sheetClasses[this.type] ?? {})) return cls;
        return game.settings.get("sagaedition", "npcSheet") ? sheets.npc : cls;
    }

    /** Marked as an NPC, or a premade from before they were marked that no player owns. */
    get isNPC() {
        if (this.system.settings?.isNPC) return true;
        return !this.flags.sagaedition?.npcMarked && !this.hasPlayerOwner && !game.users?.some(user => user.character?.id === this.id)
            && isPremade(this._stats.compendiumSource ?? (this.pack ? this.uuid : null));
    }

    /** @override The mark or the setting may have changed since the sheet was last opened. */
    get sheet() {
        if (this._sheet && !this._sheet.rendered && this._sheet.constructor !== this._getSheetClass()) this._sheet = null;
        return super.sheet;
    }

    /**
     * Convert the legacy "npc"/"npc-vehicle" virtual types to their real type ("character"/"vehicle")
     * with the isNPC flag set. v14 forbids changing a Document's `type` unless the `system` field is
     * also replaced via a ForcedReplacement operator — without it the update throws and the conversion
     * retries forever. Runs once per actor; afterwards the type is real and this is a no-op.
     * @returns {Promise<boolean>} whether a conversion was performed
     */
    async _convertLegacyNpcType() {
        const targetType = this.type === "npc" ? "character"
            : this.type === "npc-vehicle" ? "vehicle" : null;
        if (!targetType) return false;
        const systemData = this.toObject().system;
        foundry.utils.setProperty(systemData, "settings.isNPC", true);
        await this.safeUpdate({
            type: targetType,
            system: foundry.data.operators.ForcedReplacement.create(systemData)
        }, {updateChanges: false});
        return true;
    }

    async handleTokenupdates() {
        // Dispatches token DB writes; must not run during synthetic/token-actor prepareData
        // (construction-time writes throw v14 semaphore/canvas errors). See handleActorLinks.
        if (this.isToken || this.pack) return;
        if (this.type === "character") {
            const tokenUpdates = {};

            if (!!this.system.settings.autoSizeToken) {

                //adjust tokens to size
                const newSize = sizeArray[getResolvedSize(this)]
                const gridSize = getGridSizeFromSize(newSize);
                tokenUpdates["width"] = gridSize;
                tokenUpdates["height"] = gridSize;
            }

            if (!!this.system.settings.allowSheetLighting) {
                let auraColors = getInheritableAttribute({attributeKey: "auraColor", entity: this, reduce: "VALUES"})

                auraColors = auraColors.filter(color => !!color).map(color => {
                    if (color.startsWith("#")) {
                        return color;
                    }
                    return COLORS[color];
                }).filter(color => !!color)

                const auraLuminosity = getInheritableAttribute({
                    attributeKey: "auraLuminosity",
                    entity: this,
                    reduce: "SUM"
                })
                tokenUpdates['light.luminosity'] = auraLuminosity || 0.30 + auraColors.length * 0.10

                const auraBright = getInheritableAttribute({attributeKey: "auraBright", entity: this, reduce: "SUM"})
                tokenUpdates['light.bright'] = auraBright || 0.20 + auraColors.length * 0.10

                const auraDim = getInheritableAttribute({attributeKey: "auraDim", entity: this, reduce: "SUM"})
                tokenUpdates['light.dim'] = auraDim || 0.50 + auraColors.length * 0.20

                tokenUpdates['light.color'] = mergeColor(auraColors);

                const auraAnimationType = getInheritableAttribute({
                    attributeKey: "auraAnimationType",
                    entity: this,
                    reduce: "FIRST"
                })
                if (auraAnimationType) {
                    const auraAnimationSpeed = getInheritableAttribute({
                        attributeKey: "auraAnimationSpeed",
                        entity: this,
                        reduce: "FIRST"
                    })
                    const auraAnimationIntensity = getInheritableAttribute({
                        attributeKey: "auraAnimationIntensity",
                        entity: this,
                        reduce: "FIRST"
                    })
                    tokenUpdates['animation'] = {
                        type: auraAnimationType,
                        speed: auraAnimationSpeed,
                        intensity: auraAnimationIntensity,
                        reverse: false
                    };
                }
            }


            if (Object.keys(tokenUpdates).length > 0) {
                const dependentTokens = this.getDependentTokens({linked: true});
                for (const tokenDocument of dependentTokens) {
                    if (tokenDocument._id && game) {
                        try {
                            await tokenDocument.update(tokenUpdates);
                        } catch (e) {
                            console.log(e)
                        }
                    }
                }
            }
        }
    }

    /**
     * Handles the deletion process for the object, including removing associated actor links, and delegates further deletion to the parent class method.
     *
     * @param {object} options - Configuration options for the delete operation.
     * @param {string} userId - The ID of the user initiating the deletion.
     * @return {Promise} A promise that resolves once all deletion operations are completed.
     */
    async _onDelete(options, userId) {
        const links = [];
        for (const actorLink of this.actorLinks) {
            // Only the other actor needs updating: this one is already gone, and the other may be gone too. One client,
            // the one that asked for the deletion, does it for everybody.
            const actor = game.actors.get(actorLink.id);
            if (actor && userId === game.user.id) {
                links.push(actor.removeActorLink(this, {skipReciprocal: true}));
            }
        }
        await Promise.all(links)
        return super._onDelete(options, userId);
    }

    /** A vehicle's skills use its crew's skills, so recalculate the vehicles this actor is crewing. */
    refreshCrewedVehicles() {
        if (this.isToken || this.pack || !["character", "npc"].includes(this.type)) return;
        for (const link of this.actorLinks) {
            const vehicle = game.actors.get(link.id);
            if (!vehicle || !["vehicle", "npc-vehicle"].includes(vehicle.type)) continue;
            vehicle.reset();
            if (vehicle.sheet?.rendered) vehicle.sheet.render();
        }
    }

    _onDeleteDescendantDocuments(parent, collection, documents, ids, options, userId) {
        super._onDeleteDescendantDocuments(parent, collection, documents, ids, options, userId);
        this.refreshCrewedVehicles();
    }

    _onCreateDescendantDocuments(parent, collection, documents, data, options, userId) {
        super._onCreateDescendantDocuments(parent, collection, documents, data, options, userId);
        this.refreshCrewedVehicles();

        //remove other condition ActiveEffects.  should identifying a condition ActiveEffect be done differently?
        if ("effects" === collection) {
            let activeEffect = documents[0];
            if (activeEffect.statuses.filter(status => status.startsWith('condition')).size > 0) {
                this.effects
                    .filter(effect => effect !== activeEffect && effect.statuses.filter(status => status.startsWith('condition')).size > 0)
                    .map(effect => effect.delete())
            }
        }
    }

    _onUpdate(changed, options, userId) {
        depthMerge(this._pendingUpdates, changed);
        super._onUpdate(changed, options, userId);
        this.refreshCrewedVehicles();
    }

    _onUpdateDescendantDocuments(parent, collection, documents, changes, options, userId) {
        super._onUpdateDescendantDocuments(parent, collection, documents, changes, options, userId);
        this.reset()
        this.refreshCrewedVehicles();
    }

    getRollData() {
        // Characters have "Initiative"; a vehicle uses its pilot's, "Initiative (Pilot)".
        this.system.initiative = Number(Object.entries(this.system.skills ?? {})
            .find(([key]) => key.toLowerCase().startsWith("initiative"))?.[1]?.value) || 0;
        return super.getRollData();
    }

    getCached(key, fn) {
        if (!this.cache || this.cacheDisabled) {
            return fn();
        }
        return this.cache.getCached(key, fn)
    }

    setResolvedVariable(key, variable, label, notes) {
        this.resolvedVariables.set(key, variable);
        this.resolvedLabels.set(key, label);
        this.resolvedNotes.set(key, Array.isArray(notes) ? notes : [notes]);
    }

    /**
     * Permission-safe, non-throwing update used widely across the system (especially for
     * reconciliation writes that may run when the document isn't fully owned/ready).
     * v14-native: no custom updateDocuments override and no recursive:false (that produced
     * ForcedReplacement operators which crash Object.seal on this system's data model).
     */
    async safeUpdate(data = {}, context = {}) {
        if (this.canUserModify(game.user, 'update') && !this.pack) {
            try {
                await this.update(data, context);
            } catch (e) {
                console.warn("failed update", e)
            }
        }
    }

    async setActorLinkOnActorAndTokens(documents, val) {
        if (this.canUserModify(game.user, 'update')) {
            for (let document of documents) {
                await document.update({'actorLink': val});
            }
        }
        await this.safeUpdate({"prototypeToken.actorLink": val})
    }

    get additionalStatusEffectChoices() {
        const effects = this.applicableEffects();
        let filter = effects
            .filter(e => !!e.flags.sagaedition?.tokenAccessible);
        return filter
            .map(effect => {
                return {
                    _id: effect.id,
                    id: effect.id,
                    title: effect.name,
                    src: effect.img,
                    isActive: !effect.disabled,
                    isOverlay: false
                }
            });
    }

    get actions(){
        let actions = [];
        actions.push(...generateAction(this, this.changes));
        for(let item of this.items){
            actions.push(...item.actions);
        }

        return actions;
    }

    applicableEffects() {
        const effects = []
        effects.push(...this.effects);
        this.items.forEach(item => {
            effects.push(...item.effects);
        })
        return effects;
    }

    async toggleStatusEffect(statusId, {active, overlay = false} = {}) {
        const effects = this.applicableEffects();
        const found = effects.find(effect => effect.id === statusId)

        if(found){
            found.disable(!found.disabled)
            return;
        }

        return super.toggleStatusEffect(statusId, {active, overlay});
    }

    applyActiveEffects() {
        //disable default effect resolution
    }



    get gravity(){
        let gravity = "Normal"
        let gravityEffect = this.effects.find(effect => !!effect && !!effect.statuses?.find(status => status.startsWith("gravity")))

        if (gravityEffect) {
            gravity = getEffectChanges(gravityEffect).find(change => change.key === "gravity")?.value ?? gravity
        }
        return gravity;
    }

    set gravity(value){
        this.setGroupedEffect('gravity', value, true);
    }

    ///start condition section
    get condition() {
        let condition = 0;

        let conditionEffect = this.effects.find(effect => !!effect && !!effect.statuses?.find(status => status.startsWith("condition")))

        if (conditionEffect) {
            condition = getEffectChanges(conditionEffect).find(change => change.key === "condition")?.value ?? condition
        }
        return condition;
    }

    set condition(value){
        this.setGroupedEffect('condition', value, true);
    }

    async reduceCondition(number = 1) {
        let conditionIndex = SWSE.conditionTrack.indexOf(`${this.condition}`);

        let implant = false;
        //if this is reducing condition then we should consider anything that increases that reduction
        if (number > 0 && getInheritableAttribute({entity: this, attributeKey: "implantDisruption", reduce: "OR"})) {
            implant = true;
            number++;
        }

        let newCondition = SWSE.conditionTrack[Math.max(Math.min(conditionIndex + number, 5), 0)];

        await this.setGroupedEffect('condition', newCondition, true);

        return {condition: newCondition, implant};
    }
    ///end condition section/


    get unarmedAttack(){
        return this.attack.unarmed
    }
    /**
     * these are emergent changes that all actors should have without adding them
     */
    // get defaultChanges(){
    //     let changes = [];
    //
    //     if(this.type === "character" && !this.isDroid){
    //         changes.push({"key": "unarmedDamageScalable", "value": "1d4"})
    //     }
    //
    //     return changes;
    // }

    //>>>>>>> actorlinks

    /**
     * The mounted weapons this actor can fire: a vehicle's own, or for a character those of the stations it crews.
     */
    getItemsFromRelationships() {
        const mountedWeapons = vehicle => vehicle.items.filter(item => item.type === "vehicleSystem"
            && item.system.subtype?.toLowerCase() === 'weapon systems' && !!item.system.equipped);
        if (['vehicle', 'npc-vehicle'].includes(this.type)) return mountedWeapons(this);

        const weapons = [];
        for (const link of this.actorLinks) {
            const vehicle = fromUuidSync(link.uuid) ?? game.actors?.get(link.id);
            if (!['vehicle', 'npc-vehicle'].includes(vehicle?.type)) continue;
            weapons.push(...mountedWeapons(vehicle).filter(item => {
                const station = mountStation(item.system.equipped);
                return station?.position === link.position && station.slot === toNumber(link.slot);
            }));
        }
        return weapons;
    }

    get passengers() {
        return this.getCached("passengers", () => {
            //TODO this has () in it and breaks things.  switched to FIRST reduce for now
            return getInheritableAttribute({
                entity: this,
                attributeKey: "passengers",
                reduce: "FIRST"
            })
        })
    }


    get subType() {
        return this.getCached("subType", () => {
            return getInheritableAttribute({
                entity: this,
                attributeKey: "vehicleSubType",
                reduce: "FIRST"
            })
        })
    }

    get maximumVelocity() {
        return this.getCached("maximumVelocity", () => {
             return getInheritableAttribute({
                entity: this,
                attributeKey: "maximumVelocity",
                reduce: "FIRST"
            })
        })
    }


    get cargoCapacity() {
//TODO make the summation reduce function handle units?
        return this.getCached("cargoCapacity", () => {
            const cargoCapacity = getInheritableAttribute({
                entity: this,
                attributeKey: "cargoCapacity",
                reduce: "FIRST"
            }) || 0;
            return {
                value: getInheritableAttribute({
                    entity: this,
                    attributeKey: "weight",
                    reduce: "SUM"
                }),
                capacity: `${cargoCapacity}`
            }
        })
    }


    get consumables() {
        return this.getCached("consumables", () => {
            return getInheritableAttribute({
                entity: this,
                attributeKey: "consumables",
                reduce: "FIRST"
            })
        })
    }

    get grapple() {
        return this.getCached("grapple", () => {
            let condition = getInheritableAttribute({
                entity: this,
                attributeKey: "condition",
                reduce: "SUM"
            });

            if(condition === "OUT"){
                condition = 0;
            }
            // A vehicle grapples with its pilot's base attack bonus (its own is normally 0). Without a pilot, the
            // generic crew's quality gives it.
            const pilotBab = ["vehicle", "npc-vehicle"].includes(this.type)
                ? ((this.pilot ?? getCrewByQuality(this.system.crewQuality?.quality)).baseAttackBonus || 0) : 0;
            return this.baseAttackBonus + pilotBab + Math.max(this.attributes.str.mod, this.attributes.dex.mod) + getInheritableAttribute({
                entity: this,
                attributeKey: "grappleBonus",
                reduce: "SUM"
            }) + getInheritableAttribute({
                entity: this,
                attributeKey: "grappleSizeModifier",
                reduce: "SUM"
            }) + this.smallGrapplePenalty + condition;
        })
    }

    /** Size traits only store the grapple bonus of big sizes. Without a size trait a character counts as Medium. */
    get smallGrapplePenalty() {
        return SMALL_GRAPPLE_PENALTY[knownSize(this)] ?? 0;
    }

    get fightingSpace() {
        return this.getCached("fightingSpace", () => {
            let vehicleFightingSpace = getInheritableAttribute({
                entity: this,
                attributeKey: "vehicleFightingSpace",
                reduce: "MAX"
            });
            let characterFightingSpace = getInheritableAttribute({
                entity: this,
                attributeKey: "characterFightingSpace",
                reduce: "MAX"
            });
            return {
                vehicle: vehicleFightingSpace,
                character: characterFightingSpace
            }
        })
    }

    get health() {
        return this.system.health;
    }
    get levelSummary(){
        return this.classes.length;
    }
    get classSummary(){
        return this._generateClassData(this.system).classSummary;
    }
    get classLevels(){
        return this._generateClassData(this.system).classLevels;
    }

    get defense(){
        return this.system.defense
    }

    get armors(){
        let armors = []

        for (const armor of this.equipped.filter(item => item.type === 'armor')) {
            armors.push(generateArmorBlock(this, armor));
        }
        return armors;
    }

    get armorItems() {
        return this.getCached("armors", () => {
            return filterItemsByTypes(this.items.values(), ["armor"]);
        })
    }

    get shields(){
        return this.getCached("shields", () => {
            return resolveShield(this)
        })
    }

    get secondWind(){
        let secondWind = this.system.secondWind || {}
        const bonusSecondWind = getInheritableAttribute({
            entity: this,
            attributeKey: "bonusSecondWind",
            reduce: "SUM"
        });
        secondWind.perDay = bonusSecondWind + (this.isHeroic ? 1 : 0)
        return secondWind;
    }

    get firstAid(){
        let firstAid = this.system.firstAid || {}
        firstAid.perDay = 1
        return firstAid;
    }

    get forcePoints(){
        // system.forcePoints is a NumberField (see traits.mjs). Do NOT mutate it into an
        // object here — that broke v14 strict form-submit validation. Return a computed
        // display object {quantity, roll} instead, leaving the schema field a number.
        const quantity = Number.isInteger(this.system.forcePoints)
            ? this.system.forcePoints
            : (this.system.forcePoints?.quantity || 0);

        const forceDieSize = getInheritableAttribute({
            entity: this,
            attributeKey: "forceDieSize",
            reduce: "FIRST"
        });
        const forceDie = !!forceDieSize ? forceDieSize : 6

        const forceDieCount = this.levelSummary > 14 ? 3 : (this.levelSummary > 7 ? 2 : 1);
        const roll = `${forceDieCount}d${forceDie}kh`

        return {quantity, roll};
    }

    // get remainingSkills(){
    //     let remainingSkills = getAvailableTrainedSkillCount(this);
    //     remainingSkills = remainingSkills - this.trainedSkills.length;
    //     return remainingSkills < 0 ? false : remainingSkills;
    // }
    // get tooManySkills(){
    //
    //     let remainingSkills = getAvailableTrainedSkillCount(this);
    //     remainingSkills = remainingSkills - this.trainedSkills.length;
    //     return remainingSkills < 0 ? Math.abs(remainingSkills) : false;
    // }

    get hyperdrive() {
        return this.getCached("hyperdrive", () => {
            let hyperdrives = this.itemTypes["vehicleSystem"]
                .filter(item => item.changes.find(change => change.key === "hyperdrive") && item.equipped)
                .map(item => {
                    return {
                        hClass: parseInt(item.changes.find(change => change.key === "hyperdrive").value),
                        item: item
                    }
                });

            let primaryValue = Infinity
            let primary;

            if(hyperdrives.length > 0){
                for(let hyperdrive of hyperdrives){
                    if(hyperdrive.hClass < primaryValue){
                        primaryValue = hyperdrive.hClass;
                        primary = hyperdrive;
                    }
                }
            }

            hyperdrives = hyperdrives.filter( h => h !== primary);
            let backupValue = Infinity
            let backup;
            if(hyperdrives.length > 0){
                for(let hyperdrive of hyperdrives){
                    if(hyperdrive.hClass < backupValue){
                        backupValue = hyperdrive.hClass;
                        backup = hyperdrive;
                    }
                }
            }

            return { primary: primary?.item, backup: backup?.item }
        })
    }


    get isHeroic() {
        if(!!this._isHeroic && this.partialMock){
            return this._isHeroic
        }

        return this.getCached("isHeroic", () => {
            return getInheritableAttribute({
                entity: this,
                attributeKey: "isHeroic",
                reduce: "OR"
            });
        })
    }



    /**
     * @return [SWSEActor]
     */
    get linkedActors(){
        return this.getCached("linkedActors", () => {
            return new Map(this.actorLinks.map(actorLink => [actorLink.position, fromUuidSync(actorLink.uuid)]).filter(actorLink => !!(actorLink[1])));
        })
    }

    get actorLinks() {
        return this.getCached("actorLinks", () => {
            return Array.isArray(this.system.actorLinks) ? this.system.actorLinks || [] : [];
        })
    }

    get feats(){
        return this.resolveFeats().activeFeats
    }

    get inactiveFeats(){
        return this.resolveFeats().inactiveProvidedFeats
    }

    /**
     *
     * @param actor {SWSEActor}
     * @param context {Object}
     */
    async removeActorLink(actor, context = {}) {
        if (!context.skipReciprocal && actor) {
            await actor.removeActorLink(this, {skipReciprocal: true});
        }
        let update = {};
        update['system.actorLinks'] = this.actorLinks.filter(c => c.uuid !== actor.uuid)
        if (!context.skipUpdate) {
            await this.safeUpdate(update);
        }
        return update;
    }

    /**
     *
     * @param actor {SWSEActor}
     * @param position {String}
     * @param slot {Number}
     * @param context {Object}
     */
    async addActorLink(actor, position, slot, context = {}) {
        if (actor.id === this.id) {
            return;
        }
        if (!context.skipReciprocal) {
            await actor.addActorLink(this, position, slot, {skipReciprocal: true});
        }
        const link = this.getCachedLinkData(actor.type, position, actor, {
            id: actor.id,
            uuid: actor.uuid,
            position,
            slot
        })
        let update = {};
        const links = this.actorLinks.filter(link => link.uuid !== actor.uuid && !(link.position === position && `${link.slot}` === `${slot}`));
        links.push(link)
        update['system.actorLinks'] = links;

        await this.safeUpdate(update);
    }

    /**
     * Prepare Computer type specific data
     */
    _prepareComputerData(actorData) {
        let div = document.createElement("DIV");
        div.innerHTML = actorData.data.content;
        let rough = div.textContent || div.innerText || "";
        let toks = rough.split("\n");
        for (let tok of toks) {

        }
        rough = toks.join("");
        actorData.pages = JSON.parse(rough, (key, value) => {
            console.log(key); // log the current property name, the last is "".
            return value;     // return the unchanged property value.
        });
    }

    get vehicleTemplate() {
        return this.getCached("vehicleTemplate", () => {
            let vehicleBaseTypes = filterItemsByTypes(this.items.values(), ["vehicleBaseType"]);
            return (vehicleBaseTypes.length > 0 ? vehicleBaseTypes[0] : null);
        })
    }



    get uninstalled() {
        return this.getCached("uninstalled", () => {
            return this.itemTypes['vehicleSystem'].filter(item => !item.system.equipped);
        })
    }

    get installed() {
        return this.getCached("installed", () => {
            return this.itemTypes['vehicleSystem'].filter(item => item.system.equipped === 'installed');
        })
    }

    /**
     * The actor currently assigned to the Pilot crew station, if any.
     * Crew links are stored on system.actorLinks as {id, uuid, position, slot}.
     * Returns the resolved SWSEActor (with .items / .heroicLevel / .baseAttackBonus)
     * or undefined when the Pilot seat is empty. Drives vehicle Reflex (pilot's
     * heroic level vs. armor) and Grapple (pilot's BAB).
     * @returns {SWSEActor|undefined}
     */
    get pilot() {
        return this.getCached("pilot", () => {
            const link = this.actorLinks.find(l => l.position === "Pilot");
            if (!link) return undefined;
            return game.actors?.get(link.id) ?? (link.uuid ? fromUuidSync(link.uuid) : undefined) ?? undefined;
        })
    }

    get pilotInstalled() {
        return this.getCached("pilotInstalled", () => {
            return this.itemTypes['vehicleSystem'].filter(item => item.system.equipped === 'pilotInstalled');
        })
    }

    get gunnerPositions() {
        return this.getCached("gunnerPositions", () => {
            let items = this.itemTypes['vehicleSystem'];
            let positions = items.filter(item => !!item.system.equipped)
                .map(item => item.system.equipped)
                .filter(unique)
                .filter(e => e.startsWith("gunnerInstalled"))
                .map(e => {
                    return {
                        id: e,
                        numericId: toNumber(e.substring(15)),
                        installed: items.filter(item => item.system.equipped === e)
                    };
                });
            return positions.sort((a, b) => a.numericId > b.numericId ? 1 : -1);
        })
    }



    get species() {
        return this.getCached("species", () => {
            const speciesList = filterItemsByTypes(this.items.values(), ["species"]);
            return (speciesList.length > 0 ? speciesList[0] : null);
        })
    }


    get partialMock() {
        return this._partialMock ?? false;
    }

    set partialMock(value) {
        this._partialMock = value;
    }

    set isHeroic(value){
        if(!this.partialMock){
            throw new Error("Cannot set isHeroic on a real actor");
        }
        this._isHeroic = value;
    }
    /**
     *
     * @return {[]}
     */
    get classes() {
        // return this.getCached("classes", () => {
        if(this._classes && this.partialMock){
            return this._classes;
        }
        let classes = [];
        for (let co of this.itemTypes.class) for (let [i, characterLevel] of co.levelsTaken.entries()) {
            const levelOfClass = i + 1;
            let leveledClass = {}
            leveledClass.id = co.id;
            leveledClass.img = co.img;
            leveledClass.name = co.name;
            leveledClass.levelUpHitPoints = co.levelUpHitPoints;
            leveledClass.canRerollHealth = co.canRerollHealth(characterLevel);
            leveledClass.classLevelHealth = co.classLevelHealth(levelOfClass, characterLevel);
            leveledClass.isLatest = false;
            leveledClass.classLevel = levelOfClass;
            leveledClass.characterLevel = characterLevel;
            leveledClass.isFollowerTemplate = co.isFollowerTemplate

            classes.push(leveledClass);
        }

        classes = classes.sort((a, b) => a.characterLevel > b.characterLevel ? 1 : -1);
        if (classes.length > 0) {
            classes[classes.length - 1].isLatest = true;
        }
        return classes;
        //})
    }

    set classes(classes){
        if(!this.partialMock){
            throw new Error("Cannot set classes on a real actor");
        }
        this._classes = classes;
    }


    get poorlyFormattedClasses() {
        return filterItemsByTypes(this.items.values(), ["class"]).filter(c => c.levelsTaken.length === 0);
    }

    get weapons() {
        return this.itemTypes["weapons"]
    }

    get equipment() {
        return this.itemTypes["equipment"]
    }

    get templates() {
        return this.itemTypes["template"].filter(item => !item.system.hasItemOwner);
    }

    get traits() {
        return filterItemsByTypes(inheritableItems(this), ["trait"]).sort(ALPHA_FINAL_NAME);
    }

    get talents() {
        return this.itemTypes["talent"]
    }

    get powers() {
        return this.itemTypes["forcePower"]
    }

    get languages() {
        return this.itemTypes["language"]
    }

    get background() {
        let backgrounds = this.itemTypes["background"];
        return (backgrounds.length > 0 ? backgrounds[0] : null);
    }

    get destiny() {
        let destinies = this.itemTypes["destiny"];
        return (destinies.length > 0 ? destinies[0] : null);
    }

    get secrets() {
        return this.itemTypes["forceSecret"]
    }

    get techniques() {
        return this.itemTypes["forceTechnique"]
    }

    get affiliations() {
        return this.itemTypes["affiliation"]
    }

    get regimens() {
        return this.itemTypes["forceRegimen"]
    }

    get naturalWeapons() {
        return this.itemTypes["beastAttack"]
    }

    get specialSenses() {
        return this.itemTypes["beastSense"]
    }

    get speciesTypes() {
        return this.itemTypes["beastType"]
    }

    get specialQualities() {
        return this.itemTypes["beastQuality"]
    }

    get isBeast() {
        return this.getCached("isBeast", () => {
            return !!this.classes.find(c => c.name === "Beast") || this.naturalWeapons.length > 0
                || this.specialSenses.length > 0
                || this.speciesTypes.length > 0
                || this.specialQualities.length > 0;
        })
    }



    initializeCharacterSettings() {
        this.settings = [];
        // Computers have no data model and no per-actor settings.
        if (!this.system?.settings) return;
        this.settings.push({type: "boolean", path: "system.settings.isNPC", label: "Is NPC", value: this.system.settings.isNPC})
        this.settings.push({type: "boolean", path: "system.settings.autoSizeToken", label: "Autosize Token based on actor size?", value: this.system.settings.autoSizeToken})
        this.settings.push({type: "boolean", path: "system.settings.allowSheetLighting", label: "Allow Sheet to modify token lighting", value: this.system.settings.allowSheetLighting})
        this.settings.push({
            type: "boolean",
            path: "system.settings.ignorePrerequisites",
            label: "Ignore Prerequisites",
            value: this.system.settings.ignorePrerequisites
        });
        this.settings.push({
            type: "boolean",
            path: "system.settings.ignorePrerequisitesOnDrop",
            label: "Ignore Prerequisites when adding new Items",
            value: this.system.settings.ignorePrerequisitesOnDrop
        })
        if(this.type === "character"){
            this.settings.push({
                type: "select",
                path: "system.settings.attributeGeneration",
                label: "Ability Generation Type",
                value: this.system.settings.attributeGeneration || "Default",
                options: [
                    {value: "Default", display: "Default", tooltip: "Uses System Preference"},
                    {value: "Manual", display: "Manual", tooltip: "Your Attributes are exactly as you enter them"},
                    {value: "Semi-Manual", display: "Semi-Manual", tooltip: "Enter Base Stat and bonuses will be applied from species, class, etc"},
                    {value: "Roll", display: "Roll", tooltip: "Roll and assign stats"},
                    {value: "Point Buy", display: "Point Buy", tooltip: "Point buy rules. droids should be expected to have a lower point buy value because they have one fewer stats"},
                    {value: "Standard Array", display: "Standard Array", tooltip: "Assign the Standard Array"}
                ]
            })
        }

        //this.system.settings.push({type: "text", path: "system.externalEditorLink", label: "External Editor Link (Saga Workshop)", value: this.system.externalEditorLink})
    }

    async removeItems(itemIds) {
        let ids = [];
        ids.push(...itemIds)

        for (let itemId of itemIds) {
            await this.removeChildItems(itemId);
            ids.push(...await this.getSuppliedItems(itemId));

            for (const linkedActor of this.linkedActors.values()) {
                const removedIds = await linkedActor.getSuppliedItems(itemId);
                linkedActor.deleteEmbeddedDocuments("Item", removedIds);
            }
        }
        await this.deleteEmbeddedDocuments("Item", ids);
    }

    async removeItem(itemId) {
        await this.removeChildItems(itemId);
        let ids = await this.getSuppliedItems(itemId);
        ids.push(itemId);

        for (const linkedActor of this.linkedActors.values()) {
            const removedIds = await linkedActor.getSuppliedItems(itemId);
            await linkedActor.deleteEmbeddedDocuments("Item", removedIds);
        }

        await this.deleteEmbeddedDocuments("Item", ids);
    }

    async removeClassLevel(itemId) {
        let classItem = this.items.get(itemId)
        const levelsTaken = classItem.levelsTaken;
        if (levelsTaken.length > 1) {
            await classItem.safeUpdate({"system.levelsTaken": levelsTaken.slice(0, levelsTaken.length - 1)});
        } else {
            await this.removeItem(itemId);
        }
    }

    async removeChildItems(itemId) {
        let itemToDelete = this.items.get(itemId);
        if (!itemToDelete) {
            return;
        }
        for (let childItem of itemToDelete.system?.items || []) {
            let ownedItem = this.items.get(childItem._id);
            await itemToDelete.revokeOwnership(ownedItem);
        }
    }

    async getSuppliedItems(id) {
        return this.items.filter(item => item.system.supplier?.id === id).map(item => item.id) || []
    }



    get age() {
        return this.system.age;
    }

    get changes() {
        return this.system.changes;
    }

    get toggles() {
        return this.system.toggles;
    }

    get inheritedChanges() {
        return getInheritableAttribute({entity: this, attributeFilter: "ACTOR_INHERITABLE", skipLocal: true})
    }

    get sex() {
        return this.system.sex;
    }

    get gridSpeeds() {
        return this.getCached("gridSpeed", () => {
            if (["vehicle", "npc-vehicle"].includes(this.type)) {
                const vehicleSpeed = getInheritableAttribute({
                    entity: this,
                    attributeKey: "speedStarshipScale",
                    reduce: "SUM"
                });
                const characterSpeed = getInheritableAttribute({
                    entity: this,
                    attributeKey: "speedCharacterScale",
                    reduce: "SUM"
                })
                // Built from a base type, a vehicle keeps its speed as text and doesn't own the base type.
                const typed = scale => this.items.some(item => item.type === "vehicleBaseType") ? 0
                    : parseInt(this.system.vehicle?.speed?.[scale]) || 0;
                return [
                    {type: "Vehicle Scale", value: vehicleSpeed + typed("starshipScale")},
                    {type: "Character Scale", value: characterSpeed + typed("characterScale")}
                ]
            } else {
                let attributes = getInheritableAttribute({
                    entity: this,
                    attributeKey: 'speed', reduce: "VALUES"
                })

                attributes = attributes.map(speed => {
                    let result = /([\w\s->]*)\s(\d*)/.exec(speed)
                    return {type: result[1], value: parseInt(result[2])}
                })

                if (attributes.length === 0) {
                    attributes.push({type: "Stationary", value: 0});
                }
                const armorType = this.slowingArmorType;

                const conversions = attributes.filter(attribute=> attribute.type.includes("->")).map(attribute => attribute.type)

                attributes = attributes.filter(attribute=> !attribute.type.includes("->"))

                const longStride = !["Medium", "Heavy"].includes(this.heaviestArmorType) && hasFeat(this, "Long Stride") ? 2 : 0;
                const baseBonus = longStride + toNumber(getInheritableAttribute({entity: this, attributeKey: "speedBonus", reduce: "SUM"}));

                return attributes.map(speed => this.applySpeedBonus(speed, baseBonus))
                    .map(speed => this.applyArmorSpeedPenalty(speed, armorType))
                    .map(speed => this.applySpeedBonus(speed, this.wearsMobileArmor ? 1 : 0))
                    .map(speed => this.applyConditionSpeedPenalty(speed, armorType))
                    .map(speed => this.applyWeightSpeedPenalty(speed, armorType))
                    .map(speed => this.applyConversions(speed, conversions))
            }

        })
    }

    get heaviestArmorType() {
        const worn = this.equipped.filter(item => item.type === "armor").map(armor => armor.armorType);
        return ["Heavy", "Medium", "Light"].find(type => worn.includes(type)) ?? "";
    }

    /** The Juggernaut talent: armor the character is proficient with slows neither walking nor running. */
    get isJuggernaut() {
        return this.items.some(item => item.type === "talent" && item.name === "Juggernaut")
            && this.equipped.every(item => item.type !== "armor" || item._parentIsProficientWithArmor());
    }

    /** The armor that lowers this character's speed. Heavy armor doesn't slow a trained Gossam commando. */
    get slowingArmorType() {
        const type = this.heaviestArmorType;
        const isCommando = this.items.some(item => item.type === "feat" && item.name === "Gossam Commando Training");
        return this.isJuggernaut || (type === "Heavy" && isCommando) ? "" : type;
    }

    get speed() {
        return this.gridSpeeds.map(speed => `${speed.type} ${speed.value}`).join(" / ");
    }

    /** Heavy armor or a heavy load: running is three times speed instead of four. */
    get runsSlowly() {
        return (this.heaviestArmorType === "Heavy" && !this.isJuggernaut)
            || this.hasHeavyLoad;
    }

    /** The load slows you and hinders some skills. Never true when loads are switched off in the settings. */
    get hasHeavyLoad() {
        return game.settings.get("sagaedition", "enableEncumbranceByWeight") && this.carriedWeight > 0 && this.carriedWeight >= this.heavyLoad;
    }

    /** Carrying so much that one square is a whole round's movement. */
    get isStrained() {
        return game.settings.get("sagaedition", "enableEncumbranceByWeight") && this.carriedWeight > this.strainCapacity;
    }

    /** Carrying more than can be moved at all. */
    get isOverloaded() {
        return game.settings.get("sagaedition", "enableEncumbranceByWeight") && this.carriedWeight > this.maximumCapacity;
    }

    // getter for further speed calculations
    get resolvedSpeed() {
        return parseInt(/([\w\s]*)\s(\d*)/.exec(this.speed)[2]);
    }

    /** The Mobile Armor upgrade: medium and heavy armor slows its wearer 1 square less. */
    get wearsMobileArmor() {
        return this.equipped.some(item => item.type === "armor" && ["Medium", "Heavy"].includes(item.armorType)
            && [...(item.effects ?? [])].some(effect => effect.name === "Mobile Armor"));
    }

    /**
     * raises a speed on the ground. Flying, swimming, climbing and burrowing speeds are something of their own.
     * @param speed {{type: string, value: number}}
     * @param bonus {number}
     */
    applySpeedBonus(speed, bonus) {
        if (bonus && speed.value > 0 && !/^(fly|swim|climb|burrow)/i.test(speed.type.trim())) speed.value += bonus;
        return speed;
    }

    /**
     * applies the speed penalty from wearing armor
     * @param speed {object}
     * @param speed.type {string}
     * @param speed.value {number}
     * @param armorType {string}
     * @return
     */
    applyArmorSpeedPenalty(speed, armorType) {
        if (!armorType || "Light" === armorType) {
            return speed;
        }
        speed.value = Math.floor(speed.value * 3 / 4)
        return speed;
    }

    /**
     * applies the speed penalty from your condition
     * @param speed {object}
     * @param speed.type {string}
     * @param speed.value {number}
     * @return
     */
    applyConditionSpeedPenalty(speed) {
        let multipliers = getInheritableAttribute({
            entity: this,
            attributeKey: "speedMultiplier",
            reduce: "VALUES"
        })

        multipliers.forEach(m => speed.value = parseFloat(m) * speed.value)
        return speed
    }

    /**
     * applies the speed penalty from your carry weight. Armor and a heavy load slow only once between them.
     * @param speed {object}
     * @param speed.type {string}
     * @param speed.value {number}
     * @param armorType {string} the armor that already lowered this speed
     * @return
     */
    applyWeightSpeedPenalty(speed, armorType = "") {
        if (this.isOverloaded) {
            speed.value = 0;
        } else if (this.hasHeavyLoad) {
            if ("Fly Speed" === speed.type) {
                speed.value = 0;
            } else if (this.isStrained) {
                speed.value = Math.min(speed.value, 1);
            } else if (!["Medium", "Heavy"].includes(armorType)) {
                speed.value = Math.floor(speed.value * 3 / 4)
            }
        }

        return speed
    }

    get carriedWeight(){
        return this.weight.carriedWeight;
    }

    get heavyLoad(){
        return this.weight.heavyLoad;
    }

    get strainCapacity(){
        return this.weight.strainCapacity;
    }

    get maximumCapacity(){
        return this.weight.maximumCapacity;
    }


    get equippedWeapons() {
        return this.equipped
            .filter(item => 'weapon' === item.type)
    }

    getInstalledWeapons() {
        return SWSEActor._getEquippedItems(this.system, this.inventoryItems)
    }

    resolveFeats() {
        return this.getCached("feats", () => {
            let feats = filterItemsByTypes(this.items.values(), ["feat"]);
            let activeFeats = filterItemsByTypes(inheritableItems(this), ["feat"]);
            let removeFeats = [];
            let inactiveProvidedFeats = [];
            for (let feat of feats) {
                let active = activeFeats.includes(feat)
                if (!active) {
                    if (!feat.system.supplier) {
                        removeFeats.push(feat);
                    } else {
                        inactiveProvidedFeats.push(feat);
                    }
                }
            }

            return {activeFeats, removeFeats, inactiveProvidedFeats};
        })
    }

    getVariable(variableName) {
        let swseActor = this;
        return getVariableFromActorData(swseActor, variableName);
    }
    /**
     * @param {string} effectGrouper
     * @param changeValue
     * @param skipRenderOnClear if this is set to true, the clearing of the previous grouped status effect will not trigger a redraw
     * might make this the default after looking at it
     */
    async setGroupedEffect(effectGrouper, changeValue, skipRenderOnClear = false) {
        const matches = c => c.key === effectGrouper && `${c.value}` === `${changeValue}`;
        let localEffect = this.effects.find(e => getEffectChanges(e).find(matches))

        let statusEffect = CONFIG.statusEffects.find(e => getEffectChanges(e).find(matches))

        if(localEffect && statusEffect){
            // Copy instead of mutating the shared CONFIG.statusEffects entry.
            statusEffect = {...statusEffect, changes: getEffectChanges(localEffect)};
        }
        //only skip the refresh if we are adding a new effect, not if we are only removing
        await this.clearGroupedEffect(effectGrouper, skipRenderOnClear && !!statusEffect);

        await this.activateStatusEffect(statusEffect);
    }

    /**
     * @param {string} effectGrouper
     */
    async clearGroupedEffect(effectGrouper, skipRenderOnClear = false) {
        const ids = [];
        for (const effect of this.effects) {
            if(effect.statuses.find(status => status.startsWith(effectGrouper))){
                if(effect.origin){
                    if(!effect.isDisabled){
                        effect.disable(true)
                    }
                } else {
                    ids.push(effect.id);
                }
            }
        }

        await this.deleteEmbeddedDocuments("ActiveEffect", ids, {render: !skipRenderOnClear});
    }

    changeShields(number) {
        const data = {}
        data["system.shields.value"] = Math.max(this.shields.value + number, 0);
        this.safeUpdate(data)
    }


    async activateStatusEffect(statusEffect) {
        if (!statusEffect) {
            return;
        }

        if(statusEffect.origin){
            statusEffect.disable(false);
            return;
        }

        const createData = foundry.utils.deepClone(statusEffect);
        createData.name = game.i18n.localize(statusEffect.name);
        createData["statuses"] = [statusEffect.id]
        delete createData.id;
        const cls = getDocumentClass("ActiveEffect");
        await cls.create(createData, {parent: this});
    }

    /**
     * this should be where damage is actually applied.  since most users cannot apply damage, this instead queues it up for a user with privs to do it.  probably should find a better way of doing it than a chat message
     *
     * @param options
     * @param options.damage
     * @param options.damageType
     * @param options.skipShields
     * @param options.skipDamageReduction
     * @param options.affectDamageThreshold
     * @param options.halfDamage
     * @param options.effects {{threshold: number, reduction: number, steps: object[]}} from the attacker's talents
     * @param options.steps {number} down the condition track, whatever the damage
     * @param options.lines {string[]} what to say first on the card
     * @param options.denied {boolean} the target had no Dexterity bonus against this attack
     * @return {Promise<void>}
     */
    async applyDamage(options) {
        let totalDamage = toNumber(options.damage);

        if(options.halfDamage){
            totalDamage = Math.floor(totalDamage/2);
        }

        const damageTypes = `${options.damageType ?? ""}`.split(COMMMA_LIST);
        const kind = specialKind(options.damageType);
        // Stun and ion are kinds of energy damage, also for a weapon that only says "Stun".
        if (kind && !damageTypes.includes("Energy")) damageTypes.push("Energy");

        const lines = [...(options.lines ?? [])];
        let shieldChange = 0;
        if (!options.skipShields && !bypassShields(damageTypes)) {
            let shields = this.system.shields;
            let shieldValue = shields.value;
            if (shields.active && shieldValue > 0) {
                if (totalDamage > shieldValue) {
                    shieldChange = -5;
                    lines.push("Shields overwhelmed: rating drops by 5");
                } else {
                    lines.push("Stopped by shields");
                }
                totalDamage = Math.max(totalDamage - shieldValue, 0);
            }
        }

        if (!options.skipDamageReduction) {
            let damageReductions = getInheritableAttribute({entity: this, attributeKey: "damageReduction"})
            let lightsaberResistance = getInheritableAttribute({
                entity: this,
                attributeKey: "blocksLightsaber",
                reduce: "OR"
            })

            if (!damageTypes.includes("Lightsabers") || lightsaberResistance) {
                for (let damageReduction of damageReductions) {
                    let modifier = damageReduction.modifier || "";

                    let modifiers = modifier.split(COMMMA_LIST);
                    let innerJoin1 = innerJoin(damageTypes, modifiers);
                    if (!modifier || innerJoin1.length === 0) {
                        const reduction = Math.max(toNumber(damageReduction.value) - (options.effects?.reduction ?? 0), 0);
                        totalDamage = Math.max(totalDamage - reduction, 0)
                    }
                }
                const near = totalDamage > 0 ? reductionNear(this) : 0;
                const best = Math.max(0, ...damageReductions.map(dr => toNumber(dr.value)));
                const shared = Math.max(near - Math.max((options.effects?.reduction ?? 0) - best, 0), 0);
                if (shared) {
                    totalDamage = Math.max(totalDamage - shared, 0);
                    lines.push(`Strength in Numbers takes off up to ${shared}`);
                }
            }
        }

        const resistance = damageTypes.includes("Energy") ? energyResistance(this) : 0;
        if (resistance && !options.skipDamageReduction && totalDamage > 0) {
            totalDamage = Math.max(totalDamage - resistance, 0);
            lines.push(`Energy Resistance takes off up to ${resistance}`);
        }

        const damageThreshhold = Math.max(this.system.defense.damageThreshold.total - (options.effects?.threshold ?? 0), 0);
        const effect = damageEffect({
            damage: totalDamage, kind,
            affected: kind === "ion" ? this.isAffectedByIon : this.isEffectedByStun,
            health: this.system.health.value, threshold: damageThreshhold,
            down: hasStatus(this, "unconscious", "conditionHelpless") || (this.system.health.max > 0 && this.system.health.value <= 0)
        });
        totalDamage = effect.damage;
        lines.push(...effect.lines);
        // Most of these talents only work on characters, and System Hit only on vehicles.
        const vehicle = ["vehicle", "npc-vehicle"].includes(this.type);
        const talents = vehicle || ["character", "npc"].includes(this.type)
            ? stepsTaken(options.effects?.steps, {denied: options.denied, damage: totalDamage, beatsThreshold: effect.reached, vehicle}) : [];
        lines.push(...talents.map(name => `${name}: one step down the condition track`));
        const moved = (options.affectDamageThreshold ? effect.steps : 0) + talents.length + (options.steps ?? 0);
        const further = moved > 0 && options.effects?.zeal ? 1 : 0;
        if (further) lines.push(`Inspire Zeal (${options.effects.zeal}): one more step down the condition track`);

        await this._postDamage({
            damage: totalDamage,
            shields: shieldChange,
            steps: moved + further,
            lines, messageMode: options.messageMode,
            fate: effect.fate ? {id: effect.fate, spared: !!effect.spared} : null
        });
    }

    async applyHealing(options) {
        const missing = Math.max(this.system.health.max - this.system.health.value, 0);
        const asked = toNumber(options.heal);
        if (hasStatus(this, "dead")) {
            await this._postDamage({damage: 0, healing: true, lines: ["Too late for healing. Take the Dead status away first if that is wrong."]});
            return;
        }
        const amount = Math.min(asked, missing);
        // Any healing wakes somebody up and moves them one step up the condition track.
        const revive = asked > 0 && hasStatus(this, "unconscious", "conditionHelpless");
        await this._postDamage({
            damage: -amount, healing: true, revive, secondWind: options.secondWind,
            steps: -((options.steps ?? 0) + (revive ? 1 : 0)),
            lines: [...(options.lines ?? []), ...(amount === missing ? ["At full health"] : [])]
        });
    }

    /**
     * Carry out damage or healing and say so in chat. Somebody who may not change this actor only posts the message;
     * the GM's client then does the rest (see chat-messages.mjs).
     */
    async _postDamage({damage, shields = 0, steps = 0, healing = false, lines = [], fate = null, revive = false, secondWind, text, messageMode}) {
        let context = {
            type: "damage-result",
            state: "pending",
            damageTarget: this.uuid,
            name: this.token?.name ?? this.name,
            img: this.token?.texture?.src ?? this.img,
            amount: Math.abs(damage),
            damage, shields, steps, healing, lines, fate, revive, secondWind, text
        };
        if (this.isOwner) context = await this.resolveDamage(context);
        return postCard({actor: this, token: this.token, content: await this.damageCard(context), flags: context, messageMode});
    }

    damageCard(context) {
        return damageTakenCard(context);
    }

    /** @return {Promise<object>} the context, now with what changed, so that it can be undone */
    async resolveDamage(context) {
        const before = {health: this.system.health.value, condition: `${this.condition}`, shields: this.system.shields?.value ?? 0};
        const update = {};
        if (context.damage) update["system.health.value"] = Math.max(before.health - context.damage, Math.min(before.health, 0));
        if (context.shields) update["system.shields.value"] = Math.max(before.shields + context.shields, 0);
        if (!foundry.utils.isEmpty(update)) await this.safeUpdate(update);

        const lines = [...(context.lines ?? [])];
        let condition = before.condition;
        if (context.steps) {
            const moved = await this.reduceCondition(context.steps);
            condition = moved.condition;
            // Whoever is brought down is at the bottom anyway.
            if (condition !== before.condition && !context.fate) {
                lines.push(condition === "OUT" ? "Bottom of the condition track" : `Condition track: now ${condition}`);
            }
            if (moved.implant) lines.push("One more step because of Implant Disruption");
        }
        const added = [];
        const removed = [];
        let fate = context.fate;
        if (!fate && condition === "OUT" && before.condition !== "OUT") fate = {id: "unconscious"};
        if (fate) {
            const {label, statuses} = this._fate(fate.id);
            for (const id of statuses) {
                if (hasStatus(this, id)) continue;
                await this.toggleStatusEffect(id, {active: true, overlay: id !== "prone"});
                added.push(id);
            }
            fate = {...fate, label, canSurvive: !!fate.spared && !this._isVehicle && this.forcePoints.quantity > 0};
        }
        if (context.revive) {
            if (hasStatus(this, "unconscious")) {
                await this.toggleStatusEffect("unconscious", {active: false});
                removed.push("unconscious");
            }
            lines.push(hasStatus(this, "prone") ? "Awake again, but still prone" : "Awake again");
        }
        return {
            ...context, state: "done", lines, before, fate,
            after: {
                health: update["system.health.value"] ?? before.health,
                shields: update["system.shields.value"] ?? before.shields,
                condition, added, removed
            }
        };
    }

    get _isVehicle() {
        return ["vehicle", "npc-vehicle"].includes(this.type);
    }

    /** What being brought down is called for this actor, and the statuses that go with it. */
    _fate(id) {
        const {creature, machine, statuses} = FATES[id];
        const label = this.isDroid || !["character", "npc"].includes(this.type) ? machine : creature;
        // A disabled vehicle is at the bottom of the condition track, and has no use for the other two.
        return {label, statuses: this._isVehicle ? statuses.filter(s => s === "dead") : statuses};
    }

    /** Spend a Force Point to fall unconscious instead of dying. */
    async surviveDamage(context) {
        const {quantity} = this.forcePoints;
        if (!context.fate?.canSurvive || quantity <= 0) {
            ui.notifications.warn(`${this.name} has no Force Point to spend.`);
            return null;
        }
        await this.safeUpdate({"system.forcePoints": quantity - 1});
        await this.toggleStatusEffect("dead", {active: false});
        const {label, statuses} = this._fate("unconscious");
        const added = context.after.added.filter(id => id !== "dead");
        for (const id of statuses) {
            if (hasStatus(this, id)) continue;
            await this.toggleStatusEffect(id, {active: true, overlay: id !== "prone"});
            added.push(id);
        }
        return {
            ...context, fate: {id: "unconscious", label, spared: false, canSurvive: false}, lines: [...context.lines, "Spent a Force Point to survive"],
            after: {...context.after, added, forcePoint: true}
        };
    }

    /** Give back what one damage card took, leaving anything that happened since as it is. */
    async undoDamage(context) {
        const {before, after} = context;
        const update = {};
        if (before.health !== after.health) {
            update["system.health.value"] = Math.min(this.system.health.value + before.health - after.health,
                Math.max(this.system.health.max, before.health));
        }
        if (before.shields !== after.shields) {
            update["system.shields.value"] = this.system.shields.value + before.shields - after.shields;
        }
        if (!foundry.utils.isEmpty(update)) await this.safeUpdate(update);
        if (before.condition !== after.condition && `${this.condition}` === after.condition) {
            await this.setGroupedEffect("condition", before.condition, true);
        }
        for (const id of after.added ?? []) await this.toggleStatusEffect(id, {active: false});
        for (const id of after.removed ?? []) await this.toggleStatusEffect(id, {active: true, overlay: true});
        if (after.forcePoint) await this.safeUpdate({"system.forcePoints": this.forcePoints.quantity + 1});
        if (Number.isInteger(context.secondWind)) await returnSecondWind(this, context.secondWind);
        return {...context, state: "undone", undone: true};
    }

    get recoveryActions(){
        return this.system.recoveryActions || 0;
    }

    get totalRecoveryActions(){
        return 3;
    }

    async setAttributes(attributes) {
        let update = {};
        for (let [key, ability] of Object.entries(attributes)) {
            update[`system.abilities.${key}.base`] = ability;
        }
        await this.safeUpdate(update);
    }

    async addChange(change) {
        // let update = {};
        // update[`system.changes`] = this.system.changes || [];
        // update[`system.changes`].push(change);

        let item = { name: "Change", type: "trait", system:{changes: [change]} };

        await this.createEmbeddedDocuments("Item", [item], {render: false, noHook: true, noRenderTemplate: true})
        //await this.safeUpdate(update);
    }


    get attributes() {
        return this.system.abilities;
    }

    getAttributeBases() {
        let response = {};
        for (let [key, attribute] of Object.entries(this.attributes)) {
            response[key] = attribute.base;
        }
        return response;
    }

    getAttributeBonuses() {
        let response = {};
        for (let [key, attribute] of Object.entries(this.attributes)) {
            response[key] = attribute.bonus;
        }
        return response;
    }


    /**
     *
     * @param {string} attributeName
     */
    getAttribute(attributeName) {
        let swseActor = this;
        return SWSEActor.getActorAttribute(swseActor, attributeName);
    }

    /**
     *
     * @param actor {SWSEActor}
     * @param attributeName
     * @param options
     * @return {*}
     */
    static getActorAttribute(actor, attributeName, options) {
        let attributes = actor.attributes;
        let attribute = attributes[toShortAttribute(attributeName).toLowerCase()];

        return attribute.total;
    }

    getHalfCharacterLevel(round = "down") {
        if (round === "down") {
            return Math.floor(this.characterLevel / 2);
        } else if (round === "up") {
            return Math.ceil(this.characterLevel / 2);
        }
    }

    get halfHeroicLevel() {
        return Math.floor(this.heroicLevel / 2);
    }

    get characterLevel() {
        return this.getCached("characterLevel", () => {
            const classes = this.classes;
            if (classes) {
                let charLevel = classes.length;
                this.resolvedVariables.set("@charLevel", charLevel);
                return charLevel;
            }
            return 0;
        })
    }

    get heroicLevel() {
        return this.getCached("heroicLevel", () => {
            if (this.classes) {
                const classObjects = filterItemsByTypes(this.items.values(), ["class"]);
                let heroicLevel = 0;
                let charLevel = 0;
                for (let co of classObjects) {
                    if (getInheritableAttribute({
                        entity: co,
                        attributeKey: "isHeroic",
                        reduce: "OR"
                    })) {
                        heroicLevel += co.system.levelsTaken.length;
                    }
                    charLevel += co.system.levelsTaken.length;
                }
                this.resolvedVariables.set("@heroicLevel", heroicLevel);
                this.resolvedVariables.set("@charLevel", charLevel);
                return heroicLevel;
            }
            return 0;
        })
    }
    get hideForce() {
        return this.getCached("hideForce", () => {
            return !getInheritableAttribute({
                entity: this,
                attributeKey: "forceSensitivity",
                reduce: "OR"
            });
        })
    }

    set isDroid(isDroid){
        if(!this.partialMock){
            throw new Error("Cannot set isDroid on a real actor");
        }
        this._isDroid = isDroid;
    }

    /**
     * @return boolean
     */
    get isDroid() {
        if(this._isDroid && this.partialMock){
            return this._isDroid ?? false;
        }

        if (this.type === 'vehicle' || this.type === 'npc-vehicle') {
            return false;
        } else {
            for (const species of this.itemTypes.species) {
                for (const change of species.system.changes) {
                    if (change.key === "isDroid" && (change.value === true || change.value === "true")) {
                        return true;
                    }
                }
            }
            return false;
        }
    }

    /**
     * @return boolean
     */
    /** Ion damage disables droids, vehicles, devices and creatures with cybernetics. */
    get isAffectedByIon(){
        if(this.isDroid || ["vehicle", "npc-vehicle", "computer"].includes(this.type)){
            return true;
        }

        for(const implant of this.itemTypes["implant"].filter(implant => implant.system?.equipped === "equipped")){
            const isCybernetic = getInheritableAttribute({entity: implant, attributeKey: "cybernetic", reduce: "OR"});
            const isShielded = getInheritableAttribute({entity: implant, attributeKey: "ionShielded", reduce: "OR"});

            if(isCybernetic && !isShielded){
                return true;
            }
        }
        return false;
    }

    get isEffectedByStun(){
        return !(this.isDroid || this.type === 'vehicle' || this.type === 'npc-vehicle');

    }

    get trainedSkills() {
        return this.getCached("trainedSkills", () => {
            const given = this.skillsTrainedByItems;
            return this.skills.filter(skill => skill && (skill.trained || given.has(skill.label.toLowerCase())));
        })
    }

    get untrainedSkills() {
        return this.getCached("untrainedSkills", () => {
            const given = this.skillsTrainedByItems;
            return this.skills.filter(skill => skill && !skill.trained && !given.has(skill.label.toLowerCase()));
        })
    }

    /**
     * The skills that a trait trains by itself, in lower case. Read straight from the items: prerequisites ask for the
     * trained skills before the skills are worked out, and inherited attributes ask for the prerequisites.
     */
    get skillsTrainedByItems() {
        return this.getCached("skillsTrainedByItems", () => new Set([...this.items]
            .flatMap(item => Object.values(item.system?.changes ?? {}))
            .filter(change => change?.key === "automaticTrainedSkill" && change.value)
            .map(change => skillInUse(`${change.value}`).toLowerCase())));
    }

    get skills() {
        return this.getCached("skills", () => {
            return Object.entries(this.system.skills ?? {}).map(entry => {
                let value = entry[1];
                value.label = entry[0].titleCase();
                return value;
            });
        })
    }

    get focusSkills() {
        return this.getCached("focusSkills", () => {
            return getInheritableAttribute({
                entity: this,
                attributeKey: "skillFocus",
                reduce: "VALUES"
            })
        })
    }

    get inactiveProvidedFeats() {
        return this.system.inactiveProvidedFeats;
    }

    /**
     *
     * @param item {SWSEItem}
     * @returns {(function(*))|*|false}
     */
    isEquipable(item) {
        let isDroid = this.isDroid;
        return item.isEquipable
            || (isDroid && item.isDroidPart)
            || (!isDroid && item.isBioPart);
    }

    /**
     * Extracts important stats from the class
     */
    _generateClassData() {
        let classLevels = {};

        for (let characterClass of this.classes) {
            if (!classLevels[characterClass.name]) {
                classLevels[characterClass.name] = 0;
            }
            ++classLevels[characterClass.name]
        }

        let classSummary = Object.entries(classLevels).map((entity) => `${entity[0]} ${entity[1]}`).join(' / ');

        return {level: this.classes.length, classSummary, classLevels};
    }

    get handleLevelBasedAttributeBonuses() {

        if (this.system.attributeGenerationType === "Manual") {
            return 0;
        }

        let characterLevel = this.classes.length;

        return (characterLevel - (characterLevel % 4)) / 4
    }

    ignoreCon() {
        // Droids and vehicles have no Constitution score.
        return this.isDroid || ["vehicle", "npc-vehicle"].includes(this.type);
    }


    static _getEquippedItems(system, items, equipTypes) {
        if (!equipTypes) {
            return items.filter(item => !item.system.equipped);
        }
        equipTypes = Array.isArray(equipTypes) ? equipTypes : [equipTypes];

        return items.filter(item => equipTypes.includes(item.system.equipped));
    }
    get inventoryItems() {
        return this.getCached("inventoryItems", () => {
            const inventoryItems = [];
            for (const type of ['weapon', 'armor', 'equipment', 'vehicleSystem', 'droid system', 'implant']) {
                inventoryItems.push(...this.itemTypes[type])
            }
            return inventoryItems.filter(item => !item.system.hasItemOwner);
        })

    }
    get cargo() {
        return this.inventoryItems.filter(item => !item.system.equipped)
    }

    get equipped() {
        return this.getCached("equipped", () => {
            return SWSEActor._getEquippedItems(this.system, this.inventoryItems, "equipped").filter(item => this.isEquipable(item));
        })
    }

    get unequipped() {
        return this.getCached("unequipped", () => {
            return this.inventoryItems.filter(item => this.isEquipable(item) && !item.system.equipped);
        })
    }

    get inventory() {
        return this.getCached("inventory", () => {
            return this.inventoryItems.filter(item => !this.isEquipable(item));
        })
    }

    _getClassSkills() {
        let classSkills = new Set()
        let skills = getInheritableAttribute({
            entity: this,
            attributeKey: "classSkill", reduce: "VALUES"
        });

        for (let skill of skills) {
            if (["knowledge (all skills, taken individually)", "knowledge (all types, taken individually)"].includes(skill.toLowerCase())) {
                classSkills.add("knowledge (galactic lore)");
                classSkills.add("knowledge (bureaucracy)");
                classSkills.add("knowledge (life sciences)");
                classSkills.add("knowledge (physical sciences)");
                classSkills.add("knowledge (social sciences)");
                classSkills.add("knowledge (tactics)");
                classSkills.add("knowledge (technology)");
            } else {
                classSkills.add(skill.toLowerCase())
            }
        }

        return classSkills;
    }


    /**
     *
     * @param ability {string}
     * @returns {*}
     */
    getAttributeMod(ability) {
        if (!ability) return;
        return this.attributes[ability.toLowerCase()]?.mod;
    }
    getTraitAttributesByKey(attributeKey) {
        // let values = [];
        // for (let trait of this.traits) {
        //     values.push(...this.getAttributesFromItem(trait._id, attributeKey));
        // }
        return getInheritableAttribute({
            entity: this,
            attributeKey,

            itemFilter: (item => item.type === "trait")
        });
    }
    getAbilitySkillBonus(skill) {
        //TODO camelcase and simplify unless this could be more complex?  DEPRACATED, use skill bonus
        if (skill.toLowerCase() === 'stealth') {
            return getInheritableAttribute({
                entity: this,
                attributeKey: 'sneakModifier',
                reduce: "SUM"
            });
        }
        if (skill.toLowerCase() === 'perception') {
            return getInheritableAttribute({
                entity: this,
                attributeKey: 'perceptionModifier',
                reduce: "SUM"
            });
        }
        return 0;
    }




    itemsWithTypes(types){
        const items = [];
        for(let type of types){
            try{
                items.push(...this.itemTypes[type])
            } catch (e) {
                console.error("INVALID ITEM TYPE: " + type, e);
            }
        }
        return items;
    }
    /**
     *
     * @param item {SWSEItem}
     * @returns {boolean}
     */
    hasItem(item) {
        const strings = Array.from(this.items.values())
            .map(i => `${i.finalName}:${i.type}`);
        return strings
            .includes(`${item.finalName}:${item.type}`);
    }

    hasAnyOf(items) {
        for (const item of items) {
            if (this.hasItem(item)) {
                return true;
            }
        }
        return false;
    }

    /**
     *
     * @param item {SWSEItem}
     * @returns {number}
     */
    countItem(item) {
        const searchString = `${item.finalName}:${item.type}`;
        return Array.from(this.items.values())
            .map(i => `${i.finalName}:${i.type}`)
            .filter(i => i === searchString).length;
    }



    get availableItems(){
        return this.getCached("availableItems", () => {
            const availableItems = {};
            availableItems['Ability Score Level Bonus'] = this.handleLevelBasedAttributeBonuses;

            let dynamicGroups = {};
            let specificProvided = {};
            if(getInheritableAttribute({
                    entity: this,
                    attributeKey: "telekineticProdigy",
                    reduce: "OR"
                })){

                const forceTrainingCount = getInheritableAttribute({entity: this, attributeKey: "forceTraining", reduce: "COUNT"})
                const moveObjectCount = this.itemTypes["forcePower"].filter(power => power.name === "Move Object").length

                availableItems['Telekinetic Force Powers'] = Math.min(forceTrainingCount, moveObjectCount)
            }

            const provides = getInheritableAttribute({
                entity: this,
                attributeKey: "provides"
            });
            for (let provided of provides) {
                let key = provided.value;
                let value = 1;
                if (key.includes(":")) {
                    let toks = key.split(":");
                    key = toks[0];
                    if (toks.length === 2) {
                        value = resolveExpression(toks[1], this)
                    } else if (toks.length === 3) {
                        key = toks[0]
                        value = 1;
                        specificProvided[toks[1] + ":" + toks[2]] = toks[0];
                    }
                }

                if (key.endsWith("Starting Feats")) {
                    //this means we need to check the source of the provision to figure out what feats are included
                    let providingItem = this.items.get(provided.source);

                    dynamicGroups[key] = this._explodeFeatNames(getInheritableAttribute({
                        entity: providingItem,
                        attributeKey: "classFeat",
                        reduce: "VALUES"
                    }));
                }
                availableItems[key] = availableItems[key] ? availableItems[key] + value : value;
            }

            for (let consumed of getInheritableAttribute({
                entity: this,
                attributeKey: "consumes",
                reduce: "VALUES"
            })) {
                let key = consumed;
                let value = 1;
                if (key.includes(":")) {
                    let toks = key.split(":");
                    key = toks[0];
                    if (toks.length === 2) {
                        value = resolveExpression(toks[1], this)
                    }
                }
                availableItems[key] = availableItems[key] ? availableItems[key] - value : 0 - value;
            }

            let classLevel = this.classes?.length;
            availableItems['General Feats'] = 1 + Math.floor(classLevel / 3) + (availableItems['General Feats'] ? availableItems['General Feats'] : 0);

            let bonusTalentTrees = getInheritableAttribute({
                entity: this,
                attributeKey: "bonusTalentTree",
                reduce: "VALUES"
            });

            let bonusTreeTalents = [];

            for (let talent of this.talents || []) {
                if (talent.system.supplier?.id) {
                    continue;
                }
                let type = talent.system.activeCategory || talent.system.talentTreeSource;
                let providers = talent.system.possibleProviders || [];
                providers.push(talent.system.bonusTalentTree)


                if (!type) {
                    type = specificProvided[`TALENT:${talent.finalName}`] || type;
                }

                if (!type) {
                    let types = innerJoin(providers, Object.keys(availableItems))
                    if (types && types.length > 0) {
                        type = types[0]
                    }
                }

                if (!type && innerJoin(bonusTalentTrees, providers).length > 0) {
                    bonusTreeTalents.push(talent);
                    continue;
                }

                this.reduceAvailableItem(availableItems, type);  //talentTreeSource is the old one

            }

            for (let talent of bonusTreeTalents) {
                let type = Object.keys(availableItems).find(item => item.includes("Talent"))
                this.reduceAvailableItem(availableItems, type);
            }

            for (let feat of this.feats) {
                if (feat.system.supplier.id) {
                    continue;
                }
                const type = featCategory(feat, availableItems, specificProvided, dynamicGroups);

                this.reduceAvailableItem(availableItems, type, 1, "General Feats");
            }
            this.reduceAvailableItem(availableItems, "Force Secret", this.secrets.length);
            this.reduceAvailableItem(availableItems, "Force Technique", this.techniques.length);
            for (let forcePower of this.powers.filter(power => !isStarshipManeuver(power))) {
                this.reduceAvailableItem(availableItems, forcePower.system.activeCategory || "Force Powers", forcePower.system.quantity, "Force Powers");
            }
            countStarshipManeuvers(availableItems, {
                feats: this.itemTypes.feat, powers: this.itemTypes.forcePower, wisdom: this.system.abilities?.wis?.mod
            });

            return availableItems;
        });

    }


    reduceAvailableItem(availableItems, type, reduceBy = 1, backupType) {
        // Unattributable items are reported via the build warnings
        // (see CharacterDataModel#_reduceAvailable / warningsFromActor).
        reduceAvailable(availableItems, type, reduceBy, backupType);
    }

    cleanSkillName(key) {
        return titleCase(key).replace("Knowledge ", "K").replace("(", "").replace(")", "").replace(" ", "").replace(" ", "")
    }
    /**
     * Run the item macros made by dragging an item to the hotbar. A weapon attacks; anything else opens its sheet,
     * which is what Foundry's own macro for a dropped item does.
     * @param itemIds {[{id: string, provider: string}]}
     */
    async rollOwnedItem(itemIds) {
        for (const {id, provider} of itemIds) {
            const owner = provider ? getActorFromId(provider) : this;
            const item = owner?.items.get(id);
            const attack = this.attack.attacks.find(a => a.weaponId === (item?.uuid ?? id));
            if (attack) {
                await makeAttack({actorUUID: this.uuid, attackKeys: [attack.attackKey]});
            } else if (item) {
                await item.sheet.render(true);
            } else {
                ui.notifications.warn(`${this.name} no longer has this item.`);
            }
        }
    }

    async sendRollToChat(template, formula, modifications, notes, name, actor) {
        let roll = await new Roll(formula).roll();
        roll.toMessage({
            speaker: ChatMessage.getSpeaker({actor}),
            flavor: name
        });
    }

    async _onCreate(item, options, userId) {
        if (item.type === "character" || item.type === "vehicle") {
            await this.safeUpdate({"token.actorLink": true}, {updateChanges: false});
        }
        // Legacy "npc"/"npc-vehicle" types convert to their real type (+isNPC). v14 requires a
        // ForcedReplacement on `system` for a type change — see _convertLegacyNpcType.
        if (item.type === "npc" || item.type === "npc-vehicle") {
            await this._convertLegacyNpcType();
        }


        // if (userId === game.user._id) {
        //     await updateChanges.call(this);
        // }

        super._onCreate(item, options, userId);

        const automaticFeats = game.settings.get("sagaedition", "automaticItems")
        const featTokens = automaticFeats.split(",").filter(f => !!f).map(f => {
            f = f.trim();
            const toks = f.split(":");
            if (toks[1].length > 0 && toks[0].length > 0) return {name: toks[1], type: toks[0], granted: "Automatic from system configuration"}
        });
        this.addItems({items: featTokens, provided: true})
    }

    get credits() {
        return this.system.credits || 0;
    }

    set credits(credits) {
        this.safeUpdate({'system.credits': credits})
    }

    set shields(shields) {
        this.safeUpdate({'system.shields.value': shields < 0 ? 0 : shields})
    }


    setAge(age) {
        this.safeUpdate({'system.details.age': age}).then(() => {})
    }

    setGender(sex, gender) {
        this.safeUpdate({'system.details.sex': sex, 'system.details.gender': gender}).then(()=> {})
    }


    getAttributeLevelBonus(level) {
        console.log(this.system)
        return this.system.levelAttributeBonus[level];
    }

    setAttributeLevelBonus(level, attributeLevelBonus) {
        let data = {};
        data[`data.levelAttributeBonus.${level}`] = attributeLevelBonus;
        this.safeUpdate(data)
    }

    get shouldLockAttributes() {
        const find = this.items.find(trait => trait.type === "trait" && trait.name === 'Disable Attribute Modification');
        if (find?.system.prerequisite) {
            console.error(find);
        }
        return find || false;
    }

    get isForceSensitive() {
        const forceSensitivity = this.items.find(i => i.name === "Force Sensitivity")
        return !!forceSensitivity && !this.isDroid;
    }

    get baseAttackBonus() {
        return this._baseAttackBonus();
    }

    _baseAttackBonus(override) {
        if (override) {
            return getInheritableAttribute({
                entity: this,
                attributeKey: "baseAttackBonus",
                embeddedItemOverride: override,
                reduce: "SUM"
            });
        }
        return this.getCached("baseAttackBonus", () => {
            return getInheritableAttribute({
                entity: this,
                attributeKey: "baseAttackBonus",
                reduce: "SUM"
            });
        })
    }

    /**
     *
     * @returns {undefined|SWSEItem}
     */
    get size() {
        return this.getCached("size", () => {
            const sizeIndex = getResolvedSize(this);
            return {name: sizeArray[sizeIndex], sizeIndex: sizeIndex};
        })
    }

    getItemContainingInheritableAttribute(key, value) {
        let attributes = getInheritableAttribute({
            entity: this,
            attributeKey: key
        });
        if (value !== undefined) {
            attributes = attributes.filter(item => item.value === value);
        }
        let sourceIds = attributes.map(item => item.source).distinct()
        return sourceIds.map(sourceId => this.items.get(sourceId));
    }








    //ADDING ITEMS


    /**
     * Checks prerequisites of an entity and offers available context
     * @param entity {SWSEItem}
     * @param context {Object}
     * @param context.newFromCompendium {boolean} is this a new item from the compendium
     * @param context.modifications {[ProvidedItem]}
     * @param context.skipPrerequisite {boolean} should this item ignore prerequisites?
     * @param context.isUpload {boolean} is this part of a bulk upload (TODO we should probably deprecate this and do a better job of generating the upload data)
     * @param context.isFirstLevel {boolean} does this item represent the first level for a character?
     * @param context.provided {boolean} is this a new item from the compendium
     * TODO refactor this
     */
    async checkPrerequisitesAndResolveOptions(entity, item, context) {

        let choices = await activateChoices(entity, context);
        if (!choices.success) {
            return false;
        }

        if (!context.isUpload && !context.provided && !context.skipPrerequisite && !item.provided) {
            context.actor = this;
            context.entity = entity;
            context.ignoreAvailability = item.ignoreAvailability;
            for (const validator of VALIDATORS) {
                if (!(await validator(context))) {
                    return false;
                }
            }
        }
        if (entity.type === "class") {
            let levels = [0];
            for (let clazz of this.itemTypes.class) {
                levels.push(...(clazz.levelsTaken || []))
            }

            let nextLevel = item.firstLevel ? 1 : Math.max(...levels) + 1

            let existing = this.itemTypes.class.find(item => item.name === entity.name)
            if (existing) {
                let levels = existing.levelsTaken || [];
                levels.push(nextLevel);
                await existing.safeUpdate({"system.levelsTaken": levels});
                let notificationMessage = `<li>Took level of ${existing.name}</li>`
                return {notificationMessage, addedItem: undefined}
            }

            entity.system.levelsTaken = [nextLevel];
        }

        if(context.isUpload){

            if (entity.type === "feat") {
                const classes = CLASSES_BY_STARTING_FEAT[entity.name];
                if (classes) {
                    for (let charClass of classes) {
                        entity.system.possibleProviders.push(`${charClass} Starting Feats`)
                    }
                }
                if (entity.name === 'Skill Training') {
                    SWSEActor.updateOrAddChange(entity, "trainedSkills", "1");
                    SWSEActor.removeChange(entity, "automaticTrainedSkill");
                }
            }

            if (entity.type === "trait") {
                if (entity.name === 'Bonus Trained Skill') {
                    SWSEActor.updateOrAddChange(entity, "trainedSkills", "1");
                    SWSEActor.removeChange(entity, "automaticTrainedSkill");
                }
                if (entity.name === 'Bonus Feat' && !payload) {
                    SWSEActor.updateOrAddChange(entity, "provides", "General Feats");
                }
            }
        }

        let providedItems = entity.getProvidedItems() || [];
        //on uploads add "provide" changes for classFeats

        if(entity.type === "vehicleBaseType"){

            const toBeAdded = [];
            if (!this.suppressDialog) {
                await foundry.applications.api.DialogV2.confirm({
                    window: {title: `Overwrite Vehicle attributes?`},
                    content: `<p>Overwriting attributes will overwrite attributes from previous base types.  Would you like to continue?</p>`,
                    yes: {
                        callback: async () => {
                            await this.applyVehicleAttributes(entity)
                            toBeAdded.push(...entity.getProvidedItems())
                        }
                    }
                })
            } else {
                await this.applyVehicleAttributes(entity)
                toBeAdded.push(...entity.getProvidedItems())
            }


            return {addedItem: entity, toBeAdded: toBeAdded}
        }

        if (context.isUpload) {
            if (entity.type === "class") {
                let availableClassFeats = getInheritableAttribute({
                    entity: entity,
                    attributeKey: "availableClassFeats",
                    reduce: "SUM"
                });
                let classFeats = getInheritableAttribute({
                    entity: entity,
                    attributeKey: "classFeat",
                    reduce: "VALUES"
                });
                if (!availableClassFeats) {
                    availableClassFeats = classFeats.length
                }
                const provision = startingFeatProvision(entity.name, {
                    isFirstLevel: context.isFirstLevel,
                    availableClassFeats,
                    // The new class item isn't on the actor yet (_isFirstLevelOfClass expects it to be),
                    // so this is the first level of the class when no class item of that name is.
                    firstLevelOfClass: !this.itemTypes.class.some(c => c.name === entity.name),
                });
                if (provision) {
                    SWSEActor.updateOrAddChange(entity, "provides", provision, true)
                }

            }

            for (let addProvider of providedItems.filter(i => i.type !== "trait")) {
                SWSEActor.updateOrAddChange(entity, "provides", `${entity.name} ${entity.type} ${addProvider.type}:${addProvider.type.toUpperCase()}:${addProvider.name}`, true)
            }
            providedItems = providedItems.filter(i => i.type === "trait")
        }
        providedItems.push(...choices.items);

        const modifications = context.modifications || [];
        const nonMods = [];
        for (const providedItem of providedItems) {
            if (providedItem.modifier) {
                modifications.push(providedItem);
            } else {
                nonMods.push(providedItem)
            }
        }

        //let shouldLazyLoad = entity.type !== "class" && modifications.length === 0 && nonMods.length === 0;
        let addedItem;
        const toBeAdded = [];

        //if (shouldLazyLoad) {
       //     toBeAdded.push(entity.toObject(false))
        //} else {
            let providedItemContext = Object.assign({}, context);
            providedItemContext.newFromCompendium = false;
            providedItemContext.provided = true;
            providedItemContext.skipPrerequisite = true;

            addedItem = (await this.createEmbeddedDocuments("Item", [entity.toObject(false)], {render: false, noHook: true, noRenderTemplate: true}))[0];
            nonMods.forEach(item => item.parent = addedItem)
            toBeAdded.push(...nonMods);

            if (entity.type === "class") {
                toBeAdded.push(...await this.addClassFeats(addedItem, providedItemContext));
            }

            const resolvedMods = (await Promise.all(modifications.map(m => resolveEntity(m)))).map(m=>m.entity);
            if (addedItem) await addedItem.addItemModificationEffectsFromItems(resolvedMods, providedItemContext);
       // }


        return {addedItem: addedItem, toBeAdded: toBeAdded};
    }



    static updateOrAddChange(entity, key, value, forceAdd = false) {
        let find = (entity.system.changes || Object.values(entity.system.attributes)).find(v => v.key === key);

        if (find && !forceAdd) {
            find.value = value;
        } else {
            entity.system.changes = entity.system.changes || [];
            entity.system.changes.push({value, key})
        }
    }

    static removeChange(entity, key, forceAdd = false, source = undefined) {
        entity.system.changes = (entity.system.changes || Object.values(entity.system.attributes)).filter(v => v.key !== key && v.source !== source);
    }

    /**
     * Adds Feats provided by a class and provides choices to the player when one is available
     * @param item {SWSEItem}
     * @param context
     * @return [SWSEItem] to be added
     */
    async addClassFeats(item, context) {
        if (context.isUpload) {
            return [];
        }

        const toBeAdded = [];
        let feats = getInheritableAttribute({
            entity: item,
            attributeKey: "classFeat",
            reduce: "VALUES"
        }).map(feat => cleanItemName(feat));

        if (feats.length === 0) {
            return [];
        }

        let isFirstLevelOfClass = this._isFirstLevelOfClass(item.name);
        let availableClassFeats = getInheritableAttribute({
            entity: item,
            attributeKey: "availableClassFeats",
            reduce: "SUM"
        });

        const currentFeats = this.feats || [];
        if (context.isFirstLevel) {
            if (!(availableClassFeats > 0 && availableClassFeats < feats.length)) {
                toBeAdded.push(... (feats.flatMap(feat => {
                    return [ {
                        type: 'FEAT',
                        name: feat,
                        parent: item
                    }]
                })))

                if (!this.suppressDialog) {
                    foundry.applications.api.DialogV2.prompt({
                        window: {title: "Adding Class Starting Feats"},
                        content: `Adding class starting feats: <ul>${feats.filter(name => !!name).join(", ")}</ul>`,
                        ok: {label: "Ok"}
                    });
                }
            } else {
                let ownedFeats = currentFeats.map(f => f.finalName);
                for (let i = 0; i < availableClassFeats; i++) {
                    const availableFeats = this._explodeFeatNames(feats);
                    const selectFeatResponse = await this.selectFeat(availableFeats, ownedFeats, item, context);
                    toBeAdded.push(...selectFeatResponse.items)
                    ownedFeats.push(selectFeatResponse.feat)
                }
            }
        } else if (isFirstLevelOfClass) {
            const availableFeats = this._explodeFeatNames(feats);
            availableFeats.push(...(getInheritableAttribute({
                entity: item,
                attributeKey: "multiclassFeat",
                reduce: "VALUES"
            }).map(feat => cleanItemName(feat))))

            let ownedFeats = currentFeats.map(f => f.finalName);
            const selectFeatResponse = await this.selectFeat(availableFeats, ownedFeats, item, context);
            toBeAdded.push(...selectFeatResponse.items)
        }

        toBeAdded.forEach(item => item.ignoreAvailability = true)

        return toBeAdded;
    }

    async selectFeat(availableFeats, ownedFeats, parentItem, context) {
        if (context.itemAnswers) {
            for (const feat of context.itemAnswers) {
                if (availableFeats.includes(feat)) {

                    const items = [{
                        type: 'FEAT',
                        name: feat,
                        parent: parentItem
                    }];
                    return {feat, items};
                }
            }
        }

        let options = "";
        for (let feat of availableFeats) {
            let owned = "";
            let overlappingFeats = ownedFeats.filter(f => f === feat);
            if (overlappingFeats.length > 0) {
                owned = "<i>(you already have this feat)</i>"
            }
            options += `<option value="${feat}">${feat}${owned}</option>`
        }

        return await foundry.applications.api.DialogV2.prompt({
            window: {title: `Select a Starting feat from this class`},
            content: `<p>Select a Starting feat from this class</p>
                        <div><select id='feat'>${options}</select>
                        </div>`,
            ok: {
                label: "Confirm",
                callback: (event, button, dialog) => {
                    let feat = dialog.element.querySelector("#feat").value;
                    let addItemsCriteria = JSON.parse(JSON.stringify(context));
                    const items = [ {
                        type: 'FEAT',
                        name: feat,
                        parent: parentItem
                    }];
                    addItemsCriteria.items = items;
                    return {feat, items};
                }
            }
        });
    }

    _isFirstLevelOfClass(name) {
        let items = this.items.filter(i => i.name === name);
        return items.length === 1;
    }


    _explodeFeatNames(feats) {
        let explode = [];
        const skils = skills();
        const focused = this.focusSkills.map(skill => skillInUse(skill).toLowerCase());
        for (let feat of feats) {
            if ("Skill Focus" === feat) {
                skils.forEach(skill => {
                    if (skill && !focused.includes(skill.toLowerCase())) {
                        explode.push(`${feat} (${skill})`);
                    }
                })
            } else {
                explode.push(feat)
            }
        }
        return explode;
    }


    /**
     *
     * @param criteria
     * @param criteria.items {[{name: string,type: string, parent: undefined | {name: string, id: string, type: string}}]}
     * @param criteria.returnAdded this flag makes the method return added items
     * @returns {string | [SWSEItem]}
     */
    async addItems(criteria = {}) {
        const providedItems = [];
        if (!criteria.items) {
            return [];
        }

        for (const item of criteria.items.filter(item => !!item)) {
            if (item.quantity > 0) {
                for (let i = 0; i < item.quantity; i++) {
                    providedItems.push(item)
                }
            } else {
                providedItems.push(item)
            }
        }



        let notificationMessages = "";
        let addedItems = [];
        const lazyAdd = [];
        for (let providedItem of providedItems.filter(item => (item.name && item.type) || (item.uuid && item.type) || (item.id && item.pack) || item.duplicate)) {
            criteria.items = [];

            const {notificationMessage, addedItem, toBeAdded} = await this.addItem(providedItem, criteria);
            if (toBeAdded) {
                lazyAdd.push(...toBeAdded);
            }
            notificationMessages += notificationMessage;
            if (addedItem) {
                addedItems.push(addedItem);
            }
        }
        if (lazyAdd.length > 0) {
                addedItems.push(...await this.addItems( {items: lazyAdd}))
        }

        let addedToFollowers = getInheritableAttribute({entity: addedItems, attributeKey: "followerProvides"})
        if(addedToFollowers.length > 0) {
            for (const linkedActor of this.linkedActors.values()) {
                if(linkedActor.isFollower){
                    await linkedActor.addProvided(addedToFollowers)
                }
            }
        }


        this.sheet.render(false)
        if (criteria.returnAdded) {
            return addedItems;
        }

        return notificationMessages;
    }

    get isFollower(){
        return getInheritableAttribute({entity: this, attributeKey:"follower", reduce: "OR"})
    }


    /**
     *
     * @param provided
     * @return {Promise<void>}
     * TODO is this being used?
     */
    async addProvided(provided){
        const provideTypes = ['FEAT', 'TALENT']
        const providedItems = []
        for (const s of provided) {
            const toks = s.value.split(":");
            const parent = {name: s.sourceString, id: s.source ,type: "UNKNOWN"}

            if(provideTypes.includes(toks[0].toUpperCase())){
                providedItems.push({name: toks[1], type: toks[0], parent: parent})
                continue;
            }

            providedItems.push({name: "Provides ("+s.value+")", type: "trait", system: {changes: [{key: "provides", value: s.value}]}, parent:parent})
            //await this.addChange({key: "provides", value: s.value})
        }
        await this.addItems({items: providedItems, provided: true});
    }

    /**
     *
     * @param item
     * @param options
     * @return {Promise<{addedItem, notificationMessage: (string|string), toBeAdded: *[]}|{}|{addedItem: undefined, notificationMessage: string}>}
     */
    async addItem(item, options) {
        //TODO FUTURE WORK let namedCrew = item.namedCrew; //TODO Provides a list of named crew.  in the future this should check actor compendiums for an actor to add.
        let {payload, itemName, entity, createdItem} = await resolveEntity(item);

        if (!entity) {
            if (options.suppressWarnings) {
                console.debug(`attempted to add ${JSON.stringify(item)}`)
            } else {
                item.parent = null
                console.warn(`attempted to add ${JSON.stringify(item)}`)
            }
            return {};
        }
        entity.prepareData();

        // Extra changes come only from plain descriptors ({name, type, changes}). A sheet drop passes the Item document
        // itself, and `entity` is a clone of it, so adding its changes again would double every bonus it grants.
        if (!(item instanceof SWSEItem)) entity.addItemAttributes(item.changes);
        const providedItems = item.providedItems || [];
        const automaticItems = game.generated.autoItemMapping.has(getEntityKey(entity)) ? game.generated.autoItemMapping.get(getEntityKey(entity)) : [];

        automaticItems.forEach(i => i.provided = true)

        providedItems.push(...automaticItems)
        entity.addProvidedItems(providedItems);

        if (item.parent) await entity.setParent(item.parent, item.unlocked);
        else if (item.granted) entity.setGranted(item.granted);
        entity.setPrerequisite(item.prerequisite); //TODO this only sets if it's defined... idk if i like how this works

        //TODO payload should be deprecated in favor of payloads
        if (!!payload) {
            entity.setChoice(payload)
            await entity.setPayload(payload);
        }
        for (let payload of Object.entries(item.payloads || {})) {
            entity.setChoice(payload[1]);
            await entity.setPayload(payload[1], payload[0]);
        }

        entity.system.equipped = item.equip || undefined

        delete options.actor;
        let childOptions = JSON.parse(JSON.stringify(options))
        childOptions.itemAnswers = item.answers;
        childOptions.modifications = item.modifications;
        childOptions.actor = this;
        let {addedItem, toBeAdded} = await this.checkPrerequisitesAndResolveOptions(entity, item, childOptions);

        let notificationMessage = addedItem ? `<li>${addedItem.finalName}</li>` : "";

        return {notificationMessage, addedItem, toBeAdded};
    }

    get warnings() {
        return warningsFromActor(this);
    }

    get errors() {
        return errorsFromActor(this);
    }

    async equipItem(item, equipType, options) {
        if (typeof item !== "object") {
            item = this.items.get(item);
        }

        let {slot, position, newEquipType} = this.parseSlotAndPosition(equipType);

        if (newEquipType === "gunnerInstalled") {
            equipType = newEquipType;
        }
        if (!!options.offerOverride) {
            let meetsPrereqs = meetsPrerequisites(this, item.system.prerequisite, {isAdd: true});
            if (meetsPrereqs.doesFail) {
                await foundry.applications.api.DialogV2.wait({
                    window: {title: "You Don't Meet the Prerequisites!"},
                    content: `You do not meet the prerequisites for equipping ${item.finalName}:<br/> ${formatPrerequisites(meetsPrereqs.failureList)}`,
                    buttons: [
                        {action: "ok", label: "Ok", icon: "fas fa-check", default: true},
                        {action: "override", label: "Override", icon: "fas fa-check",
                         callback: () => this.resolveUpdate(item, equipType, slot, position)}
                    ]
                });
                return;
            }
        } else if (!options.skipPrerequisite) {
            let meetsPrereqs = meetsPrerequisites(this, item.system.prerequisite, {isAdd: true});
            if (meetsPrereqs.doesFail) {
                foundry.applications.api.DialogV2.prompt({
                    window: {title: "You Don't Meet the Prerequisites!"},
                    content: `You do not meet the prerequisites for equipping ${item.finalName}:<br/> ${formatPrerequisites(meetsPrereqs.failureList)}`,
                    ok: {label: "Ok"}
                });
                return;
            }
        }
        await this.resolveUpdate(item, equipType, slot, position);

    }


    async resolveUpdate(item, equipType, slot, position) {
        if (typeof item !== "object") {
            item = this.items.get(item);
        }
        item.equip(equipType);
    }

    async unequipItem(itemId) {
        let item = this.items.get(itemId);
        item.unequip();
    }

    getEquipTypes() {
        return this.items.map(item => item.system.equipped).filter(unique)
    }

    parseSlotAndPosition(type) {
        let slot = 0;
        let toks = type.split('Installed');
        let position = toks[0];
        if (toks.length > 1) {
            slot = toks[1];
        }
        return {slot, position, equipType: position + "Installed"};
    }






    updateLegacyActor() {
        let update = {};

        // what class items do we have

        let classes = this.itemTypes.class
        // do any of these class items not have a list of levels taken at?
        if (classes.find(c => !c.system.levelsTaken || (c.system.levelsTaken.length === 1 && c.system.levelsTaken[0] === 0) || c.system.levelsTaken.length === 0)) {
            // if so lets figure out what levels each class was taken
            let orderedClasses = [];
            let unsortedClasses = [];
            for (let c of classes) {
                let levels = c.system.levelsTaken;
                if (!levels) {
                    unsortedClasses.push(c.name);
                    continue;
                }
                for (let level of levels) {
                    orderedClasses[level] = c.name;
                }
            }

            for (let uc of unsortedClasses) {
                let found = false;
                let i = 0;
                for (let orderedClass of orderedClasses) {
                    if (!orderedClass) {
                        orderedClasses[i] = uc;
                        found = true;
                        break;
                    }
                    i++;
                }
                if (!found) {
                    orderedClasses.push(uc);
                }
            }

            this.skipPrepare = true;
            let preppedForRemoval = [];
            for (let distinct of unsortedClasses.distinct()) {
                let classesOfType = classes.filter(c => c.name === distinct)
                let indicies = [];
                let index = 0;
                while (true) {
                    index = orderedClasses.indexOf(distinct, index);
                    if (index === -1) {
                        break;
                    }
                    indicies.push(++index)
                }
                preppedForRemoval.push(...classesOfType.slice(1).map(c => c.id))
                classesOfType[0].safeUpdate({"system.levelsTaken": indicies});
            }
            //preppedForRemoval.push(...classes.filter(c => (!c.system.levelsTaken || c.system.levelsTaken.length === 1 && c.system.levelsTaken[0] === 0) || c.system.levelsTaken.length === 0).map(c => c.id))

            console.log("PREPPED FOR REMOVAL", preppedForRemoval)
            this.skipPrepare = false;
            this.removeItems(preppedForRemoval)
            return true;
        }


        if (!Array.isArray(this.system.changes)) {
            let changes = !this.system?.changes ? undefined : Object.values(this.system.changes);
            convertOverrideToMode(changes);
            if (changes) {
                update['system.changes'] = changes;
            }
        }
        let response = false;
        if (Object.keys(update).length > 0) {
            this.safeUpdate(update)
            response = true
        }
        return response;
    }

    getCachedLinkData(type, position, actor, existingLink = {}) {
        if (["character", "npc"].includes(type)) {
            let skills = {};
            for (let [key, value] of Object.entries(actor.system.skills)) {
                skills[key] = {value: value.value}
            }
            existingLink.name = actor.name;
            existingLink.system = existingLink.system || {}
            existingLink.system.skills = skills;
        }
        return existingLink;
    }

    async scrapeExternal(externalLink) {
        // const browser = await puppeteer.launch({
        //     headless: false,
        //     defaultViewport: null,
        // });
        //
        //
        // const page = await browser.newPage();
        // await page.goto(externalLink, {
        //     waitUntil: "domcontentloaded",
        // });
        //
        // await page.evaluate(() =>{
        //     console.log(document)
        // })
    }

    applyConversions(speed, conversions) {
        for (const conversion of conversions) {
            const toks = conversion.split("->");
            for (const splitElement of toks[0].split("/")) {
                speed.type = speed.type.replace(splitElement.trim(), toks[1].trim());
            }
        }
        return speed;
    }

    async applyVehicleAttributes(item) {
        SWSEActor.removeChange(this, undefined, false, "vehicleBaseType")

        const data = {};
        const changes = item.system.changes || Object.values(item.system.attributes || {});
        // What templates change is worked out from these, as the vehicle doesn't own its base type.
        for (const key of ["baseStrength", "baseDexterity", "baseIntelligence", "hitPointEq"]) {
            data[`flags.sagaedition.baseType.${key}`] = changes.find(change => change.key === key)?.value ?? null;
        }
        for (const change of changes) {
                change.source = "vehicleBaseType"
                switch (change.key) {
                    case "vehicleSubType":
                        data['system.subType'] = change.value;
                        break;
                    case "baseStrength":
                        data['system.abilities.str.manual'] = change.value;
                        break;
                    case "baseDexterity":
                        data['system.abilities.dex.manual'] = change.value;
                        break;
                    case "baseIntelligence":
                        data['system.abilities.int.manual'] = change.value;
                        break;
                    case "speedCharacterScale":
                        data['system.vehicle.speed.characterScale'] = change.value;
                        break;
                    case "speedStarshipScale":
                        data['system.vehicle.speed.starshipScale'] = change.value;
                        break;
                    case "hitPointEq":
                        data['system.health.override'] = change.value;
                        data['system.health.max'] = change.value;
                        data['system.health.value'] = change.value;
                        break;
                    case "damageThresholdBonus":
                        await this.addChange(change)
                        //data['system.vehicle.damageThresholdBonus'] = change.value;
                        break;
                    case "armorReflexDefenseBonus":
                        await this.addChange(change)
                        //data['system.vehicle.armorReflexDefenseBonus'] = change.value;
                        break;
                    case "cost":
                        data['system.vehicle.cost'] = change.value;
                        break;
                    case "crew":
                        data['system.vehicle.crew'] = change.value;
                        break;
                    case "passengers":
                        data['system.vehicle.passengers'] = change.value;
                        break;
                    case "cargoCapacity":
                        data['system.vehicle.cargoCapacity.capacity'] = change.value;
                        break;
                    case "consumables":
                        data['system.vehicle.consumables'] = change.value;
                        break;
                    case "emplacementPoints":
                        data['system.vehicle.emplacementPoints'] = change.value;
                        break;
                    default:
                        console.log(change.key);
                }
        }
        await this.safeUpdate(data);
    }

    handleAbilityScore() {
        if (!this.system?.settings) return; // computers have no ability scores

        const attributeGeneration = this.system.settings.attributeGeneration;
        this.system.finalAttributeGenerationType = attributeGeneration;

        this.system.sheetType = "Auto"
        if (this.flags.core?.sheetClass === "sagaedition.SWSEManualActorSheet" || this.type === "vehicle") {
            this.system.finalAttributeGenerationType = "Manual";
            this.system.sheetType = "Manual"
        } else if (!attributeGeneration || attributeGeneration.toLowerCase() === "default") {
            this.system.finalAttributeGenerationType = game.settings.get("sagaedition", "defaultAttributeGenerationType") || "Manual";

        }
    }
}

export default SWSEActor

