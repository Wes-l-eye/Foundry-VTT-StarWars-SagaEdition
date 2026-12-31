/**
 * Values like "-25%", or "*0.75" as older items have it, change a total by a share of it; the rest are added as they are.
 * @param {Array<string|number>} values
 * @param {function(number): number} [round] Saga Edition rounds down unless a rule says otherwise
 * @returns {{flat: Array<string|number>, applyPercentages: function(number): number}}
 */
export function splitPercentages(values, round = Math.floor) {
    const percentageOf = value => {
        const text = `${value}`.trim();
        if (/^[+-]?\d+(\.\d+)?%$/.test(text)) return parseFloat(text);
        if (/^\*\d*\.\d+$/.test(text)) return Math.round((parseFloat(text.slice(1)) - 1) * 100);
        return null;
    };
    const percent = values.reduce((sum, value) => sum + (percentageOf(value) ?? 0), 0);
    return {
        flat: values.filter(value => percentageOf(value) === null),
        applyPercentages: total => percent && typeof total === "number" ? round(total * (100 + percent) / 100) : total
    };
}
