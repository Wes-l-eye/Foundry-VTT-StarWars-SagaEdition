import {placesAround} from "./party-rules.mjs";

const {DialogV2} = foundry.applications.api;
const warn = text => ui.notifications.warn(text);

const partyTokens = (party, scene) => scene.tokens.filter(token => token.actorId === party.id);
const memberTokens = (party, scene) => scene.tokens.filter(token => party.system.members.includes(token.actorId));

/** Whether the party travels as one token on the scene the user is looking at. */
export const isGathered = party => !!canvas?.scene && partyTokens(party, canvas.scene).length > 0;

const placeOf = ({x, y, elevation, level}) => ({x, y, elevation, level});

/** Replace the members' tokens on this scene with one token for the whole party. */
export async function gatherParty(party) {
    const scene = canvas.scene;
    if (!game.user.isGM || !scene) return;
    const tokens = memberTokens(party, scene);
    if (!tokens.length) return warn(`No members of ${party.name} are on this scene.`);
    const fighting = tokens.filter(token => token.inCombat);
    if (fighting.length) {
        const names = game.i18n.getListFormatter({type: "conjunction"}).format(fighting.map(t => foundry.utils.escapeHTML(t.name)));
        const sure = await DialogV2.confirm({
            window: {title: "Gather the party"}, rejectClose: false,
            content: `<p>This takes ${names} out of the fight in the combat tracker. Gather the party anyway?</p>`
        });
        if (!sure) return;
    }
    const travelling = tokens.map(token => ({id: token.actorId, token: token.toObject()}));
    const before = party._source.system.gathered.filter(entry => !travelling.some(t => t.id === entry.id));
    await party.update({"system.gathered": [...before, ...travelling]});
    if (!isGathered(party)) {
        // Stand where the member closest to the middle of the group is, which is sure to be a sensible place.
        const middle = {x: average(tokens.map(t => t.x)), y: average(tokens.map(t => t.y))};
        const distance = t => Math.hypot(t.x - middle.x, t.y - middle.y);
        const anchor = tokens.reduce((best, token) => distance(token) < distance(best) ? token : best);
        const data = (await party.getTokenDocument({}, {parent: scene})).toObject();
        delete data._id;
        // The party sees as well as its best member, and carries that member's light.
        const eyes = tokens.reduce((best, token) => reach(token.sight) > reach(best.sight) ? token : best);
        const lamp = tokens.reduce((best, token) => lightOf(token) > lightOf(best) ? token : best);
        await scene.createEmbeddedDocuments("Token", [{
            ...data, ...placeOf(anchor), name: party.name, actorLink: true,
            sight: {...eyes.toObject().sight, enabled: true}, light: lamp.toObject().light
        }]);
    }
    await scene.deleteEmbeddedDocuments("Token", tokens.map(token => token.id));
}

const average = numbers => numbers.reduce((sum, n) => sum + n, 0) / numbers.length;
const reach = sight => sight.enabled ? sight.range ?? Infinity : -1;
const lightOf = token => Math.max(token.light.dim, token.light.bright);

/** Put the members back on the map around the party's token, and take that token away. */
export async function releaseParty(party) {
    const scene = canvas.scene;
    if (!game.user.isGM || !scene) return;
    const [token] = partyTokens(party, scene);
    if (!token) return warn(`${party.name} has no token on this scene.`);
    const present = new Set(scene.tokens.map(t => t.actorId));
    const members = party.members.filter(member => !present.has(member.id));
    const remembered = new Map(party._source.system.gathered.map(entry => [entry.id, entry.token]));
    const places = findPlaces(token, members.length);
    if (places.length < members.length) return warn(`There is no room for everybody around ${token.name}. Move it to a more open place first.`);
    const created = [];
    for (const [index, member] of members.entries()) {
        const data = foundry.utils.deepClone(remembered.get(member.id)) ?? (await member.getTokenDocument({}, {parent: scene})).toObject();
        delete data._id;
        // Where it has been on the previous map means nothing here.
        delete data._movementHistory;
        delete data._regions;
        created.push({...data, ...placeOf(token), ...places[index]});
    }
    await scene.createEmbeddedDocuments("Token", created);
    await scene.deleteEmbeddedDocuments("Token", partyTokens(party, scene).map(t => t.id));
    await party.update({"system.gathered": []});
}

/** Open grid spaces around the party's token, starting with its own. */
function findPlaces(token, count) {
    const scene = token.parent;
    const grid = scene.grid;
    const {sceneX, sceneY, sceneWidth, sceneHeight} = scene.dimensions;
    const inScene = ({x, y}) => x > sceneX && y > sceneY && x < sceneX + sceneWidth && y < sceneY + sceneHeight;
    const size = grid.size;
    const middle = {x: token.x + size / 2, y: token.y + size / 2};
    const start = grid.isGridless ? middle : grid.getCenterPoint(middle);
    const steps = grid.isGridless
        ? point => [-1, 0, 1].flatMap(i => [-1, 0, 1].map(j => ({x: point.x + i * size, y: point.y + j * size})))
        : point => grid.getAdjacentOffsets(grid.getOffset(point)).map(offset => grid.getCenterPoint(offset));
    const walls = CONFIG.Canvas.polygonBackends.move;
    const open = (from, to) => !walls.testCollision({...from, elevation: token.elevation}, {...to, elevation: token.elevation},
        {type: "move", mode: "any"});
    const others = scene.tokens.filter(t => t.id !== token.id && t.level === token.level);
    const taken = ({x, y}) => others.some(t => x > t.x && y > t.y && x < t.x + t.width * grid.sizeX && y < t.y + t.height * grid.sizeY);
    return placesAround({
        start, count,
        keyOf: ({x, y}) => `${Math.round(x)},${Math.round(y)}`,
        neighbours: from => steps(from).filter(to => inScene(to) && open(from, to)),
        isFree: point => !taken(point)
    }).map(({x, y}) => grid.isGridless ? {x: x - size / 2, y: y - size / 2} : (({x, y}) => ({x, y}))(grid.getTopLeftPoint({x, y})));
}
