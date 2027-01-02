import {replaceOldPackImages, replaceOldPackImagesIn} from "./item/old-icon-pack.mjs";
import {registerEffectsPanel} from "./ui/effects-panel.mjs";
import {registerAbilityUse, restoreUses, useAbility} from "./ability-use/ability-use.mjs";
import {initializeStatusEffects, SWSE} from "./common/config.mjs";
import SWSEActor, {getEntityKey} from "./actor/actor.mjs";
import {SWSEActorSheet} from "./actor/actor-sheet.mjs";
import {SWSENpcSheet} from "./actor/npc-sheet.mjs";
import {SWSEItem} from "./item/item.mjs";
import {SWSEItemSheet} from "./item/item-sheet.mjs";
import {registerSystemSettings} from "./settings/core.mjs";
import {replaceOldSkillSettings} from "./settings/homebrew.mjs";
import {registerHandlebarsHelpers} from "./common/helpers.mjs";
import {clearEmptyCompendiums, deleteEmptyCompendiums, generateCompendiums} from "./compendium/generation.mjs";
import {SWSECompendiumBrowser} from "./compendium/compendium-browser.mjs";
import {getActorFromId, toNumber} from "./common/util.mjs";
import {SWSEActiveEffect} from "./active-effect/active-effect.mjs";
import {SWSEActiveEffectConfig} from "./active-effect/active-effect-config.mjs";
import {registerTestSuites} from "../module_test/quench/test-suites.test.mjs";
import {makeAttack} from "./actor/attack/attackDelegate.mjs";
import {getInheritableAttribute} from "./attribute-helper.mjs";
import {SWSETokenHud} from "./token/token-hud.mjs";
import {SWSETokenRuler} from "./token/token-ruler.mjs";
import {registerEffectEnding} from "./active-effect/effect-ending.mjs";
import {registerAttackOptions} from "./actor/attack/attack-options.mjs";
import {initializePolyglot} from "./module-support/polyglot.mjs";

import {initializeCompendiumButtons} from "./compendium/compendium-web.mjs";
import {registerChatMessages} from "./chat/chat-messages.mjs";
import {registerAreas} from "./area/areas.mjs";
import {registerAnimations} from "./animation/animations.mjs";
import {isInCombat, rollCheck, rollForcePower} from "./roll/check.mjs";
import {SWSETokenDocument} from "./token/token-document.mjs";
import {CharacterDataModel} from "./actor/data/characterdata.mjs";
import {VehicleDataModel} from "./actor/data/vehicledata.mjs";
import {createPartyClass} from "./party/party-actor.mjs";
import {PartyDataModel} from "./party/party-data.mjs";
import {registerPartySheet, SWSEPartySheet} from "./party/party-sheet.mjs";
import {painted} from "./common/painted-icons.mjs";



Hooks.once('quenchReady',  (quench) => {
    //console.warn("It's Quenching time!")
    registerTestSuites(quench);
})


Hooks.once('init', async function () {


    game.swse = {
        SWSEActor,
        SWSEItem,
        rollVariable,
        rollItem,
        rollForcePower: useForcePower,
        makeAttack,
        generateCompendiums, deleteEmptyCompendiums, clearEmptyCompendiums, deleteActorsByName,
        toggleActiveEffect,
        useAbility, restoreUses,
        applications: {
            SWSECompendiumBrowser
        }
    };


    /**
     * Set an initiative formula for the system
     * @type {String}
     */
    CONFIG.Combat.initiative = CONFIG.Combat.initiative ?? {};
    CONFIG.Combat.initiative.formula = "1d20 + @initiative";
    CONFIG.Combat.initiative.decimals = 2;


    registerSystemSettings();
    registerChatMessages();
    registerAnimations();
    registerAreas();
    registerEffectsPanel();
    registerAbilityUse();
    registerPartySheet();
    registerHandlebarsHelpers();
    initializeStatusEffects(CONFIG)
    registerEffectEnding();
    registerAttackOptions();
    initializePolyglot();
    initializeCompendiumButtons();

    Hooks.on("updateCombat", (combat, updateData, updateOptions)=>{
        //console.log(combat.combatant.actor.name)
        if(updateOptions.direction > 0){
            //combat.nextCombatant.actor.startOfTurn(updateData);
        }

    })

    // Define custom Entity classes
    CONFIG.SWSE = SWSE;
    CONFIG.Actor.documentClass = SWSEActor;
    SWSEActor.partyClass = createPartyClass(SWSEActor);
    CONFIG.Actor.dataModels.character = CharacterDataModel;
    CONFIG.Actor.dataModels.npc = CharacterDataModel;
    CONFIG.Actor.dataModels.vehicle = VehicleDataModel;
    CONFIG.Actor.dataModels["npc-vehicle"] = VehicleDataModel;
    CONFIG.Actor.dataModels.party = PartyDataModel;
    CONFIG.Actor.typeIcons = {...CONFIG.Actor.typeIcons, party: "fa-solid fa-users"};
    CONFIG.Item.documentClass = SWSEItem;
    CONFIG.Token.hudClass = SWSETokenHud;
    CONFIG.Token.documentClass = SWSETokenDocument;
    CONFIG.Token.rulerClass = SWSETokenRuler;
    // Climbing has its own, lower speed here and a jump is ordinary movement, so neither costs double as well.
    for (const action of ["climb", "jump"]) CONFIG.Token.movement.actions[action].costMultiplier = 1;
    CONFIG.ActiveEffect.documentClass = SWSEActiveEffect;

    //CONFIG.debug.hooks = true

    foundry.applications.apps.DocumentSheetConfig.registerSheet(ActiveEffect, "sagaedition", SWSEActiveEffectConfig, { makeDefault: true })
    foundry.applications.apps.DocumentSheetConfig.registerSheet(Actor, "sagaedition", SWSEActorSheet, {
        label: "SWSE Actor Sheet",
        types: ["character", "npc", "vehicle", "npc-vehicle", "computer"],
        makeDefault: true
    });
    foundry.applications.apps.DocumentSheetConfig.registerSheet(Actor, "sagaedition", SWSENpcSheet, {
        label: "SWSE NPC Sheet",
        types: ["character", "npc"],
        canBeDefault: false
    });
    SWSEActor.npcSheets = {full: SWSEActorSheet, npc: SWSENpcSheet};
    foundry.applications.apps.DocumentSheetConfig.registerSheet(Actor, "sagaedition", SWSEPartySheet, {
        label: "SWSE Party Sheet",
        types: ["party"],
        makeDefault: true
    });
    foundry.applications.apps.DocumentSheetConfig.registerSheet(Item, "sagaedition", SWSEItemSheet, {
        label: "SWSE Item Sheet",
        makeDefault: true
    });



    await foundry.applications.handlebars.loadTemplates([
        'systems/sagaedition/templates/actor/manual/parts/actor-summary.hbs',
        'systems/sagaedition/templates/actor/manual/parts/actor-ability-scores.hbs',
        'systems/sagaedition/templates/actor/manual/parts/actor-health.hbs',
        'systems/sagaedition/templates/actor/manual/parts/actor-shields.hbs',
        'systems/sagaedition/templates/actor/parts/actor-affiliations.hbs',
        'systems/sagaedition/templates/actor/parts/actor-summary.hbs',
        'systems/sagaedition/templates/actor/parts/actor-weapon-armor-summary.hbs',
        'systems/sagaedition/templates/actor/parts/skills/actor-skills.hbs',
        'systems/sagaedition/templates/actor/parts/skills/skill-row.hbs',
        'systems/sagaedition/templates/actor/parts/actor-classes.hbs',
        'systems/sagaedition/templates/actor/manual/parts/skills/actor-skills.hbs',
        'systems/sagaedition/templates/actor/parts/actor-ability-scores.hbs',
        'systems/sagaedition/templates/actor/parts/actor-health.hbs',
        'systems/sagaedition/templates/actor/parts/actor-condition.hbs',
        'systems/sagaedition/templates/actor/parts/actor-gravity.hbs',
        'systems/sagaedition/templates/actor/sheet/sidebar.hbs',
        'systems/sagaedition/templates/actor/sheet/actions.hbs',
        'systems/sagaedition/templates/actor/sheet/combat-actions.hbs',
        'systems/sagaedition/templates/actor/sheet/inventory.hbs',
        'systems/sagaedition/templates/actor/sheet/force.hbs',
        'systems/sagaedition/templates/actor/sheet/effects.hbs',
        'systems/sagaedition/templates/actor/sheet/notes.hbs',
        'systems/sagaedition/templates/actor/sheet/npc-ability.hbs',
        'systems/sagaedition/templates/actor/sheet/strike-row.hbs',
        'systems/sagaedition/templates/actor/parts/actor-portrait.hbs',
        'systems/sagaedition/templates/actor/parts/actor-darkside.hbs',
        'systems/sagaedition/templates/actor/parts/actor-defenses.hbs',
        'systems/sagaedition/templates/actor/parts/actor-defense-block.hbs',
        'systems/sagaedition/templates/actor/manual/parts/actor-defenses.hbs',
        'systems/sagaedition/templates/actor/manual/parts/actor-defense-block.hbs',
        'systems/sagaedition/templates/actor/parts/item-entry.hbs',
        'systems/sagaedition/templates/actor/parts/item-list.hbs',
        'systems/sagaedition/templates/actor/vehicle/vehicle-summary.hbs',
        'systems/sagaedition/templates/actor/vehicle/vehicle-stations.hbs',
        'systems/sagaedition/templates/actor/vehicle/vehicle-station.hbs',
        'systems/sagaedition/templates/actor/parts/attack/attack-dialogue.hbs',
        'systems/sagaedition/templates/actor/parts/attack/single-attack.hbs',
        'systems/sagaedition/templates/actor/parts/attack/weapon-block.hbs',
        'systems/sagaedition/templates/item/parts/levels.hbs',
        'systems/sagaedition/templates/item/parts/providedItem.hbs',
        'systems/sagaedition/templates/item/parts/providedItems.hbs',
        'systems/sagaedition/templates/item/parts/summary.hbs',
        'systems/sagaedition/templates/item/parts/prerequisites.hbs',
        'systems/sagaedition/templates/item/parts/prerequisite.hbs',
        'systems/sagaedition/templates/item/parts/ammunition.hbs',
        'systems/sagaedition/templates/change/change-list.hbs',
        'systems/sagaedition/templates/change/change.hbs',
        'systems/sagaedition/templates/actor/vehicle/vehicle-template.hbs',
        'systems/sagaedition/templates/actor/vehicle/vehicle-crew.hbs',
        'systems/sagaedition/templates/credits/credit-chip.hbs',
        'systems/sagaedition/templates/settings/setting.hbs',
        'systems/sagaedition/templates/actor/party/item-row.hbs',
        'systems/sagaedition/templates/actor/party/entry-controls.hbs',
        'systems/sagaedition/templates/chat/card-header.hbs',
        'systems/sagaedition/templates/chat/roll-line.hbs',
        'systems/sagaedition/templates/chat/attack-card.hbs',
        'systems/sagaedition/templates/chat/damage-card.hbs',
        'systems/sagaedition/templates/chat/damage-taken-card.hbs',
        'systems/sagaedition/templates/chat/check-card.hbs',
        'systems/sagaedition/templates/chat/roll-dialog.hbs',
        'systems/sagaedition/templates/actor/parts/attack/attack-dialogue.hbs',
        'systems/sagaedition/templates/active-effect/active-effect-list.hbs',
        'systems/sagaedition/templates/common/select.hbs',
        'systems/sagaedition/templates/common/rollable.hbs',
        'systems/sagaedition/templates/actor/parts/armor-block.hbs']);

        //
        // if (!game.server) return;
        //
        // const app = game.server.app;
        //
        // app.get("/my-module/hello", (req, res) => {
        //     res.json({
        //         ok: true,
        //         message: "hello from foundry"
        //     });
        // });
        //
        // app.post("/my-module/data", express.json(), (req, res) => {
        //     console.log(req.body);
        //
        //     res.json({
        //         received: req.body
        //     });
        // });
});

// A premade that somebody plays is no NPC any more: it gets the character sheet, and its tokens share its hit points.
Hooks.on("updateUser", (user, changes) => {
    if (!changes.character || !game.users.activeGM?.isSelf) return;
    const actor = game.actors.get(changes.character);
    if (actor?.type === "character" && actor.system.settings.isNPC) return actor.update({"system.settings.isNPC": false, "prototypeToken.actorLink": true});
});

Hooks.once("ready", () => {
    game.socket.on("module.my-module", async (payload) => {
        console.log("Received:", payload);

        if (payload.action === "createActor") {
            await Actor.create({
                name: payload.name,
                type: "character"
            });
        }
    });
});


function deleteActorsByName(name){
    game.actors.filter(actor => actor.name === name).forEach(actor => actor.delete())
}

Hooks.on("ready", async function () {
    // Vehicles may have been prepared before their crew; recalculate them now that every actor is loaded.
    game.actors.forEach(actor => actor.refreshCrewedVehicles());
    replaceOldPackImages();
    replaceOldSkillSettings();


    let startTime = new Date();
    game.generated = {};
    game.generated.species = {}
    game.generated.species.replicaDroidChoices = []
    game.generated.weapon = {}
    game.generated.weapon.exoticWeapons = [];
    game.generated.weapon.exoticMeleeWeapons = [];
    game.generated.weapon.exoticRangedWeapons = [];

    game.generated.species.replicaDroidChoices = new Promise(async resolve => {
        const replicaDroidChoices = [];
        for (const pack of game.packs.filter(p => p.metadata.name.toLowerCase().includes("species"))) {
            let indices = await pack.getIndex()
            for (const index of indices.filter(i => i.type === "species")) {
                const entity = await pack.getDocument(index._id)
                if (entity.changes?.filter(c => c.key === "isDroid" && (c.value === "true" || c.value === true)).length > 0) continue;

                let attributes = [];
                for (const change of entity.changes || []) {
                    attributes.push({key: change.key, value: change.value});
                }
                replicaDroidChoices.push({name: entity.name, attributes: attributes});
            }
        }
        resolve(replicaDroidChoices)
    }).then(result => game.generated.species.replicaDroidChoices = result);

    new Promise(async resolve => {
        game.packs.forEach(pack => {
            pack.getIndex().then(index => {
                index.filter(i => i.type === "weapon" || i.type === "template")
                    .forEach(i => pack.getDocument(i._id)
                    .then(entity => {
                        ///list all exotic weapons
                        if (entity.type === 'weapon') {
                            let subTypeKey = entity._source.system.subtype.toLowerCase();
                            if (subTypeKey.includes('exotic')) {
                                game.generated.weapon.exoticWeapons.push(entity.name);
                                if(subTypeKey.includes('melee')){
                                    game.generated.weapon.exoticMeleeWeapons.push(entity.name);
                                } else {
                                    game.generated.weapon.exoticRangedWeapons.push(entity.name);
                                }
                            } else {
                                let exoticWeaponTypes = getInheritableAttribute({
                                    entity,
                                    attributeKey: "exoticWeapon",
                                    reduce: "VALUES"
                                })
                                game.generated.weapon.exoticWeapons.push(...exoticWeaponTypes);
                            }
                        } else if (entity.type === 'template') {
                            let exoticWeaponTypes = getInheritableAttribute({
                                entity,
                                attributeKey: "exoticWeapon",
                                reduce: "VALUES"
                            })
                            game.generated.weapon.exoticWeapons.push(...exoticWeaponTypes);
                        }
                    }))
            });
        });
    })

    game.generated.autoItemMapping = new Map();
    const automaticItemsWhenItemIsAdded = game.settings.get("sagaedition", "automaticItemsWhenItemIsAdded");
    if (automaticItemsWhenItemIsAdded) {
        automaticItemsWhenItemIsAdded.split(",").forEach(entry => {
            const toks = entry.split(">").map(e => e.trim())

            let triggerItemSplit = toks[0].split(":")
            const triggerItem = {name: triggerItemSplit[1], type: triggerItemSplit[0].toLowerCase()};
            let bonusItemSplit = toks[1].split(":")
            const bonusItem = {name: bonusItemSplit[1], type: bonusItemSplit[0].toLowerCase()};
            game.generated.autoItemMapping.computeIfAbsent(getEntityKey(triggerItem), () => [bonusItem])
        })
    }


    console.log("TOTAL TIME FOR GENERATED FIELDS " + (new Date().getMilliseconds() - startTime.getMilliseconds()) + "ms");
});




if (!Map.prototype.computeIfAbsent) {
    Map.prototype.computeIfAbsent = function (key, mappingFunction) {
        if (!this.has(key)) {
            this.set(key, mappingFunction.call(key))
        }
        return this.get(key);
    };
}

Array.prototype.distinct = function () {
    return this.filter((value, index, self) => {
        if ("object" === typeof value) {
            let keys = Object.keys(value);
            let foundIndex = self.findIndex((val, i, s) => {
                if (Object.keys(val).length !== keys.length) {
                    return false
                }

                for (let key of keys) {
                    if (value[key] !== val[key]) {
                        return false;
                    }
                }
                return true;
            });
            return foundIndex === index
        } else {
            return self.indexOf(value) === index
        }
    })
}

function getHumanReadable(prerequisite) {
    if (prerequisite.type.toLowerCase() === "range") {
        return "Requires " + prerequisite.requirement + " range.";
    }

    return prerequisite.type + " " + prerequisite.requirement;
}

function getTitle(term) {
    if(!term.options.prerequisites || term.options.prerequisites.length === 0){
        return "";
    }

    let titles = []
    for (const prerequisite of term.options.prerequisites) {
        titles.push(getHumanReadable(prerequisite));
    }

    return ` title="${titles.join(", ")}" `;
}

if(Roll.prototype.formattedFormula === undefined){
    Object.defineProperty(Roll.prototype, 'formattedFormula', {
        get: function () {
            const renderedExpressions = [];
            for (const term of this.terms) {
                const classes = [];
                const title = getTitle(term);
                const flavor = term.options.flavor ? ` [${term.options.flavor}]` : "";
                if(term.options.prerequisites && term.options.prerequisites.length > 0){
                    classes.push("conditional-term");
                }

                const asterix = term.options.prerequisites && term.options.prerequisites.length > 0 ? "*" : "";
                renderedExpressions.push(`<span class="${classes.join(" ")}"${title}>${term.expression}${flavor}${asterix}</span>`);
            }

            return renderedExpressions.join("");
        }
    })
}

//TODO reference for formatting of formulas, delete when done
//    get renderFormulaHTML(){
//         let response = "";
//         for(let term of this.roll.terms){
//             let expression1 = term.expression;
//             let expression = `<span>${expression1}</span>`;
//             if(term.options.flavor){
//                 expression = `<span title="${term.options.flavor}">${expression1}</span>`
//             }
//             response += expression;
//         }
//         return response
//     }
//     get renderWeaponBlockFormulaHTML(){
//         let response = "";
//         for(let term of this.roll.terms){
//             let expression1 = term.expression;
//             let expression = `<span>${expression1}</span>`;
//             if(term.options.flavor){
//                 expression = `<span title="${term.options.flavor}">${expression1}</span>`
//             }
//             if(term instanceof foundry.dice.terms.Die){
//                 for(const additionalTerm of this.additionalTerms){
//                     expression += `<span>/</span><span>${additionalTerm.expression}</span>`
//                 }
//             }
//             response += expression;
//         }
//         return response
//     }

/**
 * Convert a string to Title Case where the first letter of each word is capitalized
 * @memberof String.prototype
 * @returns {string}
 */
// String.prototype.titleCase = function () {
//     if (!this.length) return this;
//     return this.toLowerCase().split(' ').reduce((parts, word) => {
//         if (!word) return parts;
//         const title = word.replace(word[0], word[0].toUpperCase());
//         parts.push(title);
//         return parts;
//     }, []).join(' ').split('(').reduce((parts, word) => {
//         if (!word) return parts;
//         const title = word.replace(word[0], word[0].toUpperCase());
//         parts.push(title);
//         return parts;
//     }, []).join('(');
// };


// Hooks.call only honours a synchronous `false`; an async handler returns a Promise, so core went on to create its
// own macro as well. Decide synchronously and create the SWSE macro in the background.
Hooks.on("hotbarDrop", (bar, data, slot) => {
    // Item rows on the actor sheet carry an itemId but no type.
    const type = `${data?.type ?? (data?.itemId ? "item" : "")}`.toLowerCase();
    const creators = {
        skill: createVariableMacro,
        ability: createVariableMacro,
        item: createItemMacro,
        attack: createAttackMacro,
        activeeffect: createEffectToggleMacro
    };
    const create = creators[type];
    if (!create) return true;
    Promise.resolve(create(data, slot)).catch(err => console.error("SWSE | could not create hotbar macro", err));
    return false;
});


async function createVariableMacro(data, slot) {
    let actorId = data.actorId;
    const actor = getActorFromId(actorId);
    if (!actor) return;

    const command = `game.swse.rollVariable("${actorId}", "${data.variable}");`;
    const name = `${actor.name}: ${data.label}`
    let macro = game.macros.find((m) => m.name === name && m.command === command);
    if (!macro) {
        macro = await Macro.create(
            {
                name: name,
                type: "script",
                img: painted("training"),
                command: command,
                flags: {"sagaedition.skillMacro": true},
            },
            {displaySheet: false}
        );
    }

    await game.user.assignHotbarMacro(macro, slot);
}

async function createItemMacro(data, slot) {
    let actorId = data.actorId;

    const actor = getActorFromId(actorId);
    if (!actor) return;

    let img = painted("training");

    if (data.img) {
        img = data.img;
    }
    let id = [];
    if (data.label === 'Unarmed Attack') {
        id.push({id: 'Unarmed Attack'});
    } else {
        id.push({id: data.itemId, provider: data.providerId});
    }

    const command = `game.swse.rollItem("${actorId}", ${JSON.stringify(id)});`;
    const name = `${actor.name}: ${data?.data?.name || data.label}`
    let macro = game.macros.find((m) => m.name === name && m.command === command);
    if (!macro) {
        macro = await Macro.create(
            {
                name: name,
                type: "script",
                img: img,
                command: command,
                flags: {"sagaedition.itemMacro": true},
            },
            {displaySheet: false}
        );
    }

    await game.user.assignHotbarMacro(macro, slot);
}

function getNumericArray(start, end) {
    let array = [];
    for (let i = start; i <= end; i++) {
        array.push(i);
    }
    return array;
}

function getAvailableMacroSlot() {
    const user = game.users.get(game.userId)
    const hotbar = Object.entries(user.hotbar).filter(i => !!game.macros.get(i[1])).map(i => toNumber(i[0]))
    return getNumericArray(1, 50).find(i => !hotbar.includes(i))
}

/**
 * Creates an attack macro for the given data and assigns it to a specified hotbar slot.
 *
 * @param {Object} data - The data required to create the attack macro.
 * @param {string} data.actorId - The ID of the actor associated with the macro. deprecated -> use actorUUID
 * @param {string} data.actorUUID - The UUID of the actor associated with the macro.
 * @param {Array} data.attackKeys - A list of keys representing the available attacks.
 * @param {Array} data.attacks - A list of attacks associated with the actor.
 * @param {Object} data.changes - Any changes or modifications relevant to the macro creation.
 * @param {string} [data.macroName] - Optional custom name for the macro. Defaults to a combination of the actor's name and the label.
 * @param {string} data.actorName - The name of the actor to be displayed in the macro name.
 * @param {string} data.label - A label or descriptor for the macro name.
 * @param {string} [data.img] - Optional image to use for the macro. Defaults to the system's default image.
 * @param {number} [slot=getAvailableMacroSlot()] - The hotbar slot where the macro will be assigned. Defaults to the first available slot.
 * @return {Promise<void>} Resolves when the macro is created and assigned successfully, or if the macro already exists.
 */
export async function createAttackMacro(data, slot = getAvailableMacroSlot()) {
    let context = {
        actorId: data.actorId,
        actorUUID: data.actorUUID,
        attackKeys: data.attackKeys,
        attacks: data.attacks,
        changes: data.changes,
    };
    const command = `game.swse.makeAttack(${JSON.stringify(context)});`;
    const name = data.macroName ? data.macroName : `${data.actorName}: ${(data.label)}`
    let macro = game.macros.find((m) => m.name === name && m.command === command);
    if (!macro) {
        macro = await Macro.create(
            {
                name: name,
                type: "script",
                img: data.img || painted("training"), //should refer constant
                command: command,
                flags: {"sagaedition.itemMacro": true},
            },
            {displaySheet: false}
        );
    }
    await game.user.assignHotbarMacro(macro, slot);
}

export async function createEffectToggleMacro(data, slot) {
    let actorId = data.actorId;

    const actor = getActorFromId(actorId);
    if (!actor) return;

    if (!slot) {
        slot = getAvailableMacroSlot();
    }

    let img = painted("training");

    const effect = actor.applicableEffects().find(e =>e.id === data.effectId)

    if (effect.img) {
        img = effect.img;
    }
    if (data.img) {
        img = data.img;
    }


    const command = `game.swse.toggleActiveEffect("${data.actorId}", "${data.effectId}");`;
    const name =  effect.parent instanceof SWSEItem ? `${actor.name}: ${effect.parent.name}: ${effect.name}` : `${actor.name}: ${effect.name}`
    let macro = game.macros.find((m) => m.name === name && m.command === command);
    if (!macro) {
        macro = await Macro.create(
            {
                name: name,
                type: "script",
                img: img,
                command: command,
                flags: {"sagaedition.effectToggle": true},
            },
            {displaySheet: false}
        );
    }

    await game.user.assignHotbarMacro(macro, slot);
}

function toggleActiveEffect(actorId, effectId){
    game.actors.get(actorId)?.toggleStatusEffect(effectId)
}


function rollItem(actorId, itemIds) {
    const actor = getActorFromId(actorId);
    if (!actor) {
        const msg = `${actorId} not found`;
        console.warn(msg);
        return ui.notifications.error(msg);
    }
    return actor.rollOwnedItem(itemIds);
}

function rollAttack(actorId, itemIds) {
    const actor = getActorFromId(actorId);
    if (!actor) {
        const msg = `${actorId} not found`;
        console.warn(msg);
        return ui.notifications.error(msg);
    }
    return actor.attack.makeAttack({type: (itemIds.length === 1 ? "singleAttack" : "fullAttack"), items: itemIds});
}

async function rollVariable(actorId, variable) {
    const actor = getActorFromId(actorId);
    if (!actor) {
        const msg = `${actorId} not found`;
        console.warn(msg);
        return ui.notifications.error(msg);
    }

    if (variable.toLowerCase().startsWith("@initiative") && isInCombat(actor)) {
        return actor.rollInitiative({createCombatants: false, rerollInitiative: true});
    }
    const formula = actor.resolvedVariables.get(variable);
    if (!formula) {
        return ui.notifications.warn(`${actor.name} has nothing to roll for ${variable}.`);
    }
    return rollCheck({
        actor,
        title: actor.resolvedLabels.get(variable) ?? variable.replace("@", ""),
        formula,
        modifiers: actor.resolvedModifiers.get(variable),
        notes: actor.resolvedNotes.get(variable) ?? []
    });
}

/** Use the Force for a power, from a macro or a HUD. */
async function useForcePower(actorUuid, itemId) {
    const actor = fromUuidSync(actorUuid);
    const item = actor?.items.get(itemId);
    if (!item) return ui.notifications.warn("That Force power no longer exists.");
    return rollForcePower(actor, item);
}

Hooks.on('renderChatMessageHTML', (chatItem, html) => {
    replaceOldPackImagesIn(html);
    html.querySelectorAll(".toggle-hide").forEach(el => el.addEventListener("click", (ev) => {
        const nodes = ev.currentTarget.parentElement.childNodes;
        for (let node of nodes) {
            if (node?.classList?.contains("hideable")) {
                console.log(node);
                if (node.classList.contains("hide")) {
                    node.classList.remove("hide");
                } else {
                    node.classList.add("hide");
                }
            }
        }
    }));
//add things you want to like to chat messages here
});