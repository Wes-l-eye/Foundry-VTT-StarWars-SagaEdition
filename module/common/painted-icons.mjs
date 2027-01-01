/** The path of one of the system's own painted icons. */
export const painted = name => `systems/sagaedition/icon/painted/${name}.webp`;

/** Conditions. "dead" keeps Foundry's see-through skull, which is laid over the whole token. */
export const STATUS_ICONS = {
    "condition-1": "hurt", "condition-2": "injured", "condition-5": "staggering", "condition-10": "collapsing", conditionHelpless: "helpless",
    gravityLow: "gravity-low", gravityHigh: "gravity-high", gravityZero: "gravity-zero", shield: "energy-shield",
    cover: "cover-half", improvedCover: "cover-most", totalCover: "cover-full", concealment: "shadow-fog", totalConcealment: "hidden", flatFooted: "off-guard",
    unconscious: "unconscious", sleep: "asleep", stun: "stunned", prone: "prone", restrain: "restrained", paralysis: "stasis", fly: "wings", blind: "blinded", deaf: "deafened",
    silence: "silenced", fear: "fear", burning: "fire", frozen: "frozen", shock: "electricity", corrode: "acid", bleeding: "bleeding", disease: "disease", poison: "poisoned", curse: "curse",
    regen: "regenerate", degen: "drain", hover: "hovering", burrow: "burrow", upgrade: "strengthened", downgrade: "weakened", invisible: "hidden", target: "marked", eye: "watching", bless: "blessed",
    fireShield: "fire-shield", coldShield: "ice-shield", magicShield: "arcane-shield", holyShield: "golden-shield"
};

/** Choices made while attacking, shown as effects for as long as they last. */
export const ATTACK_OPTION_ICONS = {
    powerAttack: "power-strike", powerBlast: "explosion", charge: "charge", skirmisher: "running", fightDefensively: "block", meleeDefense: "blade-guard", totalDefense: "shield-wall"
};

export const SECOND_WIND_ICON = painted("second-wind");

/** Give every condition its painted icon. */
export function paintStatusEffects(statusEffects) {
    for (const effect of statusEffects) if (STATUS_ICONS[effect.id]) effect.img = painted(STATUS_ICONS[effect.id]);
}
