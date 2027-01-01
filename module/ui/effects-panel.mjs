import {endingOf} from "../active-effect/effect-ending.mjs";
import {backAgain, usedOf} from "../ability-use/ability-use.mjs";
import {returnSecondWind} from "../actor/second-wind.mjs";
import {SECOND_WIND_ICON} from "../common/painted-icons.mjs";

/**
 * The effects on the selected character, as icons next to the sidebar. Right-click takes one away. The condition track
 * counts as one effect: a click moves it one step down and a right-click one step up. Abilities that have been used,
 * and Second Wind, come last and dimmed, until they can be used again.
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

/** Second Wind keeps its own count, so it is shown without being an effect. */
function usedSecondWind(actor) {
    const max = Number(actor?.secondWind?.perDay) || 0;
    const spent = actor?.system.toggles?.secondWinds ?? {};
    const used = Array.from({length: max}, (_, i) => i).filter(i => spent[i]);
    if (!used.length) return null;
    return {
        id: "secondWind", name: "Second Wind", img: SECOND_WIND_ICON, description: "",
        flags: {sagaedition: {abilityUsed: {per: "day", max, count: used.length, options: []}}},
        giveBack: () => returnSecondWind(actor, used.at(-1))
    };
}

/** The number on the icon of an ability that can be used more than once. */
const badge = used => used.max === null ? `${used.count}×` : (used.max > 1 ? `${used.count}/${used.max}` : "");

async function draw() {
    let panel = document.getElementById("swse-effects-panel");
    const actor = game.settings.get("sagaedition", "showEffectsPanel") ? shownActor() : null;
    const effects = actor?.effects.filter(e => !e.disabled && !e.duration?.expired) ?? [];
    effects.sort((a, b) => !!usedOf(a) - !!usedOf(b));
    const wind = effects.length || actor ? usedSecondWind(actor) : null;
    if (wind) effects.push(wind);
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
        const used = usedOf(effect);
        const name = game.i18n.localize(effect.name);
        const button = document.createElement("button");
        button.type = "button";
        button.className = `effect-icon${condition ? " condition" : ""}${used ? " used" : ""}`;
        button.dataset.effectId = effect.id;
        button.setAttribute("aria-label", used ? `${name} (used)` : name);
        const image = document.createElement("img");
        image.src = effect.img || "icons/svg/aura.svg";
        image.alt = "";
        button.append(image);
        if (used && badge(used)) {
            const count = document.createElement("span");
            count.className = "effect-count";
            count.textContent = badge(used);
            button.append(count);
        }
        const tip = document.createElement("div");
        const title = document.createElement("strong");
        title.textContent = used ? `${name} (used${badge(used) ? ` ${badge(used)}` : ""})` : name;
        tip.append(title);
        if (effect.description) {
            const text = document.createElement("div");
            text.innerHTML = await foundry.applications.ux.TextEditor.implementation.enrichHTML(effect.description, {relativeTo: actor});
            tip.append(text);
        }
        const hints = used ? [used.options?.length ? `Used: ${used.options.join(", ")}` : "", backAgain(used.per), "Right-click to make it ready again."]
            : [timeLeft(effect), condition ? "Click: one step down. Right-click: one step up." : "Right-click to remove."];
        for (const line of hints) {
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
        button.addEventListener("click", () => {
            if (condition) step(1);
            else if (used) actor.items.get(used.item)?.sheet.render(true);
            else effect.sheet.render(true);
        });
        button.addEventListener("contextmenu", event => {
            event.preventDefault();
            event.stopPropagation();
            game.tooltip.deactivate();
            if (condition) step(-1);
            else if (effect.giveBack) effect.giveBack();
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
