/**
 * Feats that are chosen for one attack, such as Power Attack and Rapid Shot: which ones a character can use with a
 * weapon, and what they do to the attack and the damage. Nothing here touches the interface or Foundry.
 */

const EXTRA_DIE = [
    {id: "rapidShot", label: "Rapid Shot", ranged: true, penalty: a => a.vehicleWeapon || a.str >= 13 ? -2 : -5, proficient: true, shots: 2},
    {id: "deadeye", label: "Deadeye", ranged: true, hint: "after aiming"},
    {id: "rapidStrike", label: "Rapid Strike", melee: true, penalty: a => a.light || a.dex >= 13 ? -2 : -5, proficient: true},
    {id: "mightySwing", label: "Mighty Swing", melee: true, hint: "two swift actions"}
];

/**
 * @param a.feats {string[]} names of the attacker's feats
 * @param a.bab {number} base attack bonus
 * @param a.str {number} Strength score
 * @param a.dex {number} Dexterity score
 * @param a.melee {boolean}
 * @param a.ranged {boolean}
 * @param a.vehicleWeapon {boolean}
 * @param a.light {boolean} a light weapon for this attacker
 * @param a.twoHanded {boolean} a two-handed weapon, or one held in two hands
 * @param a.canGrip {boolean} a one-handed weapon that could be held in two hands
 * @param a.gripped {boolean} it was held in two hands earlier this round
 * @param a.proficient {boolean}
 * @param a.area {boolean}
 * @param a.die {number} faces of the weapon's damage die, or 0
 * @param a.shots {number} shots left in the weapon
 * @param a.powerAttack {number} the amount chosen earlier this round
 * @return {object[]} the options to offer; the ones with the same group do not stack
 */
export function featOptions(a) {
    const has = name => a.feats.some(feat => `${feat}`.trim().toLowerCase() === name.toLowerCase());
    const options = [];
    if (a.melee && a.bab > 0 && has("Power Attack")) {
        options.push({
            id: "powerAttack", label: "Power Attack", amount: true, twoHanded: a.twoHanded, notVehicles: true,
            canGrip: !!a.canGrip && !a.twoHanded, gripped: !!a.canGrip && !!a.gripped,
            value: Math.max(0, Math.min(a.powerAttack || 0, a.bab)),
            choices: Array.from({length: a.bab}, (_, i) => i + 1)
        });
    }
    // A second shot or strike belongs to an attack on one target.
    if (a.die && !a.area) {
        for (const feat of EXTRA_DIE) {
            if (!(feat.melee && a.melee) && !(feat.ranged && a.ranged)) continue;
            if (!has(feat.label) || (feat.proficient && !a.proficient) || (feat.shots ?? 1) > a.shots) continue;
            options.push({
                id: feat.id, label: feat.label, hint: feat.hint ?? "", group: "extraDie",
                attack: feat.penalty?.(a) ?? 0, damage: `+1d${a.die}`, shots: feat.shots ?? 1
            });
        }
    }
    return options;
}

/** In two hands, Power Attack adds twice what it takes from the attack. */
export const powerAttackDamage = (amount, twoHanded) => amount * (twoHanded ? 2 : 1);

/**
 * What the chosen options do.
 * @param chosen {object} by option id: an amount for Power Attack, true for the others; twoHands for the grip
 * @return {{attack: {label, value}[], damage: {label, value, notVehicles}[], shots: number}}
 */
export function resolveOptions(options, chosen = {}) {
    const result = {attack: [], damage: [], shots: 1};
    const groups = new Set();
    for (const option of options) {
        if (option.amount) {
            const amount = Math.max(0, Math.min(Number(chosen[option.id]) || 0, option.choices.length));
            if (!amount) continue;
            result.attack.push({label: option.label, value: `-${amount}`});
            result.damage.push({label: option.label, value: `+${powerAttackDamage(amount, option.twoHanded || (option.canGrip && chosen.twoHands))}`, notVehicles: !!option.notVehicles});
        } else if (chosen[option.id] && !groups.has(option.group)) {
            groups.add(option.group);
            if (option.attack) result.attack.push({label: option.label, value: `${option.attack}`});
            result.damage.push({label: option.label, value: option.damage, notVehicles: false});
            result.shots = Math.max(result.shots, option.shots);
        }
    }
    return result;
}
