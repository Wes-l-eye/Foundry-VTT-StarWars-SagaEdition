import {SOUNDS} from "./heard.mjs";

/** Plays the sounds of attacks for this player only. They are ours and need no other module. */

const fileOf = name => `systems/sagaedition/sound/${name}.ogg`;

export const soundIsOn = () => game.settings.get("sagaedition", "attackSounds") && game.settings.get("sagaedition", "attackSoundVolume") > 0;

export function registerSounds() {
    game.settings.register("sagaedition", "attackSounds", {
        name: "Sounds of attacks and Force powers",
        hint: "Played when they are used on the map. Only for you.",
        scope: "client", config: true, default: true, type: Boolean
    });
    game.settings.register("sagaedition", "attackSoundVolume", {
        name: "Volume of attack sounds",
        hint: "Foundry's own volume for the interface counts as well.",
        scope: "client", config: true, default: 50, type: Number, range: {min: 0, max: 100, step: 5},
        onChange: value => {
            if (value) listen([{name: "blaster", at: 0}]);
        }
    });
    // Loaded ahead, so that the first shot isn't late.
    Hooks.once("ready", async () => {
        if (!soundIsOn()) return;
        for (const name of SOUNDS) await foundry.audio.AudioHelper.preloadSound(fileOf(name)).catch(() => null);
    });
}

/** @param sounds {{name: string, at: number, volume: number}[]} */
export function listen(sounds) {
    // Before the first click a browser plays nothing, and would play it all at once later.
    if (!soundIsOn() || game.audio.locked) return;
    const loudness = foundry.audio.AudioHelper.inputToVolume(game.settings.get("sagaedition", "attackSoundVolume") / 100);
    for (const {name, at, volume = 1} of sounds) {
        game.audio.play(fileOf(name), {context: game.audio.interface, volume: loudness * volume, delay: at / 1000})
            .catch(error => console.error("SWSE | could not play a sound", error));
    }
}
