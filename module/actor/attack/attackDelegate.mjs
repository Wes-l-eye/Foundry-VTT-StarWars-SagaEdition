import {SimpleCache} from "../../common/simple-cache.mjs";
import {Attack, TemplatePlacementCancelled} from "./attack.mjs";
import {getInheritableAttribute} from "../../attribute-helper.mjs";
import {equippedItems, toNumber} from "../../common/util.mjs";
import {fullAttackModifiers, plainFormula, signed} from "../../roll/roll-parts.mjs";
import {rollAttack} from "./strike.mjs";
import {createAttackMacro} from "../../swse.mjs";
import {mountStation} from "../data/legacy.mjs";
import {multiattackRelief} from "../../ability-use/boosts.mjs";
import {getPossibleProficiencies} from "../attack-handler.mjs";
import {featNames} from "./attack-options.mjs";


export class AttackDelegate {

    /**
     * @Params
     */
    constructor(actor) {
        this.actor = actor;
        this.cache = new SimpleCache()
    }

    getCached(key, fn) {
        if (!this.cache) {
            return fn();
        }
        return this.cache.getCached(key, fn)
    }

    get attacks(){
        return this.getCached("attacks", () => {
            if (this.actor.type === "character" || this.actor.type === "npc") {
                return this.generateAttacks(this.actor);
            } else {
                return this.generateVehicleAttacks(this.actor);
            }
        })
    }

    get unarmed(){
        return this.attacks.find(a => a.weaponId === "Unarmed Attack")
    }

    /**
     *
     * @param {SWSEActor} actor
     * @returns {Promise<void>}
     */
    generateAttacks(actor) {
        let weaponUuids = actor.equippedWeapons
            .map(item => item.uuid)

        let beastAttackIds = actor.naturalWeapons
            .map(item => item.uuid);

        if (beastAttackIds.length > 0) {
            weaponUuids.push(...beastAttackIds)
        } else {
            weaponUuids.push("Unarmed Attack")
        }

        const actorUUID = actor.uuid;
        let attacks = weaponUuids.map(uuid => Attack.create({actorId: actorUUID, operatorId: actorUUID, weaponId: uuid}));

        let items = actor.getItemsFromRelationships()

        attacks.push(...items.map(item => Attack.create({actorId: actorUUID, weaponId: item.uuid, operatorId: actorUUID, parentId: item.parent?.uuid, options: {}})))
        return attacks;
    }

    getCrewPosition(equipmentSlot) {
        const station = mountStation(equipmentSlot);
        if (!station) return "";
        return station.position === "Gunner" ? `Gunner${station.slot}` : station.position;
    }

    /**
     *
     * @param {SWSEActor} vehicle
     * @returns {Attack[]}
     */
    generateVehicleAttacks(vehicle) {
        return vehicle.getItemsFromRelationships()
            .map(weapon => {
                return Attack.create({actorId: vehicle.uuid, weaponId: weapon.uuid, parentId:weapon.parent?.uuid, operatorId:vehicle.crew.crewman(this.getCrewPosition(weapon.system.equipped), undefined).uuid})
            });
    }

    getAttackDetails() {
        let doubleAttack = [];
        let tripleAttack = [];
        let hands = getHands(this.actor);
        let attacksFromDoubleAttack = 0;
        let attacksFromTripleAttack = 0;
        let attacksFromDualWielding = 1;
        let beastAttacks = 0;

            doubleAttack = getInheritableAttribute({
                entity: this.actor,
                attributeKey: "doubleAttack",
                reduce: "VALUES"
            });
            tripleAttack = getInheritableAttribute({
                entity: this.actor,
                attributeKey: "tripleAttack",
                reduce: "VALUES"
            });

            let equippedWeapons = equippedItems(this.actor, "weapon")

            if (this.shouldHaveSecondAttackFromWeaponChoice(equippedWeapons)) {
                attacksFromDualWielding = 2;
            }

            const subtypes = equippedWeapons.map(item => item.isExotic ? item.name : item.system.subtype).distinct()

            beastAttacks = this.actor.naturalWeapons.length

            attacksFromDoubleAttack = doubleAttack.filter(x => subtypes.includes(x)).length > 0 ? 1 : 0;
            attacksFromTripleAttack = tripleAttack.filter(x => subtypes.includes(x)).length > 0 ? 1 : 0;


        const attackCount = this.getAttackCount(attacksFromDualWielding, attacksFromDoubleAttack, attacksFromTripleAttack, beastAttacks);
        return {doubleAttack, tripleAttack, attackCount};
    }

    get dualWeaponModifier() {
        let dualWeaponModifiers = getInheritableAttribute({
            entity: this.actor,
            attributeKey: "dualWeaponModifier",
            reduce: "NUMERIC_VALUES"
        });
        return dualWeaponModifiers.reduce((a, b) => Math.max(a, b), -10)
    }

    get multipleAttackModifiers(){
        return getInheritableAttribute({
            entity: this.actor,
            attributeKey: "multipleAttackModifier"
        })
    }

    shouldHaveSecondAttackFromWeaponChoice(equippedWeapons) {
        return equippedWeapons.length > 1 || equippedWeapons.length === 1 && (equippedWeapons[0].system.quantity > 1 || equippedWeapons[0].isDoubleWeapon);
    }

    getAttackCount(availableWeapons, doubleAttackBonus, tripleAttackBonus, beastAttacks) {
        return Math.max(availableWeapons + doubleAttackBonus + tripleAttackBonus, beastAttacks, 1);
    }

    attackOptions(doubleAttack, tripleAttack) {
        let resolvedAttacks = [];
        let existingWeaponNames = [];
        for (let attack of this.attacks) {
            resolvedAttacks.push(...attack.getPossibleAttacksFromAttacks(existingWeaponNames, doubleAttack, tripleAttack));
        }
        return resolvedAttacks;
    }


    /**
     *
     * @param event
     * @param context
     * @returns {Promise<void>} TODO this should return an ACTIVEATTACK or create a macro for an ACTIVEATTACK
     */
    async createAttackDialog(event, context) {
        await makeAttack(context)
    }
    /**
     * The full attack window: choose the attacks, and see the penalties they give each other.
     * @return {Promise<Attack[]|null>} null when the window was closed
     */
    async getAttacksFromUserSelection() {
        const {doubleAttack, tripleAttack, attackCount} = this.getAttackDetails();
        const options = this.attackOptions(doubleAttack, tripleAttack);
        if (!options.length) return [];
        const dualWeaponModifier = this.dualWeaponModifier;
        const others = this.multipleAttackModifiers.map(m => toNumber(m.value ?? m));

        // Start with what the character can do: one attack per weapon, then the extra attacks from feats.
        const firstOf = test => options.findIndex((o, i) => !chosen.includes(i) && test(o.options));
        const chosen = [];
        for (let slot = 0; slot < attackCount; slot++) {
            let index = firstOf(o => o.standardAttack || o.beastAttack);
            if (index < 0) index = firstOf(o => o.doubleAttack);
            if (index < 0) index = firstOf(o => o.tripleAttack);
            chosen.push(index);
        }
        const content = await foundry.applications.handlebars.renderTemplate(
            "systems/sagaedition/templates/actor/parts/attack/attack-dialogue.hbs", {
                slots: chosen.map((selected, i) => ({
                    number: i + 1,
                    options: options.map((option, index) => ({index, name: option.name, selected: index === selected}))
                }))
            });

        const read = form => [...form.querySelectorAll("select.attack-id")]
            .map(select => options[Number(select.value)]).filter(o => !!o);
        const prepare = form => {
            const picked = read(form);
            const modifiers = fullAttackModifiers(picked.map(o => o.options), dualWeaponModifier, others);
            return picked.map(option => {
                const attack = option.clone();
                attack.withModifiers(foundry.utils.deepClone(modifiers));
                const penalty = modifiers.reduce((sum, m) => sum + Number(m.value), 0);
                const relief = multiattackRelief(featNames(this.actor), attack.item ? getPossibleProficiencies(this.actor, attack.item) : [], penalty);
                if (relief) attack.withModifiers([{value: relief, source: "Multiattack Proficiency", type: "attack"}]);
                return attack;
            });
        };

        return foundry.applications.api.DialogV2.wait({
            window: {title: `Full Attack: ${this.actor.name}`},
            classes: ["swse", "swse-roll-dialog"],
            position: {width: 440},
            content,
            rejectClose: false,
            buttons: [
                {
                    action: "attack",
                    label: "Attack",
                    icon: "fa-solid fa-dice-d20",
                    default: true,
                    callback: (event, button, dialog) => prepare(dialog.element)
                },
                {
                    action: "saveMacro",
                    label: "Save Macro",
                    icon: "fa-solid fa-floppy-disk",
                    callback: async (event, button, dialog) => {
                        const attacks = prepare(dialog.element);
                        if (!attacks.length) return null;
                        await createAttackMacro({
                            attacks: attacks.map(a => a.toJSON),
                            attackKeys: [],
                            actorId: this.actor.id,
                            actorUUID: this.actor.uuid,
                            actorName: this.actor.name,
                            label: `Full Attack: ${attacks.map(a => a.name).join(", ")}`
                        });
                        return null;
                    }
                }
            ],
            render: (event, dialog) => {
                const form = dialog.element;
                const selects = [...form.querySelectorAll("select.attack-id")];
                const refresh = () => {
                    const has = key => read(form).some(o => o.options[key]);
                    const taken = selects.map(select => select.value);
                    for (const select of selects) {
                        for (const option of select.options) {
                            const attack = options[Number(option.value)];
                            option.disabled = !!attack && !option.selected && (taken.includes(option.value)
                                || (attack.options.doubleAttack && (!has("standardAttack") || has("doubleAttack")))
                                || (attack.options.tripleAttack && (!has("doubleAttack") || has("tripleAttack"))));
                        }
                    }
                    const prepared = prepare(form);
                    let i = 0;
                    for (const select of selects) {
                        const attack = options[Number(select.value)] ? prepared[i++] : null;
                        select.closest(".attack-slot").querySelector(".attack-bonus").textContent =
                            attack ? (attack.attackRoll ? plainFormula(attack.attackRoll) : "").replace(/^1d20\s*/, "").replace(/\s/g, "") || "+0" : "";
                    }
                    const list = fullAttackModifiers(read(form).map(o => o.options), dualWeaponModifier, others);
                    form.querySelector(".attack-penalties").textContent =
                        list.length ? list.map(m => `${m.source} ${signed(m.value)}`).join(", ") : "No penalty";
                };
                selects.forEach(select => select.addEventListener("change", refresh));
                refresh();
            }
        });
    }

}

function getHands(actor) {
    return 2;
}

/**
 * Retrieves a list of attacks based on the provided attack object and data.
 *
 * @param {Object} attack - The attack object containing attack-related properties and methods.
 * @param {Object} data - The data object that may include an array of attacks or attack keys.
 * @return {Promise<Object[]>} A promise that resolves to an array of attack objects.
 */
async function getAttacks(attack, data) {
    if (data.attacks?.length) {
        return data.attacks.map(a => a instanceof Attack ? a : Attack.fromJSON(a));
    }
    const keys = (data.attackKeys ?? []).flat().filter(key => !!key);
    // One button that means "full attack" still leaves the choice of attacks to the player.
    if (!keys.length || (data.type === Attack.TYPES.FULL_ATTACK && keys.length < 2)) {
        return attack.getAttacksFromUserSelection();
    }
    return attack.attacks.filter(a => keys.includes(a.attackKey));
}

/**
 *
 * @param data
 * @param data.actorUUID the UUID of the actor that should make the attack
 * @param data.actorId fallback for macros that only stored the world actor's id
 * @param data.type "FULL_ATTACK" to let the player choose several attacks
 * @param data.skipDialog {boolean} roll without asking about modifiers
 * @param data.attackKeys {[string]}
 * @param data.changes {[(string, string)]}
 * @return {Promise<abstract.Document|abstract.Document[]|undefined>}
 */
export async function makeAttack(data) {
    const actor = data.actorUUID ? fromUuidSync(data.actorUUID) : game.actors.get(data.actorId);
    if (!actor) {
        ui.notifications.warn("The actor for this attack no longer exists.");
        return;
    }
    const attacks = await getAttacks(actor.attack, data);
    if (!attacks) return;
    if (!attacks.length) {
        ui.notifications.warn(`${actor.name} has no attacks available.`);
        return;
    }

    const messages = [];
    const carry = {fullAttack: attacks.length > 1};
    for (const [i, attack] of attacks.entries()) {
        try {
            const message = await rollAttack(attack, {
                changes: data.changes,
                label: attacks.length > 1 ? `Attack ${i + 1} of ${attacks.length}` : "",
                skipDialog: data.skipDialog,
                carry
            });
            if (!message) break;
            messages.push(message);
        } catch (e) {
            // The player backed out of placing the area: stop here without an error.
            if (e instanceof TemplatePlacementCancelled) break;
            throw e;
        }
    }
    return attacks.length > 1 ? messages : messages[0];
}
