import {endingOf} from "../active-effect/effect-ending.mjs";

/**
 * The effects on the selected character, as icons next to the sidebar. Right-click takes one away. The condition track
 * counts as one effect: a click moves it one step down and a right-click one step up.
 */

const TRACK = ["0", "-1", "-2", "-5", "-10", "OUT"];

function shownActor() {
    const controlled = canvas?.tokens?.controlled ?? [];
    const actor = controlled.length === 1 ? controlled[0].actor : (controlled.length ? null : game.user.character);
    return actor?.isOwner ? actor : null;
}

const isCondition = effect => [...(effect.statuses ?? [])].some(s => s.startsWith("condition"));

/** @return {string} how much time is left, or "" when the effect has no end */
function timeLeft(effect) {
    const ending = endingOf(effect._source.duration);
    if (ending === "never") return "";
    if (ending !== "custom") return `${game.i18n.localize("SWSE.Effect.Ends")}: ${game.i18n.localize(`SWSE.Effect.Ending.${ending}`)}`;
    const label = effect.duration?.label;
    return label && !/^(none|∞|—|-)?$/i.test(`${label}`.trim()) ? `${label}` : "";
}

async function draw() {
    let panel = document.getElementById("swse-effects-panel");
    const actor = game.settings.get("swse", "showEffectsPanel") ? shownActor() : null;
    const effects = actor?.effects.filter(e => !e.disabled && !e.duration?.expired) ?? [];
    if (!effects.length) {
        panel?.remove();
        return;
    }
    if (!panel) {
        panel = document.createElement("div");
        panel.id = "swse-effects-panel";
        document.getElementById("ui-right-column-1")?.prepend(panel);
    }
    const icons = await Promise.all(effects.map(async effect => {
        const condition = isCondition(effect);
        const name = game.i18n.localize(effect.name);
        const button = document.createElement("button");
        button.type = "button";
        button.className = condition ? "effect-icon condition" : "effect-icon";
        button.dataset.effectId = effect.id;
        button.setAttribute("aria-label", name);
        const image = document.createElement("img");
        image.src = effect.img || "icons/svg/aura.svg";
        image.alt = "";
        button.append(image);
        const tip = document.createElement("div");
        const title = document.createElement("strong");
        title.textContent = name;
        tip.append(title);
        if (effect.description) {
            const text = document.createElement("div");
            text.innerHTML = await foundry.applications.ux.TextEditor.implementation.enrichHTML(effect.description, {relativeTo: actor});
            tip.append(text);
        }
        for (const line of [timeLeft(effect), condition ? "Click: one step down. Right-click: one step up." : "Right-click to remove."]) {
            if (!line) continue;
            const p = document.createElement("div");
            p.className = "effect-hint";
            p.textContent = line;
            tip.append(p);
        }
        button.dataset.tooltipHtml = tip.innerHTML;
        button.dataset.tooltipDirection = "LEFT";
        button.dataset.tooltipClass = "swse-effect-tooltip";

        const step = change => {
            const index = Math.clamp(TRACK.indexOf(`${actor.condition}`) + change, 0, TRACK.length - 1);
            actor.condition = TRACK[index];
        };
        button.addEventListener("click", () => condition ? step(1) : effect.sheet.render(true));
        button.addEventListener("contextmenu", event => {
            event.preventDefault();
            event.stopPropagation();
            game.tooltip.deactivate();
            if (condition) step(-1);
            else actor.effects.get(effect.id)?.delete();
        });
        return button;
    }));
    panel.replaceChildren(...icons);
}

export function registerEffectsPanel() {
    let latest = 0;
    // Drawing waits for descriptions, so only the last request of a burst is drawn.
    const refresh = foundry.utils.debounce(async () => {
        const mine = ++latest;
        if (game.ready && mine === latest) await draw();
    }, 50);
    for (const hook of ["ready", "canvasReady", "controlToken", "deleteToken", "createActiveEffect", "updateActiveEffect",
        "deleteActiveEffect", "updateActor", "updateUser", "updateWorldTime"]) {
        Hooks.on(hook, () => refresh());
    }
    return refresh;
}
