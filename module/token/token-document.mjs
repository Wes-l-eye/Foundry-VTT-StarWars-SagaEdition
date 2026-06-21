export class SWSETokenDocument extends TokenDocument {
    getBarAttribute(barName, options = {}) {
        // Touch the lazy health/shields getters so the bar values are prepared.
        // actor can be null for orphaned tokens (deleted source actor) during prep.
        this.actor?.health;
        this.actor?.shields;
        return super.getBarAttribute(barName, options);
    }
}