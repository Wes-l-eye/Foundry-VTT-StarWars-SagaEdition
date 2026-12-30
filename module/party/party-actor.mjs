import {SimpleCache} from "../common/simple-cache.mjs";
import {speedFor} from "../token/movement-range.mjs";

/**
 * The actor behind a party sheet. It has no abilities, health or skills of its own, only members and shared gear. It is made
 * at startup from the actor class, which can't be imported here: the two would each need the other first.
 */
export const createPartyClass = SWSEActor => class SWSEParty extends SWSEActor {

    /** @override */
    prepareData() {
        this._pendingUpdates = {};
        this.cache = new SimpleCache();
        this.settings = [];
        this.resolvedVariables = new Map();
        this.resolvedNotes = new Map();
        this.resolvedModifiers = new Map();
        this.resolvedLabels = new Map();
        // Not SWSEActor's, which is all about characters and vehicles.
        foundry.documents.Actor.prototype.prepareData.call(this);
    }

    /** The members that still exist, in the order they joined. */
    get members() {
        return (this.system.members ?? []).map(id => game.actors.get(id)).filter(actor => !!actor);
    }

    hasMember(actor) {
        return !!actor && (this.system.members ?? []).includes(actor.id);
    }

    async addMember(actor) {
        const refuse = reason => {
            ui.notifications.warn(reason);
            return false;
        };
        if (!game.user.isGM) return refuse("Only the GM can add members to a party.");
        if (!["character", "npc"].includes(actor.type)) return refuse(`${actor.name} can't join: only characters can be members of a party.`);
        if (actor.pack || !game.actors.has(actor.id)) return refuse(`Import ${actor.name} into the Actors sidebar first.`);
        if (actor.isToken) return refuse(`Drag ${actor.name} from the Actors sidebar instead of using a token's own sheet.`);
        if (this.hasMember(actor)) return refuse(`${actor.name} is already in ${this.name}.`);
        await this.update({"system.members": [...this.system.members, actor.id]});
        return true;
    }

    async removeMember(id) {
        await this.update({
            "system.members": this.system.members.filter(member => member !== id),
            "system.gathered": this._source.system.gathered.filter(entry => entry.id !== id)
        });
    }

    /* What the token and other modules ask any actor. */

    get shields() {
        return {value: 0, max: 0, active: false};
    }

    get actorLinks() {
        return [];
    }

    /** A party moves as fast as its slowest member. */
    get gridSpeeds() {
        const speeds = this.members.map(member => speedFor("walk", member.gridSpeeds)).filter(speed => Number.isFinite(speed));
        return speeds.length ? [{type: "Base Speed", value: Math.min(...speeds)}] : [{type: "Stationary", value: 0}];
    }

    get runsSlowly() {
        return this.members.some(member => member.runsSlowly);
    }

    get isStrained() {
        return this.members.some(member => member.isStrained);
    }

    /** @override */
    async _preCreate(data, options, user) {
        if (await super._preCreate(data, options, user) === false) return false;
        const update = {};
        // Everybody uses the shared gear, so players own the party unless the GM decides otherwise.
        if (!data.ownership?.default) update["ownership.default"] = CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER;
        const token = data.prototypeToken ?? {};
        if (token.actorLink === undefined) update["prototypeToken.actorLink"] = true;
        if (token.disposition === undefined) update["prototypeToken.disposition"] = CONST.TOKEN_DISPOSITIONS.FRIENDLY;
        if (token.sight?.enabled === undefined) update["prototypeToken.sight.enabled"] = true;
        if (!data.img) {
            update.img = "icons/environment/people/group.webp";
            if (!token.texture?.src) update["prototypeToken.texture.src"] = "icons/environment/people/group.webp";
        }
        this.updateSource(update);
    }

    /** @override */
    async _onCreate(data, options, userId) {
        // Automatic feats and the like are for characters.
        foundry.documents.Actor.prototype._onCreate.call(this, data, options, userId);
    }
};
