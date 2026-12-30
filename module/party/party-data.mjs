import {REPUTATION_LIMIT} from "./party-rules.mjs";

const fields = foundry.data.fields;

const entryFields = () => ({
    id: new fields.DocumentIdField({nullable: false}),
    name: new fields.StringField({required: true, blank: true}),
    notes: new fields.StringField(),
    hidden: new fields.BooleanField()
});
const count = (options = {}) => new fields.NumberField({required: true, nullable: false, integer: true, min: 0, initial: 0, ...options});

/** A party: who is in it, and the credits they share. The shared gear is the actor's own items. */
export class PartyDataModel extends foundry.abstract.TypeDataModel {
    static defineSchema() {
        return {
            members: new fields.ArrayField(new fields.DocumentIdField({nullable: false}), {label: "Members"}),
            credits: new fields.NumberField({required: true, nullable: false, integer: true, min: 0, initial: 0, label: "Credits"}),
            // Tokens that travel inside the party's own token, as they were on the map.
            gathered: new fields.ArrayField(new fields.SchemaField({
                id: new fields.DocumentIdField({nullable: false}),
                token: new fields.ObjectField()
            })),
            factions: new fields.ArrayField(new fields.SchemaField({
                ...entryFields(),
                value: count({min: -REPUTATION_LIMIT, max: REPUTATION_LIMIT})
            })),
            progress: new fields.ArrayField(new fields.SchemaField({
                ...entryFields(),
                successes: count(), needed: count({min: 1, initial: 3}),
                // No failures allowed means that they are not counted.
                failures: count(), allowed: count()
            })),
            achievements: new fields.ArrayField(new fields.SchemaField({
                ...entryFields(),
                img: new fields.StringField(),
                // Nobody in particular means the whole party.
                members: new fields.ArrayField(new fields.DocumentIdField({nullable: false})),
                date: new fields.StringField()
            }))
        };
    }
}
