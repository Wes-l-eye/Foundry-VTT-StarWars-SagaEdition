/**
 * Feats and talents that count all the time for whoever is near, without anybody using them. They are worked out from the
 * map when somebody rolls, so nothing has to be put on a token or taken off again. No Foundry in here, so it can be
 * tested on its own. The ones that somebody starts are in boosts.mjs.
 *
 * Who is near is a list of {name, squares, sight, level, heroic, dark, feats, specialties, fearless, trained}:
 *   squares      how far away, 1 is adjacent; `sight`: nothing is in the way
 *   specialties  the skills chosen for Mission Specialist, in lower case
 *   fearless     no Mind-Affecting effects work on it
 */

/** Team feats: +3, and +1 more for each ally within 12 squares who has the same one, up to +7. All need training in the skill. */
export const TEAM_FEATS = {
    "Aquatic Specialists": "swim", "Ascension Specialists": "climb", "Covert Operatives": "stealth", "Medical Team": "treat injury",
    "Mounted Regiment": "ride", "Nimble Team": "acrobatics", "Slicer Team": "use computer", "Technical Experts": "mechanics",
    "Tireless Squad": "endurance", "Unhindered Approach": "jump", "Unified Squadron": "pilot", "Wary Sentries": "perception",
    "Wilderness Specialists": "survival",
    "Adept Networkers": "gather information", "Biologist Field Team": "knowledge (life sciences)", "Duplicitous Team": "deception",
    "Experienced Negotiators": "persuasion", "One with the Force": "use the force", "Vigilant Squad": "initiative"
};
export const TEAM_BONUS = 3;
const TEAM_MOST = 7;

const same = (a, b) => `${a}`.trim().toLowerCase() === `${b}`.trim().toLowerCase();
const has = (creature, name) => !!creature?.feats?.some(feat => same(feat, name));
const within = (list, squares) => list.filter(other => other.squares <= squares);

/**
 * What those near change about an attack roll, in the shape that boostOptions of boosts.mjs takes.
 * @param a.self {{feats, level, dark, fearless}}
 * @param a.allies {object[]} @param a.enemies {object[]}
 * @param a.target {object|null} the one target, as in the lists
 * @param a.turn {boolean|null} whether it is the attacker's own turn, null outside a fight
 * @param a.first {boolean} the first attack of a full attack, or the only one
 */
export function nearbyAttack({self, allies = [], enemies = [], target = null, turn = null, first = true}) {
    const boosts = [];
    const add = (name, give, more = {}) => boosts.push({id: `near-${name.replace(/\W+/g, "")}`, name, give, ...more});
    if (has(self, "Comrades in Arms") && within(allies, 3).length) add("Comrades in Arms", {attack: 1, type: "circumstance"});
    if (has(self, "Separatist Military Training") && within(allies, 1).length && first && turn !== false) {
        add("Separatist Military Training", {attack: 1, type: "circumstance"}, {note: "one attack each turn"});
    }
    if (has(self, "Sith Reverence") && within(allies, 20).some(ally => ally.sight && ally.dark >= self.dark)) {
        add("Sith Reverence", {attack: 1, type: "morale"});
    }
    const warned = turn === false && within(allies, 12).find(ally => has(ally, "Forewarn Allies"));
    if (warned) add(`Forewarn Allies (${warned.name})`, {attack: 2, damage: "2", type: "insight"}, {note: "for an attack of opportunity"});
    const savage = !self.fearless && within(enemies, 6).some(enemy => has(enemy, "Savage Reputation"));
    if (savage) add("Savage Reputation", {attack: -1}, {note: "fear of an enemy within 6 squares"});
    if (target && target.squares <= 6 && has(target, "Fearsome") && self.level <= target.heroic) add("Fearsome", {attack: -1}, {note: "fear of this target"});
    return boosts;
}

/**
 * What those near change about a skill check.
 * @param skill {string} its plain name in lower case
 * @param a.trained {boolean}
 */
export function nearbySkill(skill, {self, allies = [], enemies = [], trained = false}) {
    const boosts = [];
    const team = trained && Object.keys(TEAM_FEATS).find(name => TEAM_FEATS[name] === skill && has(self, name));
    if (team) {
        const friends = within(allies, 12).filter(ally => has(ally, team)).length;
        boosts.push({
            id: "near-team", name: team, onSheet: TEAM_BONUS, note: friends === 1 ? "1 ally with this feat" : `${friends} allies with this feat`,
            give: {skill: Math.min(TEAM_BONUS + friends, TEAM_MOST), type: "competence"}
        });
    }
    const guide = !trained && (skill !== "use the force" || has(self, "Force Sensitivity"))
        && within(allies, 12).find(ally => has(ally, "Mission Specialist") && ally.specialties?.includes(skill));
    if (guide) boosts.push({id: "near-guide", name: `Mission Specialist (${guide.name})`, give: {skill: 2, type: "competence"}});
    const listener = skill === "stealth" && within(enemies, 10).some(enemy => has(enemy, "Darkness Dweller"));
    if (listener) boosts.push({id: "near-listener", name: "Darkness Dweller", note: "an enemy within 10 squares listens", give: {skill: -2}});
    return boosts;
}

/**
 * Command Cover: +1 cover bonus for each adjacent ally, up to half the levels in the class it comes from. Every Crime Lord
 * and Officer has it from level 2 on.
 */
export const commandCover = ({allies = [], levels = 0}) => Math.min(within(allies, 1).length, Math.floor(levels / 2), 5);

/** Strength in Numbers: +2 Damage Reduction. What lowers the Damage Reduction takes that off first. */
export const extraReduction = ({self, allies = []}) => has(self, "Strength in Numbers") && within(allies, 10).length ? 2 : 0;

/** Inspire Zeal: what an ally moves down the condition track goes one step further. @return {string} who does it, or "" */
export const zealous = ({allies = []}) => allies.find(ally => ally.sight && has(ally, "Inspire Zeal"))?.name ?? "";
