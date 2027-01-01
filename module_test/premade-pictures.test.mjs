import test from "node:test";
import assert from "node:assert/strict";
import {readdirSync, readFileSync, statSync} from "node:fs";

const list = folder => readdirSync(new URL(`../icon/premade/${folder}/`, import.meta.url)).sort();

test("every premade picture has a portrait and a token", () => {
    assert.ok(list("portrait").length > 200);
    assert.deepEqual(list("portrait"), list("token"));
});

test("premade pictures are WebP files of a sensible size", () => {
    for (const folder of ["portrait", "token"]) for (const name of list(folder)) {
        const file = new URL(`../icon/premade/${folder}/${name}`, import.meta.url);
        assert.match(name, /^[a-z0-9-]+\.webp$/);
        assert.equal(readFileSync(file).subarray(8, 12).toString(), "WEBP", name);
        assert.ok(statSync(file).size < 200_000, name);
    }
});

test("only premade pictures are cropped on the sheet", () => {
    const css = readFileSync(new URL("../css/swse.css", import.meta.url), "utf8");
    assert.match(css, /\.sidebar-portrait\[src\*="swse\/icon\/premade\/"\] \{[^}]*object-fit: cover/);
    assert.match(css, /\.sidebar-portrait \{[^}]*object-fit: contain/);
});
