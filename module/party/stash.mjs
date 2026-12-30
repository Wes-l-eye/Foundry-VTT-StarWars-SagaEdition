import {GEAR_TYPES, isSameItem, splitCredits} from "./party-rules.mjs";

const {DialogV2} = foundry.applications.api;
const escape = text => foundry.utils.escapeHTML(`${text}`);
const refuse = reason => {
    ui.notifications.warn(reason);
    return null;
};

/** Upgrades that old versions of the system stored as separate items next to the one they are attached to. */
const attachedTo = item => (item.system.items ?? []).map(entry => item.parent?.items.get(entry?._id ?? entry)).filter(i => !!i);

/** @return {Promise<number|null>} how many to move, or null when the window was closed */
async function askQuantity(item, target) {
    const most = item.system.quantity;
    if (!(most > 1)) return 1;
    return DialogV2.prompt({
        window: {title: `Move ${item.name}`},
        content: `<div class="form-group"><label>How many go to ${escape(target.name)}?</label>
            <div class="form-fields"><input type="number" name="quantity" value="${most}" min="1" max="${most}" step="1" autofocus></div></div>`,
        ok: {
            label: "Move",
            callback: (event, button) => Math.min(Math.max(Math.floor(Number(button.form.elements.quantity.value)) || 1, 1), most)
        },
        rejectClose: false
    });
}

/**
 * Hand an item from one actor to another. It arrives unequipped and otherwise unchanged, with its upgrades and the
 * ammunition that is in it.
 * @param {SWSEItem} item
 * @param {SWSEActor} target
 * @param {{quantity?: number}} [options]  how many; asks when there are several
 * @return {Promise<SWSEItem|null>}
 */
export async function transferItem(item, target, {quantity} = {}) {
    const source = item?.parent;
    if (!source || !target || source.uuid === target.uuid) return null;
    if (!GEAR_TYPES.includes(item.type)) return refuse(`${item.name} is not gear, so it can't be handed over.`);
    if (!source.isOwner) return refuse(`You can't take things from ${source.name}.`);
    if (!target.isOwner) return refuse(`You can't give things to ${target.name}.`);
    quantity ??= await askQuantity(item, target);
    if (!quantity) return null;
    // The item may have been changed or taken by somebody else while the question was open.
    item = source.items.get(item.id);
    if (!item) return refuse("That item is no longer there.");
    const all = quantity >= (item.system.quantity || 1);
    const attached = attachedTo(item);

    const data = item.toObject();
    data.system.quantity = all ? item.system.quantity : quantity;
    data.system.equipped = null;
    const pile = attached.length ? null : target.items.find(other => isSameItem(other.toObject(), data));
    let moved;
    // First add, then take away: should anything go wrong in between, nothing is lost.
    if (pile) {
        moved = await pile.update({"system.quantity": (pile.system.quantity || 1) + quantity});
    } else {
        delete data._id;
        if (attached.length) {
            const copies = await target.createEmbeddedDocuments("Item", attached.map(i => {
                const {_id, ...copy} = i.toObject();
                return copy;
            }));
            data.system.items = copies.map(copy => copy.id);
        }
        [moved] = await target.createEmbeddedDocuments("Item", [data]);
    }
    if (!moved) return null;
    if (all) await source.deleteEmbeddedDocuments("Item", [item.id, ...attached.map(i => i.id)]);
    else await item.update({"system.quantity": item.system.quantity - quantity});
    return moved;
}

/** Put a copy of a compendium or sidebar item in the stash. */
export async function addToStash(party, item) {
    if (!GEAR_TYPES.includes(item.type)) return refuse(`${item.name} is not gear, so it can't go in the stash.`);
    const {_id, folder, sort, ownership, ...data} = item.toObject();
    const pile = party.items.find(other => isSameItem(other.toObject(), data));
    if (pile) return pile.update({"system.quantity": (pile.system.quantity || 1) + (item.system.quantity || 1)});
    return (await party.createEmbeddedDocuments("Item", [data]))[0];
}

/** Move credits between a member and the stash. */
export async function moveCredits(party, {give}) {
    const members = party.members.filter(member => member.isOwner);
    if (!members.length) return refuse("None of your characters are in this party.");
    const mine = game.user.character;
    const options = members.map(m => `<option value="${m.id}" ${m === mine ? "selected" : ""}>${escape(m.name)} (${m.credits})</option>`).join("");
    const answer = await DialogV2.prompt({
        window: {title: give ? "Put credits in the stash" : "Take credits from the stash"},
        content: `<p>The stash holds ${party.system.credits} credits.</p>
            <div class="form-group"><label>${give ? "From" : "To"}</label><div class="form-fields"><select name="member">${options}</select></div></div>
            <div class="form-group"><label>Credits</label><div class="form-fields"><input type="number" name="amount" min="1" step="1" autofocus></div></div>`,
        ok: {
            label: give ? "Put in" : "Take out",
            callback: (event, button) => ({
                member: button.form.elements.member.value, amount: Math.floor(Number(button.form.elements.amount.value)) || 0
            })
        },
        rejectClose: false
    });
    if (!answer || answer.amount <= 0) return null;
    const member = members.find(m => m.id === answer.member);
    const from = give ? member.credits : party.system.credits;
    if (answer.amount > from) return refuse(`${give ? member.name : "The stash"} only has ${from} credits.`);
    const change = give ? answer.amount : -answer.amount;
    await party.update({"system.credits": party.system.credits + change});
    await member.update({"system.credits": member.credits - change});
    await say(party, `${member.name} ${give ? "puts" : "takes"} ${answer.amount} credits ${give ? "in" : "from"} the stash.`);
    return answer;
}

/** Hand out the credits in equal shares. What can't be shared equally stays in the stash. */
export async function shareCredits(party) {
    if (!game.user.isGM) return refuse("Only the GM can split the credits, because that changes everybody's sheet.");
    const members = party.members;
    const {each, rest} = splitCredits(party.system.credits, members.length);
    if (!each) return refuse("There are not enough credits to share.");
    const names = game.i18n.getListFormatter({type: "conjunction"}).format(members.map(m => escape(m.name)));
    const sure = await DialogV2.confirm({
        window: {title: "Split the credits"},
        content: `<p>${names} each get <b>${each}</b> credits.${rest ? ` Left in the stash: ${rest}.` : ""}</p>`,
        rejectClose: false
    });
    if (!sure) return null;
    await party.update({"system.credits": rest});
    for (const member of members) await member.update({"system.credits": member.credits + each});
    await say(party, `Everybody gets ${each} credits from the stash.`);
    return {each, rest};
}

const say = (party, text) => ChatMessage.implementation.create({
    speaker: {alias: party.name}, content: `<p>${escape(text)}</p>`
});
