/**
 * Area-of-effect attack "templates" for SWSE.
 *
 * Foundry v14 merged MeasuredTemplate (document, placeable, and layer) into the Region document and
 * deprecated all of it (removal in v16). This module is the v14-native replacement: it builds Region
 * shape data from an attack's template config. The interactive placement and hit-testing are handled
 * by the core `canvas.regions.placeRegion(...)` API and ephemeral `RegionDocument.testPoint(...)`
 * (see Attack.placeTemplate / selectActorsByTemplates), so no MeasuredTemplate APIs are touched and
 * nothing is persisted to the scene.
 */
export default class SWSETemplate {
    /** Default cone aperture (degrees) — matches Foundry's classic MeasuredTemplate default. */
    static CONE_ANGLE = 53.13;

    /**
     * Build v14 Region creation data for each template an attack projects.
     * @param {Attack} attack
     * @returns {object[]} one Region data object per template (empty if the attack has no shape)
     */
    static fromAttack(attack) {
        const target = attack.template ?? {};
        if (!target.shape) return [];

        // SWSE template `size` is in grid distance units; Region shape radii/dimensions are in pixels.
        const distancePixels = canvas.dimensions.distancePixels;
        const size = (Number(target.size) || 0) * distancePixels;

        let shape;
        switch (target.shape) {
            case "cone":
                shape = {type: "cone", x: 0, y: 0, radius: size, angle: this.CONE_ANGLE, rotation: 0,
                    curvature: "round", gridBased: false};
                break;
            case "rect":
                shape = {type: "rectangle", x: 0, y: 0, width: size, height: size, rotation: 0, gridBased: false};
                break;
            case "circle":
            default:
                shape = {type: "circle", x: 0, y: 0, radius: size, gridBased: false};
                break;
        }

        const data = {
            name: `${attack.name ?? "Attack"} Template`,
            color: game.user.color,
            // -Infinity..+Infinity elevation so token elevation never excludes a target.
            elevation: {bottom: null, top: null},
            visibility: CONST.REGION_VISIBILITY.ALWAYS,
            shapes: [shape],
            flags: {
                sagaedition: {
                    cleanUp: target.cleanUp ?? false,
                    disableRotation: target.disableRotation ?? false,
                    snapPoint: target.snapPoint ?? "center"
                }
            }
        };

        return Array.fromRange(target.count || 1).map(() => foundry.utils.deepClone(data));
    }
}
