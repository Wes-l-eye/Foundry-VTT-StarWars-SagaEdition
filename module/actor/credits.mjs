import {toNumber} from "../common/util.mjs";
import {getInheritableAttribute} from "../attribute-helper.mjs";

const {DialogV2} = foundry.applications.api;

export function addSubCredits(type, actor) {
    DialogV2.wait({
        window: {title: type === 'add' ? "Add Credits" : "Subtract Credits"},
        content: `<label>Credits
                         <input type="number" value="0" id="credits" data-action="${type === 'add' ? "add" : "sub"}" name="credits"></label>`,
        buttons: [
            {
                action: "submit",
                label: type === 'add' ? "Add" : "Subtract",
                default: true,
                callback: (event, button, dialog) => {
                    const input = dialog.element.querySelector("#credits");
                    const modifier = input.value;
                    const action = input.dataset.action;
                    actor.credits = action === 'add'
                        ? actor.credits + toNumber(modifier)
                        : actor.credits - toNumber(modifier);
                }
            },
            {action: "cancel", label: "Cancel"}
        ]
    });
}

export function transferCredits(actor) {
    const options = actor.items
        .filter(item => getInheritableAttribute({entity: item, attributeKey: "credit"}).length > 0)
        .map(item => `<option data-credits="${getInheritableAttribute({
            entity: item, attributeKey: "credit", reduce: "FIRST"
        })}" value="${item.id}">${item.name}</option>`);

    const content = `<div class="flex flex-row">
                     <div><label>Your Credits: <div>${actor.credits}</div></label></div>
                     <div><label>Credits <input type="number" value="0" id="credits" name="credits"></label></div>
                     <div><select>${options}</select><label>Credits:<div class="item-credits">0</div></label></div>
                 </div>`;

    DialogV2.wait({
        window: {title: "Transfer Credits"},
        content,
        buttons: [
            {
                action: "submit",
                label: "Confirm",
                default: true,
                callback: (event, button, dialog) => {
                    const input = dialog.element.querySelector("#credits");
                    const select = dialog.element.querySelector("select");
                    const modifier = input.value;
                    const item = actor.items.get(select.value);
                    const attr = Object.values(item.system.changes).find(a => a.key === 'credit');
                    item.setAttribute("credit", toNumber(attr.value) + toNumber(modifier));
                    actor.credits = actor.credits - toNumber(modifier);
                }
            },
            {action: "cancel", label: "Cancel"}
        ],
        render: (event, dialog) => {
            const select = dialog.element.querySelector("select");
            const itemCredit = dialog.element.querySelector(".item-credits");
            const updateCredit = (selectEl) => {
                const opt = selectEl.options[selectEl.selectedIndex];
                itemCredit.textContent = opt?.dataset.credits ?? "0";
            };
            select.addEventListener("change", ev => updateCredit(ev.currentTarget));
            updateCredit(select);
        }
    });
}
