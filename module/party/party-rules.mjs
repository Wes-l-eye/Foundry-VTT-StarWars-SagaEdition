/** What a party works out about its members. Kept free of Foundry so that it can be tested on its own. */

/** The kinds of item that can be handed to somebody else. */
export const GEAR_TYPES = ["weapon", "armor", "equipment", "implant", "upgrade", "template", "droid system", "vehicleSystem", "hazard"];

/** @return {{each: number, rest: number}} equal whole shares, and what is left over */
export function splitCredits(total, count) {
    total = Math.max(Math.floor(Number(total) || 0), 0);
    if (!(count > 0)) return {each: 0, rest: total};
    const each = Math.floor(total / count);
    return {each, rest: total - each * count};
}

/**
 * Everybody's skills side by side.
 * @param {{id: string, skills: {label: string, value: number, trained: boolean}[]}[]} members
 * @return {{key: string, label: string, cells: ({id: string, value: number, trained: boolean, best: boolean}|{id: string, none: true})[]}[]}
 */
export function skillTable(members) {
    const rows = new Map();
    for (const {id, skills} of members) {
        for (const {label, value, trained} of skills) {
            const key = label.toLowerCase();
            if (!rows.has(key)) rows.set(key, {key, label, found: new Map()});
            rows.get(key).found.set(id, {value: Number(value) || 0, trained: !!trained});
        }
    }
    return [...rows.values()].sort((a, b) => a.label.localeCompare(b.label)).map(({key, label, found}) => {
        const highest = Math.max(...[...found.values()].map(cell => cell.value));
        return {
            key, label,
            // With one member there is nobody to compare with.
            cells: members.map(({id}) => found.has(id)
                ? {id, ...found.get(id), best: members.length > 1 && found.get(id).value === highest}
                : {id, none: true})
        };
    });
}

/**
 * What eight hours of rest does for one character. A living creature regains hit points equal to its character level and
 * recovers from its condition; a persistent condition prevents both, and droids do not heal by themselves.
 * @param {object} member
 * @param {number} member.health
 * @param {number} member.max
 * @param {number} member.level
 * @param {number} member.steps       how far down the condition track
 * @param {boolean} [member.droid]
 * @param {boolean} [member.dead]
 * @param {boolean} [member.persistent]
 * @param {boolean} [full]            house rule: everybody heals completely
 * @return {{rests: boolean, heal: number, steps: number}}
 */
export function restFor({health, max, level, steps, droid = false, dead = false, persistent = false}, full = false) {
    if (dead) return {rests: false, heal: 0, steps: 0};
    const missing = Math.max(max - health, 0);
    const heal = full ? missing : (droid || persistent ? 0 : Math.min(missing, level));
    return {rests: true, heal, steps: persistent ? 0 : steps};
}

/**
 * Open places around a point, nearest first, without going through walls.
 * @param {T} start
 * @param {number} count                   how many are wanted
 * @param {(place: T) => T[]} neighbours   places one step away that can be reached
 * @param {(place: T) => string} keyOf
 * @param {(place: T) => boolean} isFree   nobody is there yet
 * @param {number} [limit]                 how many places to look at
 * @return {T[]} fewer than asked for when there is no room
 * @template T
 */
export function placesAround({start, count, neighbours, keyOf, isFree, limit = 600}) {
    const seen = new Set([keyOf(start)]);
    const queue = [start];
    const found = [];
    for (let i = 0; i < queue.length && i < limit && found.length < count; i++) {
        if (isFree(queue[i])) found.push(queue[i]);
        for (const next of neighbours(queue[i])) {
            const key = keyOf(next);
            if (seen.has(key)) continue;
            seen.add(key);
            queue.push(next);
        }
    }
    return found;
}

/** Whether two items are the same thing, so that they can lie on one pile. */
export function isSameItem(a, b) {
    const plain = ({type, name, img, system = {}, effects = []}) => {
        const {quantity, equipped, ...rest} = system;
        return ordered({type, name, img, system: rest, effects: effects.map(({_id, _stats, origin, start, ...effect}) => effect)});
    };
    return plain(a) === plain(b);
}

const ordered = value => JSON.stringify(value, (key, v) => v && typeof v === "object" && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => x < y ? -1 : 1)) : v);

/* -------------------------------------------- */
/*  Poisons, diseases and other hazards         */
/* -------------------------------------------- */

const plainText = html => `${html ?? ""}`.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

/**
 * What a hazard from the compendium says about itself, for as far as it can be read from its text.
 * @param {{changes?: {key: string, value: *}[], description?: string}} system
 */
export function readHazard({changes = [], description = ""} = {}) {
    const all = key => changes.filter(change => change.key === key).flatMap(change => change.value).map(plainText).filter(Boolean);
    const text = plainText(description);
    const attack = text.match(/Attack:?\s*([+-]\s*\d+)\s*vs\.?\s*(Reflex|Fortitude|Will)/i);
    const secondary = attack ? null : text.match(/\(1?d20\s*([+-]\s*\d+)\)/i);
    const treatment = `${all("skillCheck").join(" ")} ${text}`.match(/Treat Injury \(DC (\d+)|DC (\d+) Treat Injury/i);
    const about = [...all("keywords"), ...all("seeAlso")].join(" ");
    return {
        kind: /disease/i.test(about) ? "Disease" : (/poison/i.test(about) ? "Poison" : "Hazard"),
        attack: attack || secondary ? Number((attack ?? secondary)[1].replace(/\s/g, "")) : null,
        defense: attack?.[2].toLowerCase() ?? "fortitude",
        damage: all("damage")[0] ?? "",
        recurrence: all("recurrence")[0] ?? "",
        dc: treatment ? Number(treatment[1] ?? treatment[2]) : null,
        special: all("special").map(line => line.replace(/^Special:\s*/i, "")).join(" ")
    };
}

/* -------------------------------------------- */
/*  Reputation and progress                     */
/* -------------------------------------------- */

export const REPUTATION_LIMIT = 10;

/** How somebody feels about the party, in the words the rules use for attitudes. */
export function attitudeFor(value) {
    if (value <= -6) return "Hostile";
    if (value <= -2) return "Unfriendly";
    if (value < 2) return "Indifferent";
    return value < 6 ? "Friendly" : "Helpful";
}

const clamp = (value, max, min = 0) => Math.min(Math.max(Number(value) || 0, min), max);

/** One step more or less for an entry of the party's log, never past its ends. */
export function stepEntry(entry, field, by) {
    const [max, min] = {
        value: [REPUTATION_LIMIT, -REPUTATION_LIMIT], successes: [entry.needed, 0], failures: [entry.allowed, 0]
    }[field];
    return {...entry, [field]: clamp((entry[field] ?? 0) + by, max, min)};
}

/** Too many failures end it, also when enough successes came later. */
export function progressOf({successes, needed, failures, allowed}) {
    if (allowed > 0 && failures >= allowed) return "failed";
    return successes >= needed ? "done" : "";
}
