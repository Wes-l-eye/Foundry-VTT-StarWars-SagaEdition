// Unit tests for the Foundry v14 Active Effect change compatibility layer.
import test from 'node:test';
import {expect} from 'chai';
import {ACTIVE_EFFECT_MODES} from '../module/common/constants.mjs';
import {
    getChangeMode,
    getChangeType,
    getEffectChanges,
    normalizeChange,
    prepareEffectCreateData,
    serializeChangeValue,
    toEffectChanges
} from '../module/active-effect/effect-changes.mjs';
import {appendSourceMeta} from '../module/attribute-helper.mjs';

test('v14 change types map to SWSE numeric modes', () => {
    expect(getChangeMode({type: "add"})).to.equal(ACTIVE_EFFECT_MODES.ADD);
    expect(getChangeMode({type: "override"})).to.equal(ACTIVE_EFFECT_MODES.OVERRIDE);
    expect(getChangeMode({type: "upgrade"})).to.equal(ACTIVE_EFFECT_MODES.UPGRADE);
    expect(getChangeMode({type: "downgrade"})).to.equal(ACTIVE_EFFECT_MODES.DOWNGRADE);
    expect(getChangeMode({type: "multiply"})).to.equal(ACTIVE_EFFECT_MODES.MULTIPLY);
    expect(getChangeMode({type: "custom"})).to.equal(ACTIVE_EFFECT_MODES.CUSTOM);
    // v14 migrates unknown numeric modes to `custom.<mode>`; SWSE uses mode 6 for its "X" join.
    expect(getChangeMode({type: "custom.6"})).to.equal(6);
});

test('v13 numeric modes are kept, and a missing mode means ADD', () => {
    expect(getChangeMode({mode: 5})).to.equal(5);
    expect(getChangeMode({mode: "4"})).to.equal(4);
    expect(getChangeMode({})).to.equal(ACTIVE_EFFECT_MODES.ADD);
    expect(getChangeMode({type: "subtract"})).to.equal(ACTIVE_EFFECT_MODES.ADD);
});

test('getChangeMode never touches a mode getter (the v14 deprecation shim)', () => {
    const change = {type: "override"};
    Object.defineProperty(change, "mode", {get() { throw new Error("shim read"); }});
    expect(getChangeMode(change)).to.equal(ACTIVE_EFFECT_MODES.OVERRIDE);
});

test('modes map back to v14 types', () => {
    expect(getChangeType({mode: ACTIVE_EFFECT_MODES.ADD})).to.equal("add");
    expect(getChangeType({mode: ACTIVE_EFFECT_MODES.OVERRIDE})).to.equal("override");
    expect(getChangeType({mode: 6})).to.equal("custom.6");
    expect(getChangeType({type: "upgrade", mode: 2})).to.equal("upgrade");
});

test('deserialized v14 values are restored to the v13 string form', () => {
    expect(serializeChangeValue(10)).to.equal("10");
    expect(serializeChangeValue(-1)).to.equal("-1");
    expect(serializeChangeValue(true)).to.equal("true");
    expect(serializeChangeValue("1d6")).to.equal("1d6");
    expect(serializeChangeValue([1, 2])).to.equal("[1,2]");
    expect(serializeChangeValue(null)).to.equal(null);
});

test('normalizeChange gives the engine a numeric mode and string value', () => {
    const change = normalizeChange({key: "transfer", value: true, type: "add", phase: "initial", priority: null});
    expect(change).to.include({key: "transfer", value: "true", mode: ACTIVE_EFFECT_MODES.ADD, phase: "initial"});
});

test('getEffectChanges reads system.changes, then plain data', () => {
    const v14Effect = {system: {changes: [{key: "condition", value: -2, type: "add"}]}};
    expect(getEffectChanges(v14Effect)).to.deep.equal([{key: "condition", value: "-2", type: "add", mode: 2}]);

    const statusConfig = {id: "condition-2", changes: [{key: "condition", value: "-2"}]};
    expect(getEffectChanges(statusConfig)[0]).to.include({key: "condition", value: "-2", mode: 2});

    expect(getEffectChanges({})).to.deep.equal([]);
    expect(getEffectChanges(null)).to.deep.equal([]);
});

test('getEffectChanges does not read a deprecated changes getter', () => {
    const effect = {system: {changes: [{key: "a", value: "1", type: "add"}]}};
    Object.defineProperty(effect, "changes", {get() { throw new Error("deprecated getter read"); }});
    expect(getEffectChanges(effect)).to.have.length(1);
});

test('toEffectChanges writes v14 change data', () => {
    expect(toEffectChanges([
        {key: "reflexDefenseBonus", value: "2", mode: ACTIVE_EFFECT_MODES.ADD},
        {key: "size", value: "Large", mode: ACTIVE_EFFECT_MODES.OVERRIDE, priority: 3},
        {key: "noMode", value: 4}
    ])).to.deep.equal([
        {key: "reflexDefenseBonus", value: "2", type: "add", priority: null},
        {key: "size", value: "Large", type: "override", priority: 3},
        {key: "noMode", value: "4", type: "add", priority: null}
    ]);
    // Object-keyed changes (old form data) are accepted too.
    expect(toEffectChanges({0: {key: "a", value: "1"}})).to.have.length(1);
});

test('prepareEffectCreateData moves changes to system.changes and does not mutate its input', () => {
    const template = Object.freeze({
        name: "New Level", icon: "icons/svg/item-bag.svg", changes: Object.freeze([{key: "hp", value: "6", mode: 2}]),
        flags: {sagaedition: {isLevel: true}}
    });
    const data = prepareEffectCreateData(template);
    expect(data.changes).to.equal(undefined);
    expect(data.icon).to.equal(undefined);
    expect(data.img).to.equal("icons/svg/item-bag.svg");
    expect(data.system.changes).to.deep.equal([{key: "hp", value: "6", type: "add", priority: null}]);
    expect(template.changes[0].mode).to.equal(2);
    expect(prepareEffectCreateData({label: "Mode"}).name).to.equal("Mode");
});

test('appendSourceMeta derives a numeric mode for typed changes', () => {
    const resolved = appendSourceMeta({key: "x", value: "5", type: "override"}, "id", "src", "desc");
    expect(resolved.mode).to.equal(ACTIVE_EFFECT_MODES.OVERRIDE);
    const legacy = appendSourceMeta({key: "x", value: "5", mode: 3}, "id", "src", "desc");
    expect(legacy.mode).to.equal(3);
});
