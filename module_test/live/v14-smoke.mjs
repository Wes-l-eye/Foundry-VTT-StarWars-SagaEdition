/**
 * SWSE Foundry v14 live smoke test.
 *
 * Run as a GM in a world that uses the SWSE system, with any scene active, from the browser console (F12):
 *
 *     const smoke = await import("/systems/sagaedition/module_test/live/v14-smoke.mjs");
 *     const results = await smoke.runSmoke();
 *
 * It creates a temporary actor, item, effects and token (all named "zz SWSE v14 smoke ..."), checks them, deletes
 * them again, and prints a table of results. It also records every console warning and error raised while it
 * runs, so deprecation warnings from SWSE code show up in the report. Nothing it creates is left in the world,
 * unless the run is interrupted (then delete anything named "zz SWSE v14 smoke").
 *
 * Interactive checks (placing an area template with the mouse, dragging items between sheets) are not covered here;
 * see V14_TESTING.md.
 */

const PREFIX = "zz SWSE v14 smoke";
const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function runSmoke({keep = false} = {}) {
    const results = [];
    const created = [];
    const logs = [];
    const record = (name, pass, detail = "") => {
        results.push({check: name, result: pass ? "PASS" : "FAIL", detail: `${detail}`});
    };
    const check = async (name, fn) => {
        try {
            const out = await fn();
            if (out === true || out === undefined) record(name, true);
            else if (out === false) record(name, false);
            else record(name, !!out.pass, out.detail ?? "");
        } catch (err) {
            record(name, false, `threw: ${err?.message ?? err}`);
            console.error(`SWSE smoke | ${name}`, err);
        }
    };

    // Capture warnings and errors raised during the run.
    const originalWarn = console.warn;
    const originalError = console.error;
    console.warn = (...args) => { logs.push({level: "warn", text: args.map(a => a?.message ?? `${a}`).join(" ")}); originalWarn(...args); };
    console.error = (...args) => { logs.push({level: "error", text: args.map(a => a?.message ?? `${a}`).join(" ")}); originalError(...args); };

    const {getInheritableAttribute} = await import("/systems/sagaedition/module/attribute-helper.mjs");
    const {selectActorsByTemplates} = await import("/systems/sagaedition/module/actor/attack/attack.mjs");
    const {default: SWSETemplate} = await import("/systems/sagaedition/module/template/SWSETemplate.mjs");

    try {
        // ---- Environment ------------------------------------------------------------------------------------
        await check("Foundry is v14", () => ({pass: game.release.generation >= 14, detail: game.version}));
        await check("SWSE system loaded", () => ({pass: game.system.id === "sagaedition", detail: game.system.version}));
        await check("Running as GM", () => ({pass: game.user.isGM, detail: game.user.name}));

        // ---- Actor and sheet --------------------------------------------------------------------------------
        const ActorCls = getDocumentClass("Actor");
        const actor = await ActorCls.create({name: `${PREFIX} actor`, type: "character"});
        created.push(actor);
        await check("Create a character actor", () => !!actor?.id);

        await check("Actor sheet renders (ApplicationV2)", async () => {
            const sheet = actor.sheet;
            await sheet.render({force: true});
            await sleep(500);
            const ok = sheet.rendered && !!sheet.element?.querySelector(".swse-sheet-content");
            const isV2 = sheet instanceof foundry.applications.api.ApplicationV2;
            await sheet.close();
            return {pass: ok && isV2, detail: sheet.constructor.name};
        });

        // ---- Active Effect storage (v14 moved changes to system.changes) ------------------------------------
        const [legacyEffect] = await actor.createEmbeddedDocuments("ActiveEffect", [{
            name: `${PREFIX} legacy-shaped effect`,
            img: "icons/svg/aura.svg",
            disabled: false,
            changes: [{key: "swseSmokeKey", value: "5", mode: 2}]
        }]);
        await check("Effect with old-style changes is created", () => !!legacyEffect?.id);
        await check("Changes are stored on system.changes with a string type", () => {
            const stored = legacyEffect._source.system?.changes ?? [];
            return {pass: stored.length === 1 && stored[0].type === "add", detail: JSON.stringify(stored)};
        });
        await check("swseChanges gives numeric mode and string value", () => {
            const c = legacyEffect.swseChanges[0];
            return {pass: c?.mode === 2 && c?.value === "5", detail: JSON.stringify(c)};
        });

        const [overrideEffect] = await actor.createEmbeddedDocuments("ActiveEffect", [{
            name: `${PREFIX} override effect`,
            img: "icons/svg/aura.svg",
            disabled: false,
            changes: [{key: "swseSmokeKey", value: "2", mode: 5}]
        }]);
        await check("OVERRIDE change keeps its mode (ADD 5 then OVERRIDE 2 = 2)", () => {
            const total = getInheritableAttribute({entity: [legacyEffect, overrideEffect], attributeKey: "swseSmokeKey", reduce: "SUM"});
            return {pass: `${total}` === "2", detail: `got ${total}`};
        });

        const [transferEffect] = await actor.createEmbeddedDocuments("ActiveEffect", [{
            name: `${PREFIX} transfer effect`,
            img: "icons/svg/aura.svg",
            changes: [{key: "transfer", value: "true", mode: 2}]
        }]);
        await check("A 'transfer' change still reads as true (v14 stores it as a boolean)", () =>
            ({pass: transferEffect.transfer === true, detail: JSON.stringify(transferEffect._source.system?.changes)}));

        // ---- Condition track (status effect with a change) ---------------------------------------------------
        await check("Condition track: set to -2 and read back", async () => {
            await actor.setGroupedEffect("condition", "-2");
            await sleep(300);
            const value = `${actor.condition}`;
            return {pass: value === "-2", detail: `condition=${value}`};
        });
        await check("Condition track: clear back to 0", async () => {
            await actor.clearGroupedEffect("condition");
            await sleep(300);
            return {pass: `${actor.condition}` === "0", detail: `condition=${actor.condition}`};
        });

        // ---- Active Effect sheet -----------------------------------------------------------------------------
        await check("Effect sheet renders with its change rows", async () => {
            const sheet = legacyEffect.sheet;
            await sheet.render({force: true});
            await sleep(500);
            const rows = sheet.element?.querySelectorAll(".effect-change").length ?? 0;
            const typeSelect = sheet.element?.querySelector('select[name="system.changes.0.type"]');
            await sheet.close();
            return {pass: rows === 1 && !!typeSelect, detail: `rows=${rows}, typeSelect=${!!typeSelect}`};
        });
        await check("Effect sheet saves a change edit to system.changes", async () => {
            const sheet = legacyEffect.sheet;
            await sheet.render({force: true});
            await sleep(500);
            const input = sheet.element.querySelector('input[name="system.changes.0.value"]');
            const select = sheet.element.querySelector('select[name="system.changes.0.type"]');
            input.value = "7";
            select.value = "upgrade";
            await sheet.submit();
            await sleep(300);
            await sheet.close();
            const stored = legacyEffect._source.system.changes[0];
            return {pass: `${stored.value}` === "7" && stored.type === "upgrade", detail: JSON.stringify(stored)};
        });
        await check("Effect sheet change controls add a row", async () => {
            const sheet = overrideEffect.sheet;
            await sheet.render({force: true});
            await sleep(500);
            sheet.element.querySelector('[data-action="change-control"][data-action-type="add"]')?.click();
            await sleep(500);
            await sheet.close();
            const stored = overrideEffect._source.system.changes;
            return {pass: stored.length === 2 && stored.every(c => typeof c.type === "string"), detail: JSON.stringify(stored)};
        });

        // ---- Item sheet ----------------------------------------------------------------------------------------
        const ItemCls = getDocumentClass("Item");
        const item = await ItemCls.create({name: `${PREFIX} trait`, type: "trait"});
        created.push(item);
        await check("Item sheet renders with a description editor", async () => {
            const sheet = item.sheet;
            await sheet.render({force: true});
            await sleep(500);
            const editor = sheet.element?.querySelector('prose-mirror[name="system.description"]');
            await sheet.close();
            return {pass: !!editor, detail: sheet.constructor.name};
        });

        // ---- Area template hit-testing (Regions) -------------------------------------------------------------
        if (canvas?.ready && canvas.scene) {
            const TokenCls = getDocumentClass("Token");
            const tokenData = (await actor.getTokenDocument({x: canvas.grid.size * 5, y: canvas.grid.size * 5})).toObject();
            tokenData.name = `${PREFIX} token`;
            const [token] = await canvas.scene.createEmbeddedDocuments("Token", [tokenData]);
            created.push(token);

            await check("Area template data builds for circle, cone and square", () => {
                const shapes = ["circle", "cone", "rect"].map(shape =>
                    SWSETemplate.fromAttack({name: "Smoke", template: {shape, size: 2}})[0]?.shapes?.[0]?.type);
                return {pass: shapes.join() === "circle,cone,rectangle", detail: shapes.join()};
            });
            await check("Region template finds the token inside it", () => {
                const data = SWSETemplate.fromAttack({name: "Smoke", template: {shape: "circle", size: 2}})[0];
                const center = token.object?.center ?? {x: token.x + canvas.grid.size / 2, y: token.y + canvas.grid.size / 2};
                data.shapes[0].x = center.x;
                data.shapes[0].y = center.y;
                const RegionCls = getDocumentClass("Region");
                const region = new RegionCls(data, {parent: canvas.scene});
                const found = selectActorsByTemplates([region]);
                const hit = found[0]?.actors?.some(a => a?.id === actor.id || a?.name === actor.name);
                return {pass: !!hit, detail: `${found[0]?.actors?.length ?? 0} actor(s) found`};
            });
            await check("Region template misses a token outside it", () => {
                const data = SWSETemplate.fromAttack({name: "Smoke", template: {shape: "circle", size: 1}})[0];
                data.shapes[0].x = token.x + canvas.grid.size * 20;
                data.shapes[0].y = token.y + canvas.grid.size * 20;
                const RegionCls = getDocumentClass("Region");
                const region = new RegionCls(data, {parent: canvas.scene});
                const found = selectActorsByTemplates([region]);
                return {pass: (found[0]?.actors ?? []).every(a => a?.id !== actor.id), detail: `${found[0]?.actors?.length ?? 0} actor(s) found`};
            });
            await check("Interactive placement API is available", () =>
                typeof canvas.regions?.placeRegion === "function");
        } else {
            record("Region template checks", false, "no active scene with a ready canvas; activate a scene and rerun");
        }

        // ---- Chat ---------------------------------------------------------------------------------------------
        await check("Chat card posts without errors", async () => {
            const {toChat} = await import("/systems/sagaedition/module/common/util.mjs");
            const before = game.messages.size;
            const msg = await toChat(`${PREFIX} chat`, actor, "Smoke");
            if (msg) created.push(msg);
            return {pass: game.messages.size > before, detail: msg?.id ?? "no message"};
        });
    } finally {
        console.warn = originalWarn;
        console.error = originalError;
        if (!keep) {
            for (const doc of created.reverse()) {
                try { if (doc?.id && !doc._deleted) await doc.delete(); } catch (e) { /* already gone */ }
            }
        }
    }

    const relevant = logs.filter(l => /swse|deprecat|compatib|changes|rollMode|ActiveEffect/i.test(l.text));
    for (const l of relevant) results.push({check: `console ${l.level}`, result: l.level === "error" ? "FAIL" : "WARN", detail: l.text.slice(0, 300)});

    const passed = results.filter(r => r.result === "PASS").length;
    const failed = results.filter(r => r.result === "FAIL").length;
    console.table(results);
    ui.notifications?.info(`SWSE v14 smoke: ${passed} passed, ${failed} failed, ${relevant.length} console messages`);
    return results;
}
