import {getMockEvent, withTestActor} from "./actor-utils.mjs";

export async function healthTests(quench) {
    quench.registerBatch("actor.actor-sheet.health",
        (context) => {

            const {describe, it, assert, expect, should} = context;

            describe("actor.actor-sheet.health", () => {
                it("should lower health by a negative con modifier, at least 1 per level", async () => {
                    await withTestActor(async (actor) => {
                        actor.suppressDialog = true

                        await actor.setAttributes({con:6})
                        await actor.sheet._onDropItem(getMockEvent(), {name: "Soldier", type: "class"})
                        await actor.sheet._onDropItem(getMockEvent(), {name: "Soldier", type: "class"})
                        await actor.sheet._onDropItem(getMockEvent(), {name: "Soldier", type: "class"})

                        // Con 6 (-2): 30 - 2 at 1st level, then 1 - 2 raised to the minimum of 1 for each later level
                        assert.equal(actor.health.max, 30)
                    })
                })
            })
        })
}