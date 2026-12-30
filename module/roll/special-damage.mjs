/** Stun and ion damage, which hurt less and disable more. Nothing here touches the interface or Foundry. */

/** @return {"ion"|"stun"|""} what kind of damage this is; weapons say "Stun", "Energy (Stun)" and "Energy (Sonic, Stun)" */
export function specialKind(damageType) {
    const type = `${damageType ?? ""}`;
    if (/\bion\b/i.test(type)) return "ion";
    return /\bstun\b/i.test(type) ? "stun" : "";
}

/**
 * What is left of the damage for hit points, and how far the target moves down the condition track.
 * Half of stun and ion damage counts against hit points, but all of it against the Damage Threshold.
 * @param options.damage {number} after shields and damage reduction
 * @param options.kind {"ion"|"stun"|""}
 * @param options.affected {boolean} whether this kind can disable the target
 * @param options.health {number} current hit points
 * @param options.threshold {number} Damage Threshold; damage that equals it is enough
 * @return {{damage: number, reached: boolean, steps: number, lines: string[]}}
 */
export function damageEffect({damage, kind = "", affected = true, health, threshold}) {
    damage = Math.max(damage, 0);
    const reached = damage > 0 && damage >= threshold;
    const lines = reached ? [`Reached the Damage Threshold of ${threshold}`] : [];
    if (!kind) return {damage, reached, steps: reached ? 1 : 0, lines};
    if (!affected && kind === "stun") return {damage: 0, reached: false, steps: 0, lines: ["Not affected by stun damage"]};

    const name = kind === "ion" ? "Ion" : "Stun";
    const half = Math.floor(damage / 2);
    const share = damage ? [`${name} damage: half of ${damage} counts against hit points`] : [];
    if (!affected) return {damage: half, reached: false, steps: 0, lines: share};
    if (half > 0 && half >= health) return {damage: half, reached, steps: 5, lines: [...share, `${name} damage: 0 hit points and helpless`]};
    if (reached) lines.push(`${name} damage: two steps down the condition track`);
    return {damage: half, reached, steps: reached ? 2 : 0, lines: [...share, ...lines]};
}
