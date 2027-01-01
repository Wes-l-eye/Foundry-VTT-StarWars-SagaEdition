import {getInheritableAttribute} from "../../attribute-helper.mjs";
import {SWSEItemSheet} from "../item-sheet.mjs";
import {selectItemFromArray} from "../../common/helpers.mjs";
import {ammoInUse, ejectedChanges, loadRounds, parseAmmo} from "./rounds.mjs";

export async function onAmmunition(event){
    event.preventDefault();
    const a = event.currentTarget;
    const ammoType = a.dataset.ammoType;
    const action = a.dataset.action;
    const itemId = a.dataset.itemId;
    const item = ammunitionItem.call(this, itemId);

    let adjustAmount = 1

    if(event.shiftKey){
        adjustAmount *= 5;
    }
    if(event.ctrlKey){
        adjustAmount *= 10;
    }

    switch (action) {
        case "ammunition-reload":
            await item.ammunition.reload(ammoType);
            break;
        case "ammunition-eject":
            await item.ammunition.eject(ammoType);
            break;
        case "ammunition-increase":
            await item.ammunition.increaseAmmunition(ammoType, adjustAmount);
            break;
        case "ammunition-decrease":
            await item.ammunition.decreaseAmmunition(ammoType, adjustAmount);
            break;
    }
}

function ammunitionItem(itemId) {
    if(this instanceof SWSEItemSheet){
        return this.document
    }
    let split = itemId.split(".");
    const items = this.document.items;
    return items.get(itemId) || items.get(split[split.length - 1]);
}

export class ItemAmmunitionDelegate {
    /**
     * Constructs an instance of the class with a specified item.
     *
     * @param {SWSEItem} item - The item to be initialized or assigned to this instance.
     * @return {Object} A new instance of the class containing the specified item.
     */
    constructor(item) {
        /**
         * Represents an item or a property within the current context.
         * It is used for accessing or manipulating values associated with this specific reference.
         */
        this.item = item;
    }

    isAppropriateAmmunition(type){
        if (!this.item) return false;

        if(this.item.system.hidden){
            return false;
        }

        if (getInheritableAttribute({entity: this.item, attributeKey: "spent", reduce: "OR"})) {
            return false;
        }
        const inheritableAttribute = getInheritableAttribute({
            entity: this.item,
            attributeKey: "actsAs",
            reduce: "VALUES"
        });
        return this.item.name === type || inheritableAttribute.includes(type);
    }
//as user i want to load ammo into a queueable weapon
    //as a user i want to be able to fire a queueable weapon and have it automatically reload
    //as a user i want to be able to unload ammunition from the queue and from the active spot
    get current() {
        const ammoOf = changes => (changes ?? []).filter(change => change?.key === "ammo").map(change => change.value);
        const modes = [...(this.item.effects ?? [])].filter(effect => !effect.disabled && !effect.flags?.sagaedition?.itemModifier);
        let ammoDeclarations = ammoInUse(getInheritableAttribute({entity: this.item, attributeKey: "ammo", reduce: "VALUES"}),
            ammoOf(this.item.changes), modes.flatMap(effect => ammoOf(effect.swseChanges)));
        let ammoResponse = [];

        for (const ammoDeclaration of ammoDeclarations) {
            let ammunition = ItemAmmunitionDelegate.parseAmmunitionString(ammoDeclaration);
            // A firing mode can repeat what the weapon itself says. That is the same ammunition, not more of it.
            if (ammoResponse.some(other => other.type?.toLowerCase() === ammunition.type?.toLowerCase())) continue;
            let current = this.getAmmunition(ammunition.type);
            ammunition.current = current.value || 0;
            ammunition.queueCapacity = this.getQueueCapacity(ammunition.type);
            ammunition.queue = this.#buildQueue(current.queue, ammunition.queueCapacity);
            ammunition.itemId = this.item.id;
            ammunition.next = this.#nextRound(ammunition.queue, ammunition.type)
            ammoResponse.push(ammunition);
        }

        return ammoResponse;
    }

    static parseAmmunitionString(ammoString) {
        const ammunition = parseAmmo(ammoString);
        if (ammunition) return ammunition;

        console.warn("UNKNOWN AMMO STRING", ammoString);
        return {error: "UNKNOWN AMMO STRING", ammoString}
    }


    async queueAmmunition(type, item) {
        if (!item || !item.ammunition.isAppropriateAmmunition(type)) return {fail: true}

        let queue = this.getAmmunition(type).queue || [];
        if (this.ammoCapacity(type) <= queue.length) {
            return {fail: true, message: "NO ROOM IN QUEUE"}
        }

        if (item.system.quantity === 1 || !item.system.quantity) {
            await this.#addToQueue(type, item);
            item.hide();
        } else {
            await item.decreaseQuantity()
            let copy = JSON.parse(JSON.stringify(item));
            let added = (await this.item.parent.createEmbeddedDocuments("Item", [copy]))[0];
            await added.decreaseQuantity(added.system.quantity - 1)
            await this.#addToQueue(type, added);
            added.hide()
        }
        return {fail: false}
    }

    async #addToQueue(type, item) {
        let queue = this.getAmmunition(type).queue || [];
        queue.push(item.id);
        await this.setAmmunition(type, {queue})
    }

    ammoCapacity(type) {
        let ammoCapacity = 0;
        for (const value of getInheritableAttribute({
            entity: this.item,
            attributeKey: "ammoCapacity",
            reduce: "VALUES"
        })) {
            if (value.split(":")[0] === type) {
                ammoCapacity += parseInt(value.split(":")[1]);
            }
        }
        return Math.max(1, ammoCapacity);
    }

    async ejectSpentAmmunition(type, force = true) {
        const ammunition = this.getAmmunition(type);

        let queue = ammunition.queue || []
        if (!((force || ammunition.value === 0) && queue.length > 0 && queue[0])) {
            return;
        }
        await this.#takeOut(queue[0], 0, type);
        const remaining = queue.filter(id => id !== queue[0]);
        await this.setAmmunition(type, {queue: remaining, value: await this.#startOn(remaining[0], type)});
    }

    async decreaseAmmunition(type, count = 1) {
        const remainingRounds = this.getAmmunition(type).value || 0;

        if (count > remainingRounds) {
            return {status: "NOT ENOUGH AMMO", remainingRounds};
        }
        let remaining = remainingRounds - count
        await this.setAmmunition(type, {value: remaining});

        return {status: "SUCCESS", remaining}
    }

    async setAmmunition(type, ammunition) {
        let data = {};
        data[`system.ammunition.${type}`] = ammunition
        await this.item.safeUpdate(data);
    }

    getAmmunition(type) {
        const ammunition = this.ammunition;
        return ammunition[type] || {};
    }

    get ammunition(){
        return this.item.system.ammunition || {};
    }

    async increaseAmmunition(type, count = 1) {
        let currentAmmo = this.getAmmunition(type).value || 0;

        const remaining = Math.min(Math.max(count + currentAmmo, 0), this.getCapacity(type));

        await this.setAmmunition(type, {value: remaining});

        return {status: "SUCCESS", remaining}
    }

    async eject(type){
        const {queue = [], value = 0} = this.getAmmunition(type);
        if (!queue.length) return;
        // Only the first one was being fired from.
        const [first, ...others] = queue;
        await this.#takeOut(first, value, type);
        for (const id of others) await this.item.parent.items.get(id)?.hide(false);
        await this.setAmmunition(type, {queue: [], value: 0});
    }

    /** Put ammunition back in the inventory, marked with the rounds it has left. */
    async #takeOut(id, left, type) {
        const ammoItem = this.item.parent.items.get(id);
        if (!ammoItem) return;
        await ammoItem.hide(false);
        const changes = ejectedChanges(left, this.getCapacity(type));
        if (changes.length) await ammoItem.addChanges(changes);
    }

    /** Start firing from loaded ammunition. Returns the rounds in it. */
    async #startOn(id, type) {
        const ammoItem = this.item.parent.items.get(id);
        if (!ammoItem) return 0;
        const current = Object.values(ammoItem.system.changes ?? {});
        const {rounds, changes} = loadRounds(current, this.getCapacity(type));
        if (changes.length !== current.length) await ammoItem.setAttributes(changes);
        return rounds;
    }

    async reload(type) {
        let queue = this.getAmmunition(type).queue || [];
        if (this.ammoCapacity(type) <= queue.length) {
            return;
        }

        const wasEmpty = !queue.length;

//THIS SHOULD LOAD FROM THE QUEUE FIRST
        if (!this.item.parent) {
            return;
        }

        const availableAmmunition = this.item.parent.ammunitionDelegate.getAvailableAmmunition(type);
        let ammoItem;
        if (availableAmmunition.length === 1) {
            ammoItem = availableAmmunition[0];
        } else if (availableAmmunition.length > 1) {
            ammoItem = await selectItemFromArray(availableAmmunition, {
                title: "Select Ammo to Load",
                content: "Select Ammo to Load"
            }, {fields: ["system.quantity"]});
        }
        let result = await this.queueAmmunition(type, ammoItem);
        if (result.fail) {
            if (result.message === "NO ROOM IN QUEUE") {
                foundry.applications.api.DialogV2.prompt({
                    window: {title: "Weapon is Full"},
                    content: `There is no additional space in the ${this.item.name} for ${ammoItem.name}.`,
                    ok: {label: "Ok"}
                });
            } else {
                //do something here with a popup
                console.error("INSUFFICIENT AMMO")

                foundry.applications.api.DialogV2.wait({
                    window: {title: "Insufficient Ammunition"},
                    content: `You do not have any ${type} ammunition.  Clicking "Ignore" will reload your weapon, but weapons with special ammunition might not work as expected.`,
                    buttons: [
                        {action: "ok", label: "Ok", default: true, callback: () => false},
                        {
                            action: "ignore", label: "Ignore", callback: async () => {
                                await this.setAmmunition(type, {value: this.getCapacity(type)});
                                return true;
                            }
                        }
                    ]
                });
            }
        } else if (wasEmpty) {
            const [first] = this.getAmmunition(type).queue;
            await this.setAmmunition(type, {value: await this.#startOn(first, type)});
        }
    }

    getCapacity(type) {
        let ammoItem = getInheritableAttribute({entity: this.item, attributeKey: "ammo", reduce:"VALUES"})
            .find(i => i.split(":")[0] === type)
        return ammoItem ? parseInt(ammoItem.split(":")[1]) : 0;
    }

    getQueueCapacity(type) {
        let ammoItem = getInheritableAttribute({entity: this.item, attributeKey: "ammoCapacity", reduce:"VALUES"})
            .find(i => i.split(":")[0] === type)
        return ammoItem ? parseInt(ammoItem.split(":")[1]) : 0;
    }

    #buildQueue(queue, queueCapacity) {
        if(!queue) return [];
        let generatedQueue = [];
        queueCapacity = Math.max(queueCapacity, 1)
        for (let i = 0; i < queueCapacity; i++) {
            generatedQueue.push(this.#buildQueueItem(queue[i]))
        }
        return generatedQueue;
    }

    #buildQueueItem(queueElement) {
        if(queueElement) {
            let item = this.item.parent.items.get(queueElement);
            if(item){
                return {empty: false, name: item.name, id: item.id};
            }
        }
        return {empty: true};
    }

    #nextRound(queue, type) {
        if(queue && queue.length > 0 && queue[0]){
            return queue[0].name
        }
        return type;
    }

    get hasAmmunition() {
        // Some weapons only say what they are loaded with in the firing mode that is on. Read directly:
        // getInheritableAttribute asks this very question.
        const isAmmo = change => change?.key === "ammo";
        return !!this.item && ((this.item.changes ?? []).some(isAmmo)
            || !!this.item.effects?.some(effect => !effect.disabled && effect.swseChanges?.some(isAmmo)));
    }

}


export class ActorAmmunitionDelegate {

    constructor(actor) {
        this.actor = actor;
    }

    get ammunition(){
        return this.actor.getCached("ammunition", () => {
            return this.actor.itemTypes['equipment'].filter(item => item.system.subtype === "Ammunition");
        })
    }

    getAvailableAmmunition(type) {
        return this.actor.items.filter(item => {
            return item.ammunition.isAppropriateAmmunition(type) && !item.system?.hide ;
        });
    }
}