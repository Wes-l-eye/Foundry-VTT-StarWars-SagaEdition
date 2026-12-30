/** Stun and ion damage, which hurt less and disable more. Nothing here touches the interface or Foundry. */

/** @return {"ion"|"stun"|""} what kind of damage this is; weapons say "Stun", "Energy (Stun)" and "Energy (Sonic, Stun)" */
export function specialKind(damageType) {
    const type = `${damageType ?? ""}`;
    if (/\bion\b/i.test(type)) return "ion";
    return /\bstun\b/i.test(type) ? "stun" : "";
}

/** What happens to somebody who is brought down. Droids and vehicles break instead of dying. */
export const FATES = {
    unconscious: {creature: "Unconscious", machine: "Disabled", statuses: ["unconscious", "prone"]},
    dead: {creature: "Dead", machine: "Destroyed", statuses: ["dead"]}
};

/**
 * What is left of the damage for hit points, and how far the target moves down the condition track.
 * Half of stun and ion damage counts against hit points, but all of it against the Damage Threshold.
 * @param options.damage {number} after shields and damage reduction
 * @param options.kind {"ion"|"stun"|""}
 * @param options.affected {boolean} whether this kind can disable the target
 * @param options.health {number} current hit points
 * @param options.down {boolean} already unconscious or at 0 hit points
 * @param options.threshold {number} Damage Threshold; damage that equals it is enough
 * @return {{damage: number, reached: boolean, steps: number, lines: string[], fate: ""|"unconscious"|"dead", spared: boolean}}
 *     spared: a Force Point can turn this death into falling unconscious
 */
export function damageEffect({damage, kind = "", affected = true, health, threshold, down = false}) {
    damage = Math.max(damage, 0);
    const reached = damage > 0 && damage >= threshold;
    const lines = reached ? [`Reached the Damage Threshold of ${threshold}`] : [];
    if (!kind) {
        const drops = !down && health > 0 && damage >= health;
        const fate = reached && (drops || down) ? "dead" : (drops ? "unconscious" : "");
        return {damage, reached, steps: drops ? 5 : (reached ? 1 : 0), lines, fate, spared: fate === "dead" && drops};
    }
    if (!affected && kind === "stun") return {damage: 0, reached: false, steps: 0, fate: "", lines: ["Not affected by stun damage"]};

    const name = kind === "ion" ? "Ion" : "Stun";
    const half = Math.floor(damage / 2);
    const share = damage ? [`${name} damage: half of ${damage} counts against hit points`] : [];
    if (half > 0 && half >= health) return {damage: half, reached: affected && reached, steps: 5, lines: share, fate: "unconscious"};
    if (!affected) return {damage: half, reached: false, steps: 0, lines: share, fate: ""};
    if (reached) lines.push(`${name} damage: two steps down the condition track`);
    return {damage: half, reached, steps: reached ? 2 : 0, lines: [...share, ...lines], fate: ""};
}
