/**
 * Split what was typed in the compendium browser into its filters ("-type:feat") and the text to look for. A negative
 * number such as "-5" is text.
 * @param {string} typed
 * @return {{filters: string[], text: string}}
 */
export function splitSearch(typed) {
    const filters = [];
    const text = [];
    for (const term of typed.split(" ")) (/^-(?!\d)/.test(term) ? filters : text).push(term);
    return {filters, text: text.join(" ").trim()};
}

/**
 * Prerequisites are stored as "Base Attack Bonus 5", but books and players write "+5". A signed number therefore also
 * finds the same whole number without its plus: "+1" finds 1, not 10 or 11.
 * @param {string} text the text to look for
 * @return {RegExp}
 */
export function prerequisiteQuery(text) {
    const pattern = text.split(/(\+\d+)/).map((part, index) =>
        index % 2 ? `(?<!\\d)\\+?${part.slice(1)}(?!\\d)` : part.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")).join("");
    return new RegExp(pattern, "i");
}
