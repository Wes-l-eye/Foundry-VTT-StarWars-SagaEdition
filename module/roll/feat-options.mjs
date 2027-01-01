/**
 * What a character can choose for one attack, such as charging, aiming, Power Attack and Rapid Shot: which choices fit
 * the weapon, and what they do to the attack and the damage. Nothing here touches the interface or Foundry.
 */

const plus = number => number < 0 ? `-${Math.abs(number)}` : `+${number}`;

/** Somebody on the ground is easier to hit up close and harder from afar. */
export const proneTarget = melee => melee ? 5 : -5;

const knows = (a, name) => a.feats.some(feat => `${feat}`.trim().toLowerCase() === name.toLowerCase());

/** Extra weapon dice. A second shot or strike belongs to an attack on one target, and none of these stack. */
const EXTRA_DICE = [
    {id: "rapidShot", label: "Rapid Shot", ranged: true, proficient: true, shots: 2,
        penalty: a => knows(a, "Trigger Work") ? 0 : (a.vehicleWeapon || a.str >= 13 ? -2 : -5)},
    {id: "burstFire", label: "Burst Fire", ranged: true, dice: 2, shots: 5, proficient: true, hint: "five shots",
        when: a => a.canAutofire, 
        // Controlled Burst brings the autofire setting's own -5 down by itself, see featOptions.
        penalty: a => knows(a, "Controlled Burst") ? (a.autofire ? 0 : -2) : (a.vehicleWeapon || a.str >= 13 ? -5 : -10) + (a.autofire ? 5 : 0)},
    {id: "deadeye", label: "Deadeye", ranged: true, needs: "aim", hint: "when aiming"},
    {id: "rapidStrike", label: "Rapid Strike", melee: true, penalty: a => a.light || a.dex >= 13 ? -2 : -5, proficient: true},
    {id: "improvedRapidStrike", label: "Improved Rapid Strike", melee: true, dice: 2, proficient: true,
        when: a => a.light || a.lightsaber, penalty: a => a.dex >= 13 ? -5 : -10},
    {id: "mightySwing", label: "Mighty Swing", melee: true, hint: "two swift actions"}
];

/**
 * @param a.feats {string[]} names of the attacker's feats and talents
 * @param a.bab {number} base attack bonus
 * @param a.str {number} Strength score
 * @param a.dex {number} Dexterity score
 * @param a.level {number} character level
 * @param a.melee {boolean}
 * @param a.ranged {boolean}
 * @param a.vehicleWeapon {boolean}
 * @param a.light {boolean} a light weapon for this attacker
 * @param a.lightsaber {boolean}
 * @param a.twoHanded {boolean} a two-handed weapon, or one held in two hands
 * @param a.canGrip {boolean} a one-handed weapon that could be held in two hands
 * @param a.gripped {boolean} it was held in two hands earlier this round
 * @param a.proficient {boolean}
 * @param a.area {boolean}
 * @param a.canAutofire {boolean} the weapon has an autofire setting
 * @param a.autofire {boolean} it is set to autofire now, which has its own -5
 * @param a.oneTarget {boolean} exactly one target is selected
 * @param a.die {number} faces of the weapon's damage die, or 0
 * @param a.shots {number} shots left in the weapon
 * @param a.fighting {boolean} a fight has started, so something can last until the next turn
 * @param a.fullAttack {boolean} one of several attacks, which leaves no standard action
 * @param a.acrobatics {boolean} trained in Acrobatics
 * @param a.sneakDice {number} how many d6 Sneak Attack adds
 * @param a.denied {boolean} the target is flat-footed or otherwise without its Dexterity bonus
 * @param a.near {boolean} the target is close enough for a sneak attack
 * @param a.allyAdjacent {boolean} one of the attacker's allies stands next to the target
 * @param a.prone {boolean} the attacker lies on the ground
 * @param a.targetProne {boolean} the one target lies on the ground
 * @param a.facts {object} what talents ask about: cha, classLevel(name), and targetFeats, targetLevel, targetDark
 *     (Dark Side Score) and targetJedi for the one target
 * @param a.remembered {object} what was chosen earlier this round, by option id
 * @return {object[]} the options to offer; the ones with the same group do not go together
 */
export function featOptions(a) {
    const has = name => a.feats.some(feat => `${feat}`.trim().toLowerCase() === name.toLowerCase());
    const remembered = a.remembered ?? {};
    const options = [];
    const add = option => options.push({attack: [], damage: [], shots: 1, note: "", checked: false, ...option});
    const single = !a.area;

    if (a.melee && !a.fullAttack) {
        const powerful = has("Powerful Charge");
        const extra = Math.floor((a.level || 0) / 2);
        add({
            id: "charge", label: "Charge", group: "setup", lasts: "add", reflex: -2,
            note: `${powerful && extra ? `+${extra} damage, ` : ""}-2 Reflex Defense until your next turn`,
            attack: [{label: "Charge", value: "+2"}, ...(powerful ? [{label: "Powerful Charge", value: "+2"}] : [])],
            damage: powerful && extra ? [{label: "Powerful Charge", value: `+${extra}`}] : []
        });
    }
    if (a.ranged && !a.vehicleWeapon && single && !a.fullAttack && has("Charging Fire")) {
        const reflex = has("Dodge") ? -1 : -2;
        add({id: "charge", label: "Charging Fire", group: "setup", lasts: "add", reflex, note: `${reflex} Reflex Defense until your next turn`});
    }
    if (a.ranged && single) {
        const careful = has("Careful Shot");
        add({
            id: "aim", label: "Aim", group: "setup", ignoresCover: true, note: "two swift actions, ignores cover",
            attack: careful ? [{label: "Careful Shot", value: "+1"}] : []
        });
        if (!a.vehicleWeapon && !has("Precise Shot")) {
            add({
                id: "intoMelee", label: "Shooting into melee", note: "your ally is next to the target", checked: !!a.allyAdjacent,
                attack: [{label: "Shooting into melee", value: "-5"}]
            });
        }
    }
    if (a.melee && a.prone) {
        add({id: "prone", label: "You are prone", checked: true, attack: [{label: "Attacking while prone", value: "-5"}]});
    }
    if (single && a.targetProne) {
        add({id: "targetProne", label: "Target is prone", checked: true, attack: [{label: "Prone target", value: plus(proneTarget(a.melee))}]});
    }
    if (single && !a.vehicleWeapon) {
        const dastardly = has("Dastardly Strike");
        if (a.sneakDice || dastardly) {
            const close = a.melee || a.near;
            add({
                id: "denied", label: [a.sneakDice ? "Sneak Attack" : "", dastardly ? "Dastardly Strike" : ""].filter(s => !!s).join(", "),
                note: [a.sneakDice ? `+${a.sneakDice}d6 damage` : "", "target flat-footed or without its Dexterity bonus",
                    a.sneakDice && !a.melee ? "within 6 squares" : ""].filter(s => !!s).join(", "),
                deniesDexterity: true, checked: !!a.denied && close,
                damage: a.sneakDice ? [{label: "Sneak Attack", value: `+${a.sneakDice}d6`}] : []
            });
        }
        if (has("Skirmisher")) {
            add({
                id: "skirmisher", label: "Skirmisher", note: "moved 2 squares or more", lasts: "keep", checked: !!remembered.skirmisher,
                attack: [{label: "Skirmisher", value: "+1"}]
            });
        }
    }

    talentOptions(a, has).forEach(add);

    if (a.die) {
        // In autofire mode a burst is the one way to attack a single target.
        const burst = a.area && a.autofire && a.oneTarget;
        for (const feat of EXTRA_DICE) {
            if (a.area && !(burst && feat.id === "burstFire")) continue;
            if (!(feat.melee && a.melee) && !(feat.ranged && a.ranged)) continue;
            if (!has(feat.label) || (feat.when && !feat.when(a))) continue;
            if (feat.id === "improvedRapidStrike" && !has("Rapid Strike")) continue;
            if ((feat.proficient && !a.proficient) || (feat.shots ?? 1) > a.shots) continue;
            const penalty = feat.penalty?.(a) ?? 0;
            const dice = `+${feat.dice ?? 1}d${a.die}`;
            add({
                id: feat.id, label: feat.label, group: "extraDie", needs: feat.needs, shots: feat.shots ?? 1,
                note: [`${dice} damage`, feat.hint, a.area ? "one target" : ""].filter(s => !!s).join(", "),
                attack: penalty ? [{label: feat.label, value: plus(penalty)}] : [],
                damage: [{label: feat.label, value: dice}],
                singleTarget: feat.id === "burstFire"
            });
        }
    }

    // Defending is a standard action, so in a full attack it only shows when it was chosen earlier this round.
    const defending = id => !a.vehicleWeapon && a.fighting && (!a.fullAttack || !!remembered[id]);
    if (defending("fightDefensively")) {
        const reflex = a.acrobatics ? 5 : 2;
        add({
            id: "fightDefensively", label: "Fight Defensively", group: "defend", lasts: "keep", reflex, checked: !!remembered.fightDefensively,
            note: `+${reflex} Reflex Defense until your next turn`, attack: [{label: "Fight Defensively", value: "-5"}]
        });
    }

    const addAmount = (option, most) => {
        if (most > 0) add({
            amount: true, lasts: "keep", canGrip: false, gripped: false, ...option,
            value: Math.max(0, Math.min(Number(remembered[option.id]) || 0, most)),
            choices: Array.from({length: most}, (_, i) => i + 1)
        });
    };
    if (a.melee && has("Power Attack")) {
        addAmount({
            id: "powerAttack", label: "Power Attack", adds: "damage", twoHanded: a.twoHanded,
            canGrip: !!a.canGrip && !a.twoHanded, gripped: !!a.canGrip && !!a.gripped
        }, a.bab);
    }
    // An area attack gets the penalty and no damage, so nobody would choose it for one.
    if (a.ranged && has("Power Blast") && (single || remembered.powerBlast)) {
        addAmount({
            id: "powerBlast", label: "Power Blast", adds: single ? "damage" : "",
            attack: a.vehicleWeapon || a.str >= 13 ? [] : [{label: "Power Blast (Strength under 13)", value: "-5"}]
        }, a.bab);
    }
    if (a.melee && has("Melee Defense") && defending("meleeDefense")) {
        addAmount({id: "meleeDefense", label: "Melee Defense", adds: "reflex", group: "defend"}, Math.min(5, a.bab));
    }
    return options;
}

/** Talents that give a plain bonus in some situation, and those of the target that make it harder to hit. */
function talentOptions(a, has) {
    const {cha = 0, classLevel = () => 0, targetFeats = [], targetLevel = 0, targetDark = 0, targetJedi = false} = a.facts ?? {};
    const targetHas = name => targetFeats.some(feat => `${feat}`.trim().toLowerCase() === name.toLowerCase());
    const options = [];
    const bonus = (id, label, value, extra = {}) => options.push({id, label, attack: [{label, value: plus(value)}], ...extra});
    if (a.vehicleWeapon && has("Expert Gunner")) bonus("expertGunner", "Expert Gunner", 1, {checked: true});
    if (has("Starship Raider")) bonus("starshipRaider", "Starship Raider", 1, {checked: !!a.vehicleWeapon, note: "aboard a starship"});
    if (a.autofire && has("Controlled Burst")) bonus("controlledBurst", "Controlled Burst", 3, {checked: true, note: "autofire at -2"});
    if (has("Acrobatic Strike")) bonus("acrobaticStrike", "Acrobatic Strike", 2, {note: "after tumbling past this opponent, this turn"});
    if (has("Dark Scourge")) bonus("darkScourge", "Dark Scourge", 1, {checked: targetJedi, note: "against Jedi"});
    if (a.melee && has("Dark Side Scourge")) {
        const value = plus(Math.max(cha, 1));
        options.push({id: "darkSideScourge", label: "Dark Side Scourge", checked: targetDark >= 1, note: `${value} damage, target with a Dark Side Score`,
            damage: [{label: "Dark Side Scourge", value}]});
    }
    const aggression = Math.min(classLevel("Force Adept") + classLevel("Force Disciple"), 10);
    if (aggression && has("Channel Aggression")) {
        options.push({id: "channelAggression", label: "Channel Aggression", force: true,
            note: `+${aggression}d6 damage, costs a Force Point, target flanked or without its Dexterity bonus`,
            damage: [{label: "Channel Aggression", value: `+${aggression}d6`}]});
    }
    const fear = [["III", 5], ["II", 2], ["I", 1]].find(([number]) => targetHas(`Inspire Fear ${number}`));
    if (fear && (a.level || 0) <= targetLevel) bonus("inspireFear", `Inspire Fear ${fear[0]}`, -fear[1], {checked: true, note: "the target frightens you"});
    if (a.melee && targetHas("Mobility")) bonus("mobility", "Mobility", -5, {note: "an attack of opportunity because the target moves"});
    if (a.ranged && !a.area && targetHas("Elusive Target")) {
        bonus("elusiveTarget", "Elusive Target", -5, {checked: !!a.allyAdjacent, note: "the target is fighting somebody in melee"});
    }
    return options;
}

const isTwoHanded = (option, chosen) => !!option.twoHanded || (!!option.canGrip && !!chosen?.twoHands);

/** In two hands, Power Attack adds twice what it takes from the attack. */
const amountDamage = (option, amount, chosen) => amount * (isTwoHanded(option, chosen) ? 2 : 1);

/** How the window words one amount, such as "-2 attack, +4 damage". */
export function amountLabel(option, amount, chosen = {}) {
    const penalty = amount - option.attack.reduce((sum, part) => sum + Number(part.value), 0);
    const gain = option.adds === "damage" ? `, +${amountDamage(option, amount, chosen)} damage`
        : (option.adds === "reflex" ? `, +${amount} Reflex Defense` : "");
    return `-${penalty} attack${gain}`;
}

/** What is chosen when nobody is asked: whatever still counts from earlier this round, and what the map shows. */
export function defaultChoices(options) {
    const chosen = {twoHands: options.some(o => o.gripped && o.value > 0)};
    for (const option of options) chosen[option.id] = option.amount ? option.value : option.checked;
    return chosen;
}

/** Let go of choices that do not go together with the one that was just made. */
export function settleChoices(options, chosen, changed) {
    const next = {...chosen};
    const made = options.find(o => o.id === changed);
    const drop = option => next[option.id] = option.amount ? 0 : false;
    if (made && next[made.id]) {
        if (made.needs) next[made.needs] = true;
        const groups = [made.group, options.find(o => o.id === made.needs)?.group].filter(g => !!g);
        for (const option of options) {
            if (option !== made && option.id !== made.needs && groups.includes(option.group)) drop(option);
        }
    }
    for (const option of options) {
        if (option.needs && !next[option.needs]) drop(option);
    }
    return next;
}

/**
 * What the chosen options do.
 * @param chosen {object} by option id: an amount for Power Attack and the like, true for the others; twoHands for the grip
 * @return {{attack: {label, value}[], damage: {label, value, notVehicles}[], shots: number, ignoresCover: boolean,
 *     deniesDexterity: boolean, singleTarget: boolean, force: boolean, lasting: object[]}}
 */
export function resolveOptions(options, chosen = {}) {
    const result = {attack: [], damage: [], shots: 1, ignoresCover: false, deniesDexterity: false, singleTarget: false, force: false, lasting: []};
    const groups = new Set();
    for (const option of options) {
        const amount = option.amount ? Math.max(0, Math.min(Number(chosen[option.id]) || 0, option.choices.length)) : 0;
        if (!(option.amount ? amount : chosen[option.id])) continue;
        if (option.group) {
            if (groups.has(option.group)) continue;
            groups.add(option.group);
        }
        result.attack.push(...option.attack);
        result.damage.push(...option.damage.map(part => ({notVehicles: false, ...part})));
        if (option.amount) {
            result.attack.push({label: option.label, value: `-${amount}`});
            if (option.adds === "damage") {
                result.damage.push({label: option.label, value: `+${amountDamage(option, amount, chosen)}`, notVehicles: true});
            }
        }
        if (option.lasts) {
            result.lasting.push({
                id: option.id, label: option.label, amount, twoHands: !!option.canGrip && !!chosen.twoHands,
                reflex: option.adds === "reflex" ? amount : (option.reflex ?? 0)
            });
        }
        result.shots = Math.max(result.shots, option.shots);
        for (const key of ["ignoresCover", "deniesDexterity", "singleTarget", "force"]) result[key] ||= !!option[key];
    }
    return result;
}

/**
 * What a hit does besides the damage, from talents.
 * @param a.feats {string[]} names of the attacker's feats and talents
 * @param a.devastating {number} how much lower the target's Damage Threshold counts
 * @param a.penetrating {number} how much lower its Damage Reduction counts
 * @param a.melee {boolean}
 * @param a.ranged {boolean}
 * @param a.aimed {boolean}
 * @param a.zeal {string} the ally with Inspire Zeal who sees it
 * @return {{threshold: number, reduction: number, notes: string[], zeal: string,
 *     steps: {label: string, when: "denied"|"damage"|"threshold", vehicles: boolean}[]}} `vehicles`: only against those
 */
export function hitEffects(a) {
    const has = name => a.feats.some(feat => `${feat}`.trim().toLowerCase() === name.toLowerCase());
    const steps = [];
    if (has("Dastardly Strike")) steps.push({label: "Dastardly Strike", when: "denied"});
    if (a.melee && has("Stunning Strike")) steps.push({label: "Stunning Strike", when: "threshold"});
    if (a.ranged && a.aimed && has("Hunter's Mark")) steps.push({label: "Hunter's Mark", when: "damage"});
    if (a.ranged && a.aimed && has("Debilitating Shot")) steps.push({label: "Debilitating Shot", when: "damage"});
    if (has("System Hit")) steps.push({label: "System Hit", when: "threshold", vehicles: true});
    const notes = a.ranged && a.aimed && has("Knockdown Shot") ? ["Knockdown Shot: the target falls prone, unless it is two sizes larger or more"] : [];
    return {threshold: a.devastating || 0, reduction: a.penetrating || 0, steps, notes, zeal: a.zeal || ""};
}

/** The talents that move this target down the condition track, one step each. */
export function stepsTaken(steps = [], {denied = false, damage = 0, beatsThreshold = false, vehicle = false} = {}) {
    return steps.filter(step => !!step.vehicles === vehicle).filter(({when}) => when === "denied" ? denied : (when === "threshold" ? beatsThreshold && damage > 0 : damage > 0))
        .map(step => step.label);
}
