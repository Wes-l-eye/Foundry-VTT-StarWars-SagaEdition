const fields = foundry.data.fields;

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
            }))
        };
    }
}
