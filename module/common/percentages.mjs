/**
 * Values like "-25%" change a total by a share of it; the rest are added as they are.
 * @param {Array<string|number>} values
 * @param {function(number): number} [round] Saga Edition rounds down unless a rule says otherwise
 * @returns {{flat: Array<string|number>, applyPercentages: function(number): number}}
 */
export function splitPercentages(values, round = Math.floor) {
    const isPercentage = value => /^[+-]?\d+(\.\d+)?%$/.test(`${value}`.trim());
    const percent = values.filter(isPercentage).reduce((sum, value) => sum + parseFloat(value), 0);
    return {
        flat: values.filter(value => !isPercentage(value)),
        applyPercentages: total => percent && typeof total === "number" ? round(total * (100 + percent) / 100) : total
    };
}
