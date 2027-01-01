import {movementBudget, movementTier} from "./movement-range.mjs";

const TIERS = {
    move: {color: 0x3fb950, label: "SWSE.Movement.Move"},
    double: {color: 0xe3c000, label: "SWSE.Movement.Double"},
    run: {color: 0xf0883e, label: "SWSE.Movement.Run"},
    over: {color: 0xe5484d, label: "SWSE.Movement.Over"}
};
const VEHICLES = ["vehicle", "npc-vehicle"];

/** Colours a token's path by the actions it takes: one move, two moves, a run, or farther than it can go. */
export class SWSETokenRuler extends foundry.canvas.placeables.tokens.TokenRuler {

    /** @return {object|null} the colour and label for this point, or null to leave Foundry's own look */
    #tier(waypoint) {
        const actor = this.token.actor;
        if (!actor || !game.settings.get("sagaedition", "showMovementColors")) return null;
        // Someone else's movement would give away its speed.
        if (!actor.testUserPermission(game.user, "OBSERVER")) return null;
        const cost = waypoint.measurement?.cost;
        if (typeof cost !== "number") return null;
        const vehicle = VEHICLES.includes(actor.type);
        const budget = movementBudget(vehicle ? "walk" : waypoint.action, this.#speeds(actor, vehicle), {
            slowRun: !vehicle && actor.runsSlowly,
            strained: !vehicle && actor.isStrained
        });
        if (!budget) return null;
        const tier = movementTier(cost, budget);
        return {...TIERS[tier], label: vehicle && tier === "run" ? "SWSE.Movement.AllOut" : TIERS[tier].label};
    }

    /** A vehicle has a speed for each scale. A map with people on it is at character scale. */
    #speeds(actor, vehicle) {
        const speeds = actor.gridSpeeds;
        if (!vehicle) return speeds;
        const people = canvas.scene.tokens.some(token => token.actor && !VEHICLES.includes(token.actor.type));
        const usable = speeds.filter(speed => speed.value > 0);
        const wanted = usable.find(speed => speed.type === (people ? "Character Scale" : "Vehicle Scale"));
        return [wanted ?? usable[0]].filter(speed => !!speed);
    }

    /** @override */
    _getSegmentStyle(waypoint) {
        const style = super._getSegmentStyle(waypoint);
        const tier = style.width ? this.#tier(waypoint) : null;
        return tier ? {...style, color: tier.color} : style;
    }

    /** @override */
    _getGridHighlightStyle(waypoint, offset) {
        const style = super._getGridHighlightStyle(waypoint, offset);
        const tier = style.alpha === 0 ? null : this.#tier(waypoint);
        return tier ? {...style, color: tier.color} : style;
    }

    /** @override */
    _getWaypointLabelContext(waypoint, state) {
        const context = super._getWaypointLabelContext(waypoint, state);
        const tier = context?.cost && waypoint.previous ? this.#tier(waypoint) : null;
        // In words as well, for anyone who can't tell the colours apart.
        if (tier) context.cost.units = `${context.cost.units} · ${game.i18n.localize(tier.label)}`;
        return context;
    }
}
