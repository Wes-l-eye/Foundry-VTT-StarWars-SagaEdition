import {getInheritableAttribute} from "../attribute-helper.mjs";
import {generateAction} from "../action/generate-action.mjs";
import {fromOldPack} from "../item/item-image.mjs";
import {fightOf, restartsTime} from "./effect-ending.mjs";
import {effectChangesUpdate, getEffectChanges, prepareEffectCreateData} from "./effect-changes.mjs";

//import * as fields from "../data/fields.mjs";

/**
 * Extend the base ActiveEffect entity
 * @extends {ActiveEffect}
 */
export class SWSEActiveEffect extends ActiveEffect {

    /** @inheritdoc */
    static migrateData(source) {
        // v14 makes ActiveEffect.duration.value an integer NumberField (nullable, min 0).
        // Legacy SWSE level effects carry a non-integer value, which fails validation and
        // blocks item (e.g. class) creation. Coerce to a valid non-negative integer or null.
        const d = source?.duration;
        if (d && d.value != null && !(Number.isInteger(d.value) && d.value >= 0)) {
            const n = Math.trunc(Number(d.value));
            d.value = (Number.isFinite(n) && n >= 0) ? n : null;
        }
        if (source?.img) source.img = fromOldPack(source.img);
        return super.migrateData(source);
    }

    /**
     * v14: accept legacy create data that still carries a top-level `changes` array (numeric modes),
     * converting it to `system.changes` with string types before validation.
     * @inheritdoc
     */
    static async createDocuments(data = [], operation = {}) {
        return super.createDocuments(data.map(d => (d instanceof foundry.abstract.DataModel) ? d : prepareEffectCreateData(d)), operation);
    }

    /**
     * This effect's changes in the SWSE (v13) shape: numeric `mode` and string `value`.
     * Use this instead of the deprecated v14 `ActiveEffect#changes` getter.
     * @return {object[]}
     */
    get swseChanges() {
        return getEffectChanges(this);
    }

    /** Count from the fight this actor is in, which need not be the one on this user's screen. */
    async _preCreate(data, options, user) {
        if (this.parent instanceof Actor && !data.start) {
            const fight = fightOf(this.parent);
            if (fight) data.start = this.constructor.getEffectStart(fight);
            if (fight) this.updateSource({start: data.start});
        }
        return super._preCreate(data, options, user);
    }

    /** Switching an effect on, or giving it another duration, starts its time from now. */
    async _preUpdate(changed, options, user) {
        if (await super._preUpdate(changed, options, user) === false) return false;
        if (restartsTime(changed, this)) {
            changed.start = this.constructor.getEffectStart((this.actor && fightOf(this.actor)) ?? undefined);
            foundry.utils.setProperty(changed, "duration.expired", false);
        }
    }

    async safeUpdate(data={}, context={}) {
        if(this.canUserModify(game.user, 'update')){
            await this.update(data, context);
        }
    }

    _onUpdate(data, options, userId) {
        return super._onUpdate(data, options, userId);
    }

    async setPayload(pattern, payload) {
        let regExp = new RegExp(pattern, "g");
        const changes = this.swseChanges;
        for(const change of changes){
            if (change.value) {
                change.key = change.key.replace(regExp, payload);
                change.value = `${change.value}`.replace(regExp, payload);
            }
        }

        if (this.pack) {
            // A compendium entry being copied onto an actor: change only this copy, never the compendium.
            this.updateSource(effectChangesUpdate(changes));
        } else {
            await this.safeUpdate(effectChangesUpdate(changes));
        }
    }

    get target() {
        if ( this.parent instanceof Actor ) return this.parent;
        if ( CONFIG.ActiveEffect.legacyTransferral ) return this.transfer ? null : this.parent;
        return this.transfer ? (this.parent.parent ?? null) : this.parent;
    }
    get transfer(){
        const inheritableAttribute = this.swseChanges.find(change => change.key === "transfer")
        return inheritableAttribute?.value === "true"
    }

    set transfer(value) {
        //console.warn("attempted to modify transfer");
    }

    get actions(){
        let actions = [];
        actions.push(...generateAction(this, this.swseChanges))
        return actions;
    }

    _onDelete(options, userId) {
        super._onDelete(options, userId);
        for(let link of this.links){
            let doc = this.getSiblingEffectByName(link.name);
            if(doc){
                doc.removeLink(this.name);
            }
        }
    }

    getSiblingEffectByName(name) {
        return this.parent.effects.find(e => e.name === name);
    }

    deleteReciprocalLinks(name){
        let doc = this.getSiblingEffectByName(name);
        //let doc2 = getDocumentByUuid(uuid);
        this.removeLink(name)
        doc.removeLink(this.name)
    }
    async addLinks(that, type){
        if(this === that){
            return;
        }

        switch (type) {
            case "parent":
                await this.addLink("child", that)
                await that.addLink("parent", this)
                break;
            case "child":
                await this.addLink("parent", that)
                await that.addLink("child", this)
                break;
            case "mirror":
                await this.addLink("mirror", that)
                await that.addLink("mirror", this)
                break;
            case "exclusive":
                await this.addLink("exclusive", that)
                await that.addLink("exclusive", this)
                break;
        }
    }

    removeLink(name){
        let links = this.flags.sagaedition?.links || [];
        links = links.filter(link => link.name !== name);
        let data = {"flags.sagaedition.links": links};
        this.safeUpdate(data);
    }

    async addLink(type, effect){
        //let uuid = effect.uuid;
        let links = this.flags.sagaedition?.links || [];
        links = links.filter(link => link.name !== effect.name);
        links.push({type, name:effect.name});
        let data = {"flags.sagaedition.links": links};
        await this.safeUpdate(data);
    }

    async disable(disabled = true, affected = []) {
        if (this.disabled === disabled || (affected.includes(this.id))) {
            return;
        }
        for (let link of this.links) {
            if (link.type === "exclusive" && !disabled) {
                let doc = this.getSiblingEffectByName(link.name)
                affected.push(this.id)
                await doc.disable(true, affected)
            } else if (link.type === "mirror") {
                let doc = this.getSiblingEffectByName(link.name)
                affected.push(this.id)
                await doc.disable(disabled, affected)
            }
        }


        await this.safeUpdate({disabled, "system.disabled": disabled});
    }

    get isDisabled(){
        let disabled = this.disabled;
        for(let link of this.links){
            if(link.type === "parent"){
                let doc = fromUuidSync(link.uuid)
                disabled = disabled || doc.disabled
            }
        }
        return disabled
    }

    get isMode(){
        return !this.flags.sagaedition?.itemModifier && !this.flags.sagaedition?.isLevel
    }

    get hasLinks(){
        return this.links.length > 0;
    }

    get links(){
        return this.flags?.sagaedition?.links || []
    }

    get hasDuration(){
        return !this.flags?.sagaedition?.itemModifier && !this.flags.sagaedition?.isLevel
    }

    get hasDisable(){
        return !this.flags?.sagaedition?.itemModifier && !this.flags.sagaedition?.isLevel
    }

    get hideFromActor(){
        return false;
    }

    /**
     *  should this appear as an effect on an actors Mode page?  levels should be used for stats but hidden here.
     * @return {boolean}
     */
    get isActorLevelEffect(){
        return !this.flags.sagaedition?.isLevel;
    }

    static async _onCreateOperation(documents, context) {
        super._onCreateOperation(documents, context).then(
            game.items.directory.render())
    }
    static async _onDeleteOperation(documents, context) {
        super._onDeleteOperation(documents, context).then(
            game.items.directory.render())
    }

    get toggles(){
        return this.flags.sagaedition?.toggles || [];
    }

    get upgradePoints(){
        return getInheritableAttribute({entity: this, attributeKey:"upgradePointCost", reduce:"SUM"});
    }
}