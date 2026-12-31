/**
 * How often an ability can be used and how long it lasts, read from its description. The descriptions are the only
 * place that says so.
 */

const PERIOD = "(encounter|day|24[- ]hours?(?: period)?)";
const COUNTS = {once: 1, twice: 2, "one time": 1, "two times": 2, "three times": 3};
const COUNTED = new RegExp(`\\b(once|twice|one time|two times|three times) (?:per|each|every|in an?|in a single|during an?|during a single) ${PERIOD}\\b`, "gi");
const FORMULA = new RegExp(`\\b(?:a number of|multiple) times (?:per|each|every|during an?) ${PERIOD}\\b(.{0,80})`, "i");
const OPTIONS = /\beach (?:of|if) the following (?:actions|abilities)\b/i;
/** The limit is about a target, or about something else than the ability itself. */
const NOT_ITSELF = /(?:target|creature|opponent|enemy|ally|allies|character|individual|person|second winds?)(?: \w+)? (?:a total of |only |more than |no more than )*$/i;
const NOT_THE_USE = /^ (?:per|to remove)\b/i;

const periodOf = text => text.toLowerCase() === "encounter" ? "encounter" : "day";

export function plainText(html) {
    return `${html ?? ""}`.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
}

/** @return {{ability?: string, half?: boolean}|null} what the number of uses depends on */
function formulaOf(text) {
    const ability = /equal to (?:your|the \w+'s|their|his or her) (strength|dexterity|constitution|intelligence|wisdom|charisma) (?:modifier|bonus)/i.exec(text);
    return ability ? {ability: ability[1].slice(0, 3).toLowerCase()} : null;
}

/**
 * @return {{per: "encounter"|"day", max: number|null, formula: object|null}|null}
 *     `max` is null when it depends on something, and `formula` says on what if that is known
 */
export function limitOf(html) {
    const text = plainText(html);
    for (const match of text.matchAll(COUNTED)) {
        const end = match.index + match[0].length;
        if (NOT_ITSELF.test(text.slice(Math.max(0, match.index - 60), match.index)) || NOT_THE_USE.test(text.slice(end))) continue;
        return {per: periodOf(match[2]), max: COUNTS[match[1].toLowerCase()], formula: null};
    }
    const formula = FORMULA.exec(text);
    return formula ? {per: periodOf(formula[1]), max: null, formula: formulaOf(formula[2])} : null;
}

/** @return {{name: string, text: string}[]} the actions of an ability that can each be used on their own */
export function optionsOf(html) {
    const start = `${html ?? ""}`.search(OPTIONS);
    if (start < 0) return [];
    const list = /<ul\b[^>]*>(.*?)<\/ul>/is.exec(html.slice(start));
    if (!list) return [];
    return [...list[1].matchAll(/<li\b[^>]*>(.*?)<\/li>/gis)].map(([, item]) => {
        const name = /^\s*<(?:strong|b)>(.*?)<\/(?:strong|b)>/is.exec(item);
        if (name) return {name: plainText(name[1]).replace(/\s*:$/, ""), text: plainText(item.slice(name[0].length)).replace(/^:\s*/, "")};
        const text = plainText(item);
        const words = text.split(" ");
        return {name: words.length > 9 ? `${words.slice(0, 9).join(" ").replace(/[,;:.]$/, "")}…` : text.replace(/\.$/, ""), text};
    });
}

/**
 * @return {{ending: string}|{rounds: number, ability: string}|null} how long the ability lasts: an ending as in
 *     effect-ending.mjs, or rounds with an ability modifier to add. `self` is false when it is about somebody else.
 */
export function lastingOf(html) {
    const text = plainText(html);
    const rounds = /\blasts? for a number of rounds equal to (\d+) ?\+ ?(?:your|the \w+'s) (strength|dexterity|constitution|intelligence|wisdom|charisma) (?:modifier|bonus)/i.exec(text);
    if (rounds) return {rounds: Number(rounds[1]), ability: rounds[2].slice(0, 3).toLowerCase(), self: true};
    const encounter = /\b(?:until|for|through|throughout|lasts?)\b[^.;]{0,25}?\b(?:the (?:end|remainder|rest|duration|conclusion) of (?:the|an|a the|this|that) encounter|the encounter ends|the entire encounter)\b/i.exec(text);
    const turn = /\buntil the (start|beginning|end) of (?:your|its|his or her|their|the target's|the enemy's|that \w+'s) next turn\b/i.exec(text);
    const first = encounter && (!turn || encounter.index < turn.index) ? encounter : turn;
    if (!first) return null;
    const from = text.lastIndexOf(". ", first.index) + 1;
    const to = text.indexOf(".", first.index);
    const sentence = text.slice(from, to < 0 ? undefined : to);
    return {
        ending: first === encounter ? "encounter" : (turn[1].toLowerCase() === "end" ? "nextTurnEnd" : "nextTurnStart"),
        self: !/\b(?:targets?|enem(?:y|ies)|opponents?|all(?:y|ies)|creatures?|vehicles?|foes?)\b/i.test(sentence)
    };
}
