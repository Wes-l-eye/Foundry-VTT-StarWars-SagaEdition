import {limitedAbilities, useAbility} from "../ability-use/ability-use.mjs";
import {COMBAT_ACTIONS, prepareVehicleStations, VEHICLE_ACTIONS, prepareSidebar, prepareStrikes} from "./sheet-data.mjs";
import {rollWeaponDamage} from "./attack/strike.mjs";
import {
    attackOptions,
    filterItemsByTypes,
    getCleanListFromCSV,
    getParentByHTMLClass,
    linkEffects,
    numericOverrideOptions,
    onCollapseToggle,
    toChat,
    unique
} from "../common/util.mjs";
import {characterActorTypes, vehicleActorTypes, ACTIVE_EFFECT_MODES} from "../common/constants.mjs";
import {addSubCredits, transferCredits} from "./credits.mjs";
import {SWSECompendiumDirectory} from "../compendium/compendium-directory.mjs";
import {changeRowsToArray, onChangeControl, onEffectControl, onSpanTextInput, onToggle} from "../common/listeners.mjs";
import {getDefaultDataByType} from "../common/classDefaults.mjs";
import {CompendiumWeb} from "../compendium/compendium-web.mjs";
import SWSEActor from "./actor.mjs";
import {getInheritableAttribute} from "../attribute-helper.mjs";
import {onAmmunition} from "../item/ammunition/ammunitionDelegate.mjs";
import {makeAttack} from "./attack/attackDelegate.mjs";
import {defend} from "./attack/attack-options.mjs";
import {catchSecondWind} from "./second-wind.mjs";
import {itemFromDrag} from "../party/party-sheet.mjs";
import {transferItem} from "../party/stash.mjs";
import {Attack} from "./attack/attack.mjs";
import {isInCombat, rollCheck, rollForcePower} from "../roll/check.mjs";
import {toNumber} from "../common/util.mjs";
import {enrichForSheet} from "../common/enrich.mjs";
import {changeModeChoices, effectChangesUpdate, getEffectChanges} from "../active-effect/effect-changes.mjs";


function getRollFromDataSet(dataset) {
    if (dataset.roll) return dataset.roll;
    if (dataset.key) return this.actor.resolvedVariables.get(dataset.key);
    if (dataset.variable) return this.actor.resolvedVariables.get(dataset.variable);
}

function getLabelFromDataSet(dataset) {
    if (dataset.label) return dataset.label;
    if (dataset.key) return this.actor.resolvedLabels.get(dataset.key);
    if (dataset.variable) return this.actor.resolvedLabels.get(dataset.variable);
}

function getNotesFromDataSet(dataset) {
    let notes;
    if (dataset.notes) notes = dataset.notes;
    else if (dataset.key) notes = this.actor.resolvedNotes.get(dataset.key);
    else if (dataset.variable) notes = this.actor.resolvedNotes.get(dataset.variable);
    if (notes) {
        if (!Array.isArray(notes)) notes = [notes];
        return notes;
    }
    return [];
}


/** Use up one of an item. */
async function takeOne(item) {
    if (item.system.quantity > 1) await item.decreaseQuantity(1);
    else await item.delete();
}

export class SWSEActorSheet extends foundry.applications.api.HandlebarsApplicationMixin(foundry.applications.sheets.ActorSheetV2) {

    constructor(options = {}) {
        super(options);
        this._pendingUpdates = {};
        this._activeTabGroups = { primary: "summary" };
    }

    static DEFAULT_OPTIONS = {
        // The panels are dark whatever the interface theme is, so the text on them has to be light.
        classes: ["swse", "sheet", "actor", "themed", "theme-dark"],
        position: { width: 1000, height: 900 },
        window: { resizable: true },
        form: {
            submitOnChange: true,
            closeOnSubmit: false
        }
    };

    // One part per actor type template; _configureRenderOptions selects the right one.
    static PARTS = {
        character: { template: "systems/sagaedition/templates/actor/actor-sheet.hbs" },
        vehicle:   { template: "systems/sagaedition/templates/actor/vehicle-sheet.hbs" },
        computer:  { template: "systems/sagaedition/templates/actor/computer-sheet.hbs" },
    };

    /** @override */
    _processFormData(event, form, formData) {
        const data = super._processFormData(event, form, formData);
        changeRowsToArray(data, this.actor);
        return data;
    }

    /** @override */
    _configureRenderOptions(options) {
        super._configureRenderOptions(options);
        const type = this.actor?.type;
        if (type === "vehicle" || type === "npc-vehicle") {
            options.parts = ["vehicle"];
        } else if (type === "computer") {
            options.parts = ["computer"];
        } else {
            options.parts = ["character"];
        }
    }

    /* -------------------------------------------- */

    /** @override */
    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        const actor = this.actor;
        const systemDerived = actor.system;

        context.actor = actor;
        context.system = systemDerived;
        if (actor.type === "computer") {
            // A computer is only a page of content: it has no abilities, health, shields or skills to prepare.
            context.cssClass = this.isEditable ? "editable" : "locked";
            context.editable = this.isEditable;
            context.enriched = {content: await enrichForSheet(actor._source.system?.content, actor)};
            return context;
        }
        context.flags = actor.flags;
        context.abilities = systemDerived.abilities;
        context.health = systemDerived.health;
        context.shields = systemDerived.shields;
        context.settings = systemDerived.settings;
        context.cssClass = this.isEditable ? "editable" : "locked";
        context.editable = this.isEditable;
        context.enriched = {
            description: await enrichForSheet(actor._source.system?.details?.description, actor),
            biography: await enrichForSheet(actor._source.system?.details?.biography, actor)
        };
        context.options = this.options;
        context.modes = changeModeChoices();

        // Grapple and speed
        context.grapple = actor.grapple;
        context.speed = actor.speed;

        // Shield active status
        const shieldEffect = (context.effects ?? []).find(
            e => !!e && !!e.statuses?.find(s => s.startsWith("shield"))
        );
        context.shields.active = !!shieldEffect;

        // Condition track
        context.condition = 0;
        const conditionEffect = (context.effects ?? []).find(
            e => !!e && !!e.statuses?.find(s => s.startsWith("condition"))
        );
        if (conditionEffect) {
            context.condition = getEffectChanges(conditionEffect).find(c => c.key === "condition")?.value ?? 0;
        }

        // Ability labels
        for (const [key, ability] of Object.entries(CONFIG.SWSE.abilities ?? {})) {
            if (context.abilities?.[key]) {
                context.abilities[key].label = ability.label;
                context.abilities[key].abbrev = ability.abbreviation;
            }
        }

        if (["character", "npc"].includes(actor.type)) {
            context.sidebar = prepareSidebar(actor);
            context.strikes = prepareStrikes(actor);
            context.combatActions = COMBAT_ACTIONS;
            context.limitedAbilities = limitedAbilities(actor);
        } else if (vehicleActorTypes.includes(actor.type)) {
            context.sidebar = prepareSidebar(actor);
            context.strikes = prepareStrikes(actor);
            context.combatActions = VEHICLE_ACTIONS;
            context.vehicleStations = prepareVehicleStations(actor);
        }

        return context;
    }

    /* -------------------------------------------- */

    /** @override */
    _onRender(context, options) {
        super._onRender(context, options);
        const html = this.element;

        // Tab navigation
        this._activateTabGroup(html, ".sheet-tabs", ".sheet-body > .tab", "primary");

        html.querySelectorAll(".collapse-toggle")
            .forEach(el => el.addEventListener("click", ev => onCollapseToggle(ev)));

        // Item search: filter list items by name as the user types
        html.querySelectorAll(".item-search").forEach(input => {
            const container = input.closest(".item-container");
            if (!container) return;
            input.addEventListener("input", ev => {
                const query = ev.currentTarget.value.trim().toLowerCase();
                container.querySelectorAll("li.item").forEach(li => {
                    const name = (li.dataset.itemName ?? "").toLowerCase();
                    li.style.display = (!query || name.includes(query)) ? "" : "none";
                });
            });
        });

        if (!this.isEditable) return;

        html.querySelectorAll(".toggle[data-toggle-id]")
            .forEach(el => el.addEventListener("click", onToggle.bind(this)));

        new foundry.applications.ux.ContextMenu(
            html, ".numeric-override", numericOverrideOptions(this.actor), {jQuery: false});
        new foundry.applications.ux.ContextMenu(
            html, "#fullAttack,button.attack", attackOptions(this.actor), {jQuery: false});

        // Span text input handlers
        html.querySelectorAll("span.text-box.item-attribute")
            .forEach(el => el.addEventListener("click", ev =>
                onSpanTextInput.call(this, ev, this._adjustItemAttributeBySpan.bind(this), "text")));
        html.querySelectorAll("span.text-box.direct")
            .forEach(el => el.addEventListener("click", ev =>
                onSpanTextInput.call(this, ev, this._adjustActorPropertyBySpan.bind(this), "text")));
        html.querySelectorAll("span.text-box.item-action")
            .forEach(el => el.addEventListener("click", ev =>
                onSpanTextInput.call(this, ev, this._performItemAction.bind(this), "text")));

        html.querySelectorAll("input.direct")
            .forEach(el => el.addEventListener("click", ev => {
                this._pendingUpdates['data.classesfirst'] = ev.target.value;
            }));

        // Crew controls
        html.querySelectorAll(".crew-control")
            .forEach(el => el.addEventListener("click", this._onCrewControl.bind(this)));

        // Item dragging
        html.querySelectorAll(".draggable").forEach(li => {
            if (li.classList.contains("inventory-header")) return;
            li.setAttribute("draggable", true);
            li.addEventListener("dragstart", ev => this._onDragStart(ev), false);
        });

        html.querySelectorAll("div.attack").forEach(div => {
            div.setAttribute("draggable", true);
            div.addEventListener("dragstart", ev => this._onDragStart(ev), false);
        });

        html.querySelectorAll("button.attack")
            .forEach(div => div.addEventListener("click", ev => this._onMakeAttack(ev), false));
        html.querySelector("#fullAttack")
            ?.addEventListener("click", ev => this._onMakeAttack(ev, Attack.TYPES.FULL_ATTACK));

        html.querySelectorAll(".condition-radio")
            .forEach(el => el.addEventListener("click", this._onConditionChange.bind(this)));
        html.querySelectorAll(".gravity-radio")
            .forEach(el => el.addEventListener("click", this._onGravityChange.bind(this)));

        // Dark side score radios — explicit handler (the v1 character sheet had one;
        // it was never ported). Writes the stored darkside.value (excludes taint).
        html.querySelectorAll(".dark-side-button")
            .forEach(el => el.addEventListener("change", ev => {
                this.actor.safeUpdate({"system.darkside.value": Number(ev.currentTarget.value)});
            }));

        html.querySelector("#selectWeight")?.addEventListener("click", () => this._unavailable());
        html.querySelector("#selectHeight")?.addEventListener("click", () => this._unavailable());

        html.querySelectorAll(".rollAbilities")
            .forEach(el => el.addEventListener("click", async ev =>
                this._selectAttributeScores(ev, this, {}, true)));
        html.querySelectorAll(".assignStandardArray")
            .forEach(el => el.addEventListener("click", async ev =>
                this._selectAttributeScores(ev, this, CONFIG.SWSE.Abilities.standardScorePackage, false)));
        html.querySelectorAll(".assignAttributePoints")
            .forEach(el => el.addEventListener("click", ev =>
                this._assignAttributePoints(ev, this)));
        html.querySelectorAll(".assignManual, .assignSemiManual")
            .forEach(el => el.addEventListener("click", async ev =>
                this._selectAttributesManually(ev, this)));
        html.querySelectorAll(".leveledAttributeBonus")
            .forEach(el => el.addEventListener("click", ev =>
                this._selectAttributeLevelBonuses(ev, this)));

        html.querySelectorAll(".item-create")
            .forEach(el => el.addEventListener("click", this._onItemCreate.bind(this)));
        html.querySelectorAll(".item-delete")
            .forEach(el => el.addEventListener("click", this._onItemDelete.bind(this)));
        html.querySelectorAll(".item-duplicate")
            .forEach(el => el.addEventListener("click", this._onDuplicate.bind(this)));

        html.querySelectorAll(".rollable:not(.force-point-spend)")
            .forEach(el => el.addEventListener("click", this._onRoll.bind(this)));

        // Force Point die: spend one (decrement) and roll it.
        html.querySelectorAll(".force-point-spend")
            .forEach(el => el.addEventListener("click", this._onSpendForcePoint.bind(this)));

        html.querySelectorAll('[data-action="compendium"]')
            .forEach(el => el.addEventListener("click",
                SWSECompendiumDirectory.viewCompendiumItemsByFilter.bind(this)));
        html.querySelectorAll('[data-action="compendium-web"]')
            .forEach(el => el.addEventListener("click", ev => {
                const target = ev.currentTarget;
                let type = target.dataset.type;
                const providerSource = target.dataset.providerSource;
                if (type) type = type.split(",").map(t => t.trim());
                const webFilters = {};
                if (providerSource) webFilters['provider-filter'] = providerSource;
                new CompendiumWeb({types: type, webFilters}).render(true);
            }));

        html.querySelectorAll('[data-action="view"]')
            .forEach(el => el.addEventListener("click", this._onItemEdit.bind(this)));
        html.querySelectorAll('[data-action="delete"]')
            .forEach(el => el.addEventListener("click", this._onItemDelete.bind(this)));
        html.querySelectorAll('[data-action="credit"]')
            .forEach(el => el.addEventListener("click", this._onCredit.bind(this)));
        html.querySelectorAll('[data-action="shield"]')
            .forEach(el => el.addEventListener("click", this._onShield.bind(this)));
        html.querySelectorAll('[data-action="decrease-quantity"]')
            .forEach(el => el.addEventListener("click", this._onDecreaseItemQuantity.bind(this)));
        html.querySelectorAll('[data-action="increase-quantity"]')
            .forEach(el => el.addEventListener("click", this._onIncreaseItemQuantity.bind(this)));
        html.querySelectorAll('[data-action="toggle-use"]')
            .forEach(el => el.addEventListener("click", this._onToggleUse.bind(this)));
        html.querySelectorAll('[data-action="toggle-second-wind"]')
            .forEach(el => el.addEventListener("click", this._onToggleSecondWind.bind(this)));
        html.querySelectorAll('[data-action="toggle-first-aid"]')
            .forEach(el => el.addEventListener("click", this._onToggleSecondWind.bind(this)));
        html.querySelectorAll('[data-action="strike-damage"],[data-action="strike-critical"]')
            .forEach(el => el.addEventListener("click", this._onStrikeDamage.bind(this)));
        html.querySelectorAll('[data-action="create"]')
            .forEach(el => el.addEventListener("click", this._onCreateNewItem.bind(this)));
        html.querySelectorAll('[data-action="quickCreate"]')
            .forEach(el => el.addEventListener("keyup", this._onQuickCreate.bind(this)));
        html.querySelectorAll('[data-action="second-wind"]')
            .forEach(el => el.addEventListener("click", ev => {
                ev.preventDefault();
                return catchSecondWind(this.actor);
            }));
        html.querySelectorAll('[data-action="use-ability"]')
            .forEach(el => el.addEventListener("click", ev => {
                ev.preventDefault();
                ev.stopPropagation();
                return useAbility(this.actor, this.actor.items.get(ev.currentTarget.dataset.itemId));
            }));
        html.querySelectorAll('[data-action="defend"]')
            .forEach(el => el.addEventListener("click", ev => defend(this.actor, ev.currentTarget.dataset.defense)));
        html.querySelectorAll('[data-action="to-chat"]')
            .forEach(el => el.addEventListener("click", this._onToChat.bind(this)));
        html.querySelectorAll('[data-action="change-control"]')
            .forEach(el => el.addEventListener("click", onChangeControl.bind(this)));
        html.querySelectorAll('[data-action="gm-bonus"]')
            .forEach(el => el.addEventListener("click", this._onAddGMBonus.bind(this)));
        html.querySelectorAll('[data-action="age"]')
            .forEach(el => el.addEventListener("click", ev => this._selectAge(ev, this)));
        html.querySelectorAll('[data-action="level-up-bonus"]')
            .forEach(el => el.addEventListener("click", this._onAddLevelUpBonus.bind(this)));
        html.querySelectorAll('[data-action="effect-control"]')
            .forEach(el => el.addEventListener("click", onEffectControl.bind(this)));
        html.querySelectorAll('[data-action="gender"]')
            .forEach(el => el.addEventListener("click", ev => this._selectGender(ev, this)));
        html.querySelectorAll('[data-action="recover"]')
            .forEach(el => el.addEventListener("click", ev => this.recover(ev, this)));
        html.querySelectorAll('[data-action="remove-class-level"]')
            .forEach(el => el.addEventListener("click", ev => this.removeClassLevel(ev, this)));
        html.querySelectorAll('[data-action|="ammunition"]')
            .forEach(el => el.addEventListener("click", onAmmunition.bind(this)));

        // Follower / actor actions
        html.querySelectorAll('[data-action="create-follower"]')
            .forEach(el => el.addEventListener("click", this._onCreateFollower.bind(this)));
        html.querySelectorAll('[data-action="open-actor"]')
            .forEach(el => el.addEventListener("click", this._onOpenActor.bind(this)));
        html.querySelectorAll('[data-action="block"]')
            .forEach(el => el.addEventListener("click", this._onBlockDeflect.bind(this)));
        html.querySelectorAll('[data-action="deflect"]')
            .forEach(el => el.addEventListener("click", this._onBlockDeflect.bind(this)));
        html.querySelectorAll('[data-action="reset-deflection-count"]')
            .forEach(el => el.addEventListener("click", this.resetDeflection.bind(this)));

        // Cleanup prompts
        html.querySelectorAll('[data-action="remove-leaked-level-effects"]')
            .forEach(el => el.addEventListener("click", () => {
                foundry.applications.api.DialogV2.prompt({
                    window: {title: 'Are you sure you want to perform this cleanup?'},
                    content: 'A long lived bug was creating additional copies of level effects.',
                    ok: {
                        callback: () => {
                            const effectIds = this.actor.effects
                                .filter(e => e.flags.sagaedition.isLevel).map(e => e.id);
                            this.actor.deleteEmbeddedDocuments("ActiveEffect", effectIds);
                        }
                    }
                });
            }));
        html.querySelectorAll('[data-action="remove-fire-mode-effects"]')
            .forEach(el => el.addEventListener("click", () => {
                foundry.applications.api.DialogV2.prompt({
                    window: {title: 'Are you sure you want to perform this cleanup?'},
                    content: 'A long lived bug was creating additional copies of Fire Mode effects.',
                    ok: {
                        callback: () => {
                            const effectIds = this.actor.effects
                                .filter(e => e.flags.sagaedition.group === "Fire Mode").map(e => e.id);
                            this.actor.deleteEmbeddedDocuments("ActiveEffect", effectIds);
                        }
                    }
                });
            }));
        html.querySelectorAll('[data-action="item-warning"]')
            .forEach(el => el.addEventListener("click", async ev => {
                const item = ev.currentTarget.dataset.item;
                this.actor.items.get(item)?.resolveWarning(ev);
            }));
    }

    /* -------------------------------------------- */

    _activateTabGroup(root, navSelector, contentSelector, groupKey) {
        const nav = root.querySelector(navSelector);
        if (!nav) return;
        const links = nav.querySelectorAll("[data-tab]");
        const contents = root.querySelectorAll(contentSelector);
        const wanted = this._activeTabGroups[groupKey];
        const initial = [...links].some(l => l.dataset.tab === wanted) ? wanted : links[0]?.dataset.tab;

        const activate = (tabId) => {
            this._activeTabGroups[groupKey] = tabId;
            links.forEach(l => l.classList.toggle("active", l.dataset.tab === tabId));
            contents.forEach(c => c.classList.toggle("active", c.dataset.tab === tabId));
            const title = nav.querySelector(".tab-title");
            if (title) title.textContent = nav.querySelector(`[data-tab="${tabId}"]`)?.dataset.title ?? "";
        };

        links.forEach(link =>
            link.addEventListener("click", ev => activate(ev.currentTarget.dataset.tab)));
        activate(initial);
    }

    /* -------------------------------------------- */
    /*  Event Handlers — Actor Actions               */
    /* -------------------------------------------- */

    async resetDeflection() {
        this.actor.safeUpdate({"system.deflectCount": 0});
    }

    async _onBlockDeflect(event) {
        event.preventDefault();
        event.stopPropagation();
        const dataset = event.currentTarget.dataset;
        const deflectCount = this.actor.system.deflectCount || 0;
        let formula = getRollFromDataSet.call(this, {key: "@UseTheForce"});
        if (deflectCount > 0) formula = `${formula} - ${deflectCount * 5}`;

        const modifiers = [...(this.actor.resolvedModifiers.get("@UseTheForce") ?? [])];
        if (deflectCount > 0) modifiers.push({label: "Earlier blocks and deflections", value: deflectCount * -5});
        const rolled = await rollCheck({
            actor: this.actor, title: dataset.label || "Block or Deflect", subtitle: "Use the Force", formula, modifiers
        });
        if (!rolled) return;
        this.actor.safeUpdate({"system.deflectCount": deflectCount + 1});
    }

    async _onOpenActor(event) {
        event.preventDefault();
        event.stopPropagation();
        const actor = game.actors.get(event.currentTarget.dataset.actorId);
        actor.sheet.render(true);
    }

    async _onCreateFollower(event) {
        event.preventDefault();
        event.stopPropagation();
        const itemId = event.currentTarget.dataset.itemId;
        const sourceItem = this.actor.items.find(item => item._id === itemId);

        const system = {follower: true};
        if (this.actor.system.test) system.test = true;

        const follower = await SWSEActor.create({
            name: this.actor.name + "'s Follower",
            type: "character",
            img: "artwork/character-profile.jpg",
            system
        });

        const provided = getInheritableAttribute({entity: this.actor, attributeKey: "followerProvides"});
        provided.push(...getInheritableAttribute({entity: sourceItem, attributeKey: "followerCreationProvides"}));

        await follower.addProvided(provided);
        let followerTrait = (await follower.addItems({
            returnAdded: true,
            items: [{name: "Follower", type: "trait", system: {changes: [{key: "follower", value: true}]}}]
        }))[0];

        await this.actor.addActorLink(follower, "follower", itemId, {skipReciprocal: true});
        await follower.addActorLink(this.actor, "leader", followerTrait.id, {skipReciprocal: true});
        follower.sheet.render(!event.skipRender);
        return follower;
    }

    _performItemAction(event) {
        const target = event.currentTarget;
        const value = target.value;
        const context = target.dataset.context;
        if (target.dataset.action === "update-level-attribute") {
            this.updateItemEffectAttribute(
                value,
                target.dataset.item,
                parseInt(target.dataset.level),
                target.dataset.attribute,
                context
            );
        }
    }

    updateItemEffectAttribute(value, itemId, level, attributeKey, context = undefined) {
        if (context === "health" && game.settings.get("sagaedition", "enableNotificationsOnHealthChange")) {
            toChat(`${game.user.name} has changed level ${level} health to ${value}`, this.actor);
        }
        const classObject = this.document.items.get(itemId);
        const levelEffect = classObject.level(level);
        const changes = getEffectChanges(levelEffect);
        let change = changes.find(c => c.key === attributeKey);
        if (!change) {
            change = {key: attributeKey, mode: ACTIVE_EFFECT_MODES.ADD, value};
            changes.push(change);
        } else {
            change.value = value;
        }
        levelEffect.safeUpdate(effectChangesUpdate(changes));
        this.render();
    }

    _onToChat(event) {
        event.preventDefault();
        event.stopPropagation();
        const type = event.currentTarget.dataset.actionType;
        let content = "";
        if (type === "defense") {
            const defense = this.actor.system.defense;
            content += `<h3>Defenses</h3>`;
            for (const value of Object.values(defense)) content += this.defenseToTableRow(value);
            content += `<tr><th>Damage Threshold</th><td>${defense.damageThreshold.total}</td></tr>`;
            content += `<tr><th>Damage Reduction</th><td>${defense.damageReduction}</td></tr>`;
            const bonusString = defense.situationalBonuses?.join("") ?? "";
            content = `<table>${content}</table><ol>${bonusString}</ol>`;
        }
        return toChat(content, this.actor);
    }

    _onCreateNewItem(event) {
        const itemType = event.currentTarget.dataset.actionType;
        this.actor.createEmbeddedDocuments('Item', [{
            name: `New ${itemType}`,
            type: itemType,
            data: getDefaultDataByType(itemType)
        }]);
    }

    _onQuickCreate(event) {
        if (!(event.code === "Enter" || event.code === "NumpadEnter")) return;
        event.stopPropagation();
        const el = event.currentTarget;
        const itemType = el.dataset.actionType;
        const defaultData = getDefaultDataByType(itemType);
        this.actor.createEmbeddedDocuments('Item',
            getCleanListFromCSV(el.value).map(name => ({name, type: itemType, data: defaultData})));
    }

    _onCredit(event) {
        const type = event.currentTarget.dataset.actionType;
        if (type === 'add' || type === 'sub') addSubCredits(type, this.actor);
        else if (type === 'transfer') transferCredits(this.actor);
    }

    async _onConditionChange(event) {
        event.stopPropagation();
        this.actor.condition = event.currentTarget.value;
    }

    async _onGravityChange(event) {
        event.stopPropagation();
        this.actor.gravity = event.currentTarget.value;
    }

    async _onShield(event) {
        event.stopPropagation();
        const type = event.currentTarget.dataset.actionType;
        switch (type) {
            case 'plus':  this.actor.changeShields(5);  break;
            case 'minus': this.actor.changeShields(-5); break;
            case 'toggle': {
                const ids = this.actor.effects
                    .filter(e => e.img?.includes("/shield.svg")).map(e => e.id);
                if (ids.length === 0) {
                    const statusEffect = CONFIG.statusEffects.find(e => e.id === "shield");
                    await this.actor.activateStatusEffect(statusEffect);
                } else {
                    await this.actor.deleteEmbeddedDocuments("ActiveEffect", ids);
                }
                break;
            }
        }
    }

    _onDuplicate(event) {
        const li = event.currentTarget.closest(".item");
        const itemToDuplicate = this.actor.items.get(li.dataset.itemId);
        this._onDropItem(event, {item: itemToDuplicate, duplicate: true});
    }

    /** @override */
    _onDragStart(event) {
        let dragData = {};
        const elem = event.currentTarget;

        dragData.variable = elem.dataset.variable;
        dragData.label = elem.dataset.label;
        dragData.uuid = elem.dataset.uuid;
        if (elem.dataset.data) dragData.data = JSON.parse(elem.dataset.data);

        if (elem.dataset.type && !dragData.type) dragData.type = elem.dataset.type;

        if (elem.dataset.attackKey) {
            dragData.attackKeys = [elem.dataset.attackKey];
        } else if (elem.dataset.attackKeys) {
            dragData.attackKeys = elem.dataset.attackKeys;
        }

        dragData.img = elem.dataset.img;
        dragData.itemId = elem.dataset.itemId;
        dragData.providerId = elem.dataset.providerId;
        dragData.actorId = this.actor.id;
        dragData.actorUUID = this.actor.uuid;
        dragData.actorName = this.actor.name;
        dragData.attacks = elem.dataset.attacks ? JSON.parse(unescape(elem.dataset.attacks)) : [];
        if (this.actor.isToken) {
            dragData.sceneId = canvas.scene.id;
            dragData.tokenId = this.actor.token.id;
        }
        if (dragData.attacks.length > 0) dragData.type = 'attack';

        dragData.sourceContainer = getParentByHTMLClass(event, "item-container");
        dragData.draggableId = event.target.id;

        if (elem.dataset.effectId) {
            dragData.effectId = elem.dataset.effectId;
            dragData.effectUuid = elem.dataset.uuid;
            // Foundry's ActiveEffect.fromDropData (used by the core drop handler) requires the
            // standard `uuid` field — without it the drop throws "Either data or a UUID...".
            dragData.uuid = elem.dataset.uuid;
            dragData.type = "ActiveEffect";
        }

        event.dataTransfer.setData("text/plain", JSON.stringify(dragData));
    }

    _onDragOver(ev) {
        ev.preventDefault();
        ev.dataTransfer.dropEffect = "move";
    }

    _onDragEndMovable(ev) {
        ev.preventDefault();
        const data = JSON.parse(ev.dataTransfer.getData("text/plain"));
        if (ev.target.children.length === 0 && ev.target.classList.contains("container")) {
            ev.target.appendChild(document.getElementById(data.draggableId));
        }
    }

    async _selectAge(event, sheet) {
        await foundry.applications.api.DialogV2.prompt(this.buildAgeDialog(sheet));
    }

    async recover(event, sheet) {
        let actions = this.actor.recoveryActions + 1;
        if (actions === this.actor.totalRecoveryActions) {
            actions = 0;
            await this.actor.reduceCondition(-1);
        }
        this.actor.safeUpdate({"system.recoveryActions": actions});
    }

    async _selectGender(event, sheet) {
        await foundry.applications.api.DialogV2.prompt(this.buildGenderDialog(sheet));
    }

    buildAgeDialog(sheet) {
        const age = sheet.actor.system.details.age ? parseInt(sheet.actor.system.details.age) : 0;
        const ageEffects = filterItemsByTypes(sheet.actor.items.values(), ["trait"])
            .map(trait => {
                const prereq = this._prerequisiteHasTypeInStructure(trait.system.prerequisite, 'AGE');
                if (prereq) {
                    return {
                        name: trait.name,
                        low: parseInt(prereq.low),
                        high: prereq.high ? parseInt(prereq.high) : -1,
                        text: prereq.text
                    };
                }
                return undefined;
            }).filter(Boolean);
        ageEffects.sort((a, b) => a.low - b.low);

        let traits = '';
        for (const effect of ageEffects) {
            const current = age >= effect.low && (age <= effect.high || effect.high === -1) ? ' current' : '';
            traits += `<div class="flex-grow ageRange${current}" data-low="${effect.low}" data-high="${effect.high}">${effect.name}: ${effect.text}</div>`;
        }
        if (!traits) traits = `<div>This species has no traits related to age.</div>`;

        return {
            window: {title: "Age Selection"},
            content: `<p>Enter your age. Adults have no modifiers:</p><input class="range" id="age" placeholder="Age" type="number" value="${age}"/><div>${traits}</div>`,
            ok: {
                callback: (event, button, dialog) => {
                    sheet.actor.setAge(dialog.element.querySelector("#age").value);
                }
            },
            render: (event, dialog) => {
                this._moveAgeCursor(dialog.element);
                dialog.element.querySelector("#age")?.addEventListener("input", () => this._moveAgeCursor(dialog.element));
            }
        };
    }

    buildGenderDialog(sheet) {
        const sex = sheet.actor.system.details.sex ?? "";
        const gender = sheet.actor.system.details.gender ?? "";
        const genderEffects = filterItemsByTypes(sheet.actor.items.values(), ["trait"])
            .filter(trait => this._prerequisiteHasTypeInStructure(trait.system.prerequisite, 'GENDER'))
            .map(trait => {
                const prereq = this._prerequisiteHasTypeInStructure(trait.system.prerequisite, 'GENDER');
                return {gender: prereq.text, name: trait.finalName};
            });
        genderEffects.sort((a, b) => a.gender < b.gender ? 1 : -1);

        let traits = '';
        for (const effect of genderEffects) {
            const current = gender.toLowerCase() === effect.gender ? ' current' : '';
            traits += `<div class="flex-grow gender${current}" data-gender="${effect.gender}">${effect.gender}: ${effect.name}</div>`;
        }
        if (!traits) traits = `<div>This species has no traits related to sex.</div>`;

        return {
            window: {title: "Gender Selection"},
            content: `<p>Enter your sex. Optionally enter your gender to display it instead.</p>
<input class="range" id="sex" type="text" placeholder="Sex" value="${sex}">
<input class="range" id="gender" type="text" placeholder="Gender" value="${gender}">
<div>${traits}</div>`,
            ok: {
                callback: (event, button, dialog) => {
                    sheet.actor.setGender(
                        dialog.element.querySelector("#sex").value,
                        dialog.element.querySelector("#gender").value
                    );
                }
            },
            render: (event, dialog) => {
                this._moveGenderCursor(dialog.element);
                dialog.element.querySelector("#sex")?.addEventListener("input", () => this._moveGenderCursor(dialog.element));
            }
        };
    }

    _moveAgeCursor(html) {
        const age = parseInt(html.querySelector("#age")?.value ?? 0);
        html.querySelectorAll(".ageRange").forEach(div => {
            const low = parseInt(div.dataset.low);
            const high = parseInt(div.dataset.high);
            div.classList.remove("cursor");
            if (age >= low && (age <= high || high === -1)) div.classList.add("cursor");
        });
    }

    _moveGenderCursor(html) {
        const gender = (html.querySelector("#sex")?.value ?? "").toLowerCase();
        html.querySelectorAll(".gender").forEach(div => {
            div.classList.remove("cursor");
            if (gender === (div.dataset.gender ?? "").toLowerCase()) div.classList.add("cursor");
        });
    }

    getPointBuyTotal() {
        if (this.actor.isDroid) {
            return game.settings.get("sagaedition", "homebrewAdjustPointBuyDroid") ?? CONFIG.SWSE.Abilities.droidPointBuyTotal;
        }
        return game.settings.get("sagaedition", "homebrewAdjustPointBuy") ?? CONFIG.SWSE.Abilities.defaultPointBuyTotal;
    }

    updateTotal(html) {
        const values = this.getTotal(html);
        html.querySelectorAll(".adjustable-total").forEach(item => (item.innerHTML = values.total));
        html.querySelectorAll(".attribute-total").forEach(item => {
            item.innerHTML = parseInt(values[item.dataset.attribute]) + parseInt(item.dataset.bonus);
        });
    }

    getTotal(html) {
        const abilityCost = CONFIG.SWSE.Abilities.abilityCost;
        const response = {};
        let total = 0;
        html.querySelectorAll(".adjustable-value").forEach(item => {
            total += abilityCost[item.innerHTML];
            response[item.dataset.label] = item.innerHTML;
        });
        response.total = total;
        return response;
    }

    async _onDropActor(event, data) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.actor.isOwner) return false;
        if (!vehicleActorTypes.includes(this.actor.type)) return;

        // v14 ActorSheetV2._onDropDocument passes the resolved Actor document here; older/foreign
        // drop payloads pass {uuid}. Both expose .uuid, so resolve defensively and fall back to the
        // payload itself if it is already an Actor document.
        const actor = (data?.uuid ? fromUuidSync(data.uuid) : null) ?? (data?.documentName === "Actor" ? data : null);
        if (!actor) {
            console.warn("SWSE | crew drop: could not resolve dropped actor", data);
            return;
        }
        if (!characterActorTypes.includes(actor.type)) {
            ui.notifications.warn(`Only characters or NPCs can crew a vehicle (got "${actor.type}").`);
            return;
        }

        const targetItemContainer = getParentByHTMLClass(event, "vehicle-station");
        if (!targetItemContainer) {
            ui.notifications.warn(`Drop the character directly onto a crew station (e.g. the Pilot slot).`);
            return;
        }

        const position = targetItemContainer.dataset.position;
        // dataset values are strings ("0"); crew-slot matching uses strict === against a numeric
        // slot index, so coerce here or the assigned crew never matches its station and renders empty.
        const slot = toNumber(targetItemContainer.dataset.slot);
        if (!position) {
            console.error("no position associated with the activated crew slot");
            return;
        }

        if (position === 'Astromech Droid') {
            if (actor.species.name !== 'Astromech Droid' && actor.species.name !== '2nd-Degree Droid Model') {
                this.onlyAllowsAstromechsDialog();
                return;
            }
        }

        await this.actor.addActorLink(actor, position, slot);
    }

    /**
     * @override
     * Core ActorSheetV2._onDrop only resolves and dispatches *document* drops, discarding SWSE's
     * custom drag payload (actorId/itemId/sourceContainer/modId) that powers moving an already-owned
     * item between equip containers (equip / unequip / install). Handle that in-sheet move here from
     * the raw payload; defer every external drop (new items/actors from compendium or sidebar, vehicle
     * crew) to core, which resolves the document and calls _onDropItem/_onDropActor as before.
     */
    async _onDrop(event) {
        const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
        if (!data || !this.actor.isOwner) return super._onDrop(event);

        // Gear from a party's stash or from the party sheet is handed over as it is, rather than added as new.
        const handed = await itemFromDrag(data);
        const fromParty = handed?.parent?.type === "party";

        // 1) Mod/upgrade dropped onto an item row that accepts modifications (e.g. armor upgrade onto
        //    armor). handleDroppedItem resolves the dropped item, verifies it's a mod, and attaches it;
        //    it returns {success:false} for non-mods so we fall through to the equip-move handling.
        const templateHost = getParentByHTMLClass(event, "acceptsTemplates");
        if (templateHost) {
            const target = this.actor.items.get(templateHost.dataset.itemId);
            // Not silent: a mod whose prerequisites fail should explain why rather than vanish. (Non-mods
            // return {success:false} before any dialog, so this won't pop spurious dialogs on equip moves.)
            const response = await target?.handleDroppedItem(data, {silent: false});
            if (response?.success) {
                // The upgrade is now part of the item it was dropped on.
                if (fromParty) await takeOne(handed);
                return true;
            }
        }
        if (fromParty) {
            await transferItem(handed, this.actor);
            return true;
        }

        // 2) Moving an already-owned item between equip containers (equip / unequip / install).
        if (data.modId || (data.actorId === this.actor.id && data.itemId)) {
            await this.moveExistingItemWithinActor(data, event);
            return true;
        }

        // 3) External drops (new items/actors from compendium or sidebar, vehicle crew) → core.
        return super._onDrop(event);
    }

    async _onDropItem(ev, data) {
        if (ev) ev.preventDefault();
        if (!this.actor.isOwner) return false;

        if (ev) {
            const itemOnSheet = getParentByHTMLClass(ev, "acceptsTemplates");
            if (itemOnSheet) {
                const item = this.actor.items.get(itemOnSheet.dataset.itemId);
                const response = await item.handleDroppedItem(data, {silent: true});
                if (response.success) return true;
            }
        }

        if (data.actorId) {
            if (data.actorId === this.actor.id) {
                await this.moveExistingItemWithinActor(data, ev);
                return true;
            } else {
                const sourceActor = game.actors.find(a => a.id === data.actorId);
                const itemId = data.itemId;
                data = sourceActor.items.contents.find(i => i.id === itemId);
                await sourceActor.removeItem(itemId);
            }
        }

        if (data.modifier) {
            const toks = data.modifier.split(":");
            data[toks[0]] = toks[1];
        }

        return await this.actor.addItems({
            newFromCompendium: true, answers: data.answers, items: [data], returnAdded: true
        });
    }

    async _onDropActiveEffect(event, data) {
        const targetEffect = getParentByHTMLClass(event, "effect");
        if (targetEffect) {
            let droppedItem;
            try {
                droppedItem = JSON.parse(event.dataTransfer.getData("text/plain"));
            } catch (err) {
                console.error(`Parsing error: ${event.dataTransfer.getData("text/plain")}`);
                return false;
            }
            droppedItem.targetEffectUuid = targetEffect.dataset.uuid;
            if (droppedItem.effectUuid && droppedItem.targetEffectUuid) {
                linkEffects.call(this.item, droppedItem.effectUuid, droppedItem.targetEffectUuid);
                return false;
            }
        }

        const effect = await ActiveEffect.implementation.fromDropData(data);
        if (!this.actor.isOwner || !effect) return false;
        if (this.actor.uuid === effect.parent?.uuid) return false;
        return ActiveEffect.create(effect.toObject(), {parent: this.actor});
    }

    _onAddGMBonus(event) {
        this.actor.addItems({items: [{name: "GM Bonus", type: "trait"}]});
    }

    _onAddLevelUpBonus(event) {
        const name = this.actor.isHeroic
            ? "Heroic Ability Score Level Bonus"
            : "Nonheroic Ability Score Level Bonus";
        this.actor.addItems({items: [{name, type: "trait"}]});
    }

    async moveExistingItemWithinActor(data, ev) {
        if (data.modId) {
            const movedItem = this.actor.items.get(data.modId);
            const parentItem = this.actor.items.get(data.itemId);
            await parentItem.revokeOwnership(movedItem);
        } else {
            const targetItemContainer = getParentByHTMLClass(ev, "item-container");
            if (!targetItemContainer) return;

            const containerId = targetItemContainer.dataset.containerId;
            const itemId = data.itemId;
            const item = this.actor.items.get(itemId);

            const equipTypes = ["equipped", "installed"];
            const weaponSystemOnlyTypes = ["pilotInstalled", ...prepareVehicleStations(this.actor).map(s => s.id)];
            const gunnerPositions = this.actor.gunnerPositions || [];
            weaponSystemOnlyTypes.push(
                ...gunnerPositions.filter(e => !!e.id).map(e => e.id).filter(unique));
            const unequipTypes = ["unequipped", "uninstalled"];

            if (unequipTypes.includes(containerId)) {
                await this.actor.unequipItem(itemId, ev);
            } else if (containerId === "new-gunner") {
                if (item.system.subtype?.toLowerCase() !== "weapon systems") {
                    this.onlyAllowsWeaponsDialog();
                    return;
                }
                const types = this.actor.getEquipTypes().filter(e => !!e);
                let equipType;
                for (let i = 0; i <= types.length; i++) {
                    equipType = `gunnerInstalled${i}`;
                    if (!types.includes(equipType)) break;
                }
                await this.actor.equipItem(itemId, equipType, {event: ev, offerOverride: true});
            } else if (equipTypes.includes(containerId)) {
                if (item.system.subtype?.toLowerCase() === "weapon systems") {
                    this.onlyAllowsWeaponsDialog(false);
                } else {
                    await this.actor.equipItem(itemId, containerId, {event: ev});
                }
            } else if (weaponSystemOnlyTypes.includes(containerId)) {
                if (item.system.subtype?.toLowerCase() === "weapon systems") {
                    await this.actor.equipItem(itemId, containerId, {event: ev, offerOverride: true});
                } else {
                    this.onlyAllowsWeaponsDialog();
                }
            } else {
                console.warn(`${containerId} is an unknown equip type`);
            }
        }
    }

    /* -------------------------------------------- */

    _onItemCreate(event) {
        event.preventDefault();
        event.stopPropagation();
        const header = event.currentTarget;
        const type = header.dataset.type;
        const data = foundry.utils.duplicate(header.dataset);
        const itemData = {name: `New ${type.capitalize()}`, type, system: data};
        delete itemData.data?.type;
        return this.actor.createEmbeddedDocuments('Item', [itemData]);
    }

    async _onRoll(event) {
        event.preventDefault();
        event.stopPropagation();
        const element = event.currentTarget;
        const dataset = element.dataset;
        const item = dataset.item || dataset.itemId;
        const level = dataset.level;
        const context = dataset.context;
        const changeKey = dataset.itemAttribute;
        const name = dataset.name;
        const variable = dataset.key || dataset.variable;
        const rawFormula = getRollFromDataSet.call(this, dataset);

        if (!rawFormula) return;
        const label = getLabelFromDataSet.call(this, dataset);
        const notes = getNotesFromDataSet.call(this, dataset);

        if (variable?.toLowerCase().startsWith("@initiative") && isInCombat(this.actor)) {
            await this.actor.rollInitiative({createCombatants: false, rerollInitiative: true});
            return true;
        }

        for (const formula of rawFormula.split(",")) {
            // Skip incomplete formulas (e.g. "1d20 + " when a value is blank) rather than throwing.
            if (!formula?.trim() || !Roll.validate(formula)) continue;

            // A roll that fills in a value on the sheet has no card.
            if (changeKey || name) {
                const roll = await new Roll(formula, this.actor.system).evaluate();
                if (changeKey && item && level) {
                    this.updateItemEffectAttribute(roll.total, item, parseInt(level), changeKey, context);
                } else if (changeKey && item) {
                    this.actor.items.get(item).setAttribute(changeKey, roll.total);
                } else if (name) {
                    const updateCandidate = item ? this.actor.items.get(item) : this.actor;
                    updateCandidate.safeUpdate({[name]: roll.total});
                }
                continue;
            }

            const source = item ? this.actor.items.get(item) : undefined;
            const result = source?.type === "forcePower"
                ? await rollForcePower(this.actor, source)
                : await rollCheck({
                    actor: this.actor, item: source, title: label || "Roll", formula, notes,
                    modifiers: this.actor.resolvedModifiers.get(variable)
                });
            if (!result) return false;
        }
        return true;
    }

    /** Spend a Force Point: roll the Force die to chat, then decrement the pool by one. */
    async _onSpendForcePoint(event) {
        event.preventDefault();
        event.stopPropagation();
        const quantity = this.actor.forcePoints?.quantity ?? 0;
        if (quantity <= 0) {
            ui.notifications.warn(`${this.actor.name} has no Force Points remaining to spend.`);
            return;
        }
        // Roll first (reuses _onRoll's formula + chat logic via the element's dataset); the Force
        // die formula is level-based and independent of the remaining quantity. Then spend one.
        if (await this._onRoll(event)) await this.actor.safeUpdate({"system.forcePoints": quantity - 1});
    }

    async _onCrewControl(event) {
        event.preventDefault();
        event.stopPropagation();
        const a = event.currentTarget;
        if (a.classList.contains("crew-remove")) {
            const actor = fromUuidSync(a.dataset.uuid);
            await this.actor.removeActorLink(actor);
        }
    }

    _onOpenCompendium(event) {
        event.preventDefault();
        event.stopPropagation();
        const target = event.currentTarget.dataset.actionTarget;
        game.packs.filter(p => p.collection.startsWith(target))[0]?.render(true);
    }

    async _onItemDelete(event) {
        event.preventDefault();
        event.stopPropagation();
        const button = event.currentTarget;
        if (button.disabled) return;

        let itemId = button.dataset.itemId;
        if (!itemId) itemId = button.closest(".item")?.dataset.itemId;
        const itemToDelete = this.actor.items.get(itemId);

        if (game.keyboard.downKeys.has("Shift")) {
            await this.actor.removeItem(itemId);
        } else {
            button.disabled = true;
            const title = `Are you sure you want to delete ${itemToDelete.finalName}`;
            await foundry.applications.api.DialogV2.confirm({
                window: {title}, content: title,
                yes: {callback: async () => { await this.actor.removeItem(itemId); button.disabled = false; }},
                no: {callback: () => (button.disabled = false)},
            });
        }
    }

    async removeClassLevel(event, sheet) {
        event.preventDefault();
        event.stopPropagation();
        const button = event.currentTarget;
        if (button.disabled) return;

        const itemId = button.closest(".item")?.dataset.itemId;
        const itemToDelete = this.actor.items.get(itemId);

        if (game.keyboard.downKeys.has("Shift") || game.keyboard.downKeys.has("ShiftLeft")) {
            await this.actor.removeClassLevel(itemId);
        } else {
            button.disabled = true;
            const title = `Are you sure you want to delete ${itemToDelete.finalName}`;
            await foundry.applications.api.DialogV2.confirm({
                window: {title}, content: title,
                yes: {callback: async () => { await this.actor.removeClassLevel(itemId); button.disabled = false; }},
                no: {callback: () => (button.disabled = false)},
            });
        }
    }

    _onItemEdit(event) {
        event.preventDefault();
        event.stopPropagation();
        let itemId = event.currentTarget.dataset.itemId;
        if (!itemId) itemId = event.currentTarget.closest(".item")?.dataset.itemId;
        this.actor.items.get(itemId).sheet.render(true);
    }

    _onDecreaseItemQuantity(event) {
        event.preventDefault();
        event.stopPropagation();
        let itemId = event.currentTarget.dataset.itemId;
        if (!itemId) itemId = event.currentTarget.closest(".item")?.dataset.itemId;
        this.actor.items.get(itemId).decreaseQuantity();
    }

    _onIncreaseItemQuantity(event) {
        event.preventDefault();
        event.stopPropagation();
        let itemId = event.currentTarget.dataset.itemId;
        if (!itemId) itemId = event.currentTarget.closest(".item")?.dataset.itemId;
        this.actor.items.get(itemId).increaseQuantity();
    }

    _onToggleUse(event) {
        event.preventDefault();
        event.stopPropagation();
        const li = event.currentTarget.closest("[data-item-id]");
        this.actor.items.get(li.dataset.itemId).toggleUse(
            event.currentTarget.dataset.name, event.currentTarget.checked);
    }

    _onToggleSecondWind(event) {
        event.preventDefault();
        event.stopPropagation();
        const data = {};
        data[event.currentTarget.dataset.name] = event.currentTarget.checked;
        this.actor.safeUpdate(data);
    }

    /* -------------------------------------------- */
    /*  Ability Score Dialogs                        */
    /* -------------------------------------------- */

    async _selectAttributeScores(event, sheet, scores, canReRoll) {
        if (Object.keys(scores).length === 0) {
            const existing = sheet.actor.getAttributeBases();
            scores = {str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8};
            for (const val of Object.keys(existing)) scores[val] = existing[val];
        }

        const content = await foundry.applications.handlebars.renderTemplate(
            "systems/sagaedition/templates/dialog/roll-and-standard-array.hbs",
            {canReRoll, abilities: CONFIG.SWSE.Abilities.droidSkip, isDroid: sheet.actor.isDroid,
             scores, formula: CONFIG.SWSE.Abilities.defaultAbilityRoll});

        const response = await foundry.applications.api.DialogV2.confirm({
            window: {title: "Assign Ability Scores"}, content,
            yes: {
                callback: (event, button, dialog) => {
                    const resp = {str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8};
                    dialog.element.querySelectorAll(".container").forEach(item => {
                        const ability = item.dataset.ability;
                        if (ability) resp[ability] = item.innerText ? parseInt(item.innerText) : 8;
                    });
                    return resp;
                }
            },
            render: (event, dialog) => {
                const html = dialog.element;
                html.querySelectorAll(".movable").forEach(item => {
                    item.setAttribute("draggable", true);
                    item.addEventListener("dragstart", ev => this._onDragStart(ev), false);
                });
                html.querySelectorAll(".container").forEach(item =>
                    item.addEventListener("drop", ev => this._onDragEndMovable(ev), false));

                if (canReRoll) {
                    html.querySelector("#reRoll")?.addEventListener("click", () => {
                        const rollFormula = CONFIG.SWSE.Abilities.defaultAbilityRoll;
                        html.querySelectorAll(".movable").forEach(async item => {
                            const roll = await new Roll(rollFormula).roll();
                            const parts = [];
                            for (const term of roll.terms) {
                                for (const result of term.results ?? []) {
                                    parts.push(result.discarded ? `(Ignored: ${result.result})` : `${result.result}`);
                                }
                            }
                            item.title = parts.join(", ");
                            item.innerHTML = roll.total;
                        });
                    });
                }
            }
        });
        if (response) sheet.actor.setAttributes(response);
    }

    async _selectAttributesManually(event, sheet) {
        const existing = sheet.actor.attributes;
        const combined = {};
        for (const val of Object.keys(existing)) {
            combined[val] = {val: existing[val].base, skip: existing[val].skip};
        }

        const content = await foundry.applications.handlebars.renderTemplate(
            "systems/sagaedition/templates/dialog/manual-attributes.hbs",
            {availablePoints: sheet.getPointBuyTotal(), abilityCost: CONFIG.SWSE.Abilities.abilityCost,
             abilities: combined, isDroid: sheet.actor.isDroid});

        const response = await foundry.applications.api.DialogV2.confirm({
            window: {title: "Assign Ability Score Points"}, content,
            yes: {
                callback: (event, button, dialog) => {
                    const resp = {};
                    dialog.element.querySelectorAll(".adjustable-value").forEach(item => {
                        resp[item.dataset.label] = item.value;
                    });
                    return resp;
                }
            }
        });
        if (response) sheet.actor.setAttributes(response);
    }

    async _selectAttributeLevelBonuses(event, sheet) {
        const level = event.currentTarget.dataset.level;
        const bonus = sheet.actor.getAttributeLevelBonus(level);
        const combined = {};
        for (const val of Object.keys(CONFIG.SWSE.Abilities.droidSkip)) {
            combined[val] = {val: bonus[val], skip: CONFIG.SWSE.Abilities.droidSkip[val]};
        }

        let availableBonuses = [false];
        if (this.actor.isHeroic) availableBonuses = [false, false];
        for (let i = 0; i < availableBonuses.length - Object.values(bonus).filter(b => b === 1).length; i++) {
            availableBonuses[i] = true;
        }

        const content = await foundry.applications.handlebars.renderTemplate(
            "systems/sagaedition/templates/dialog/level-attribute-bonus.hbs",
            {abilityCost: CONFIG.SWSE.Abilities.abilityCost, abilities: combined,
             isDroid: sheet.actor.isDroid, availableBonuses});

        const response = await foundry.applications.api.DialogV2.confirm({
            window: {title: "Assign Ability Score Points"}, content,
            yes: {
                callback: (event, button, dialog) => {
                    const resp = {};
                    dialog.element.querySelectorAll(".container").forEach(item => {
                        const ability = item.dataset.ability;
                        if (ability) resp[ability] = item.innerText ? parseInt(item.innerText) : null;
                    });
                    return resp;
                }
            },
            render: (event, dialog) => {
                const html = dialog.element;
                html.querySelectorAll(".movable").forEach(item => {
                    item.setAttribute("draggable", true);
                    item.addEventListener("dragstart", ev => this._onDragStart(ev), false);
                });
                html.querySelectorAll(".container").forEach(item =>
                    item.addEventListener("drop", ev => this._onDragEndMovable(ev), false));
            }
        });
        if (response) sheet.actor.setAttributeLevelBonus(level, response);
    }

    async _assignAttributePoints(event, sheet) {
        const existing = sheet.actor.getAttributeBases();
        const bonuses = sheet.actor.getAttributeBonuses();
        const combined = {};
        for (const val of Object.keys(existing)) {
            combined[val] = {val: existing[val], skip: CONFIG.SWSE.Abilities.droidSkip[val], bonus: bonuses[val]};
        }

        const content = await foundry.applications.handlebars.renderTemplate(
            "systems/sagaedition/templates/dialog/point-buy.hbs",
            {availablePoints: sheet.getPointBuyTotal(), abilityCost: CONFIG.SWSE.Abilities.abilityCost,
             abilities: combined, isDroid: sheet.actor.isDroid});

        const response = await foundry.applications.api.DialogV2.confirm({
            window: {title: "Assign Ability Score Points"}, content,
            yes: {
                callback: (event, button, dialog) => {
                    const resp = {};
                    dialog.element.querySelectorAll(".adjustable-value").forEach(item => {
                        resp[item.dataset.label] = parseInt(item.innerHTML);
                    });
                    return resp;
                }
            },
            render: (event, dialog) => {
                const html = dialog.element;
                sheet.updateTotal(html);

                html.querySelectorAll(".adjustable-plus").forEach(el =>
                    el.addEventListener("click", () => {
                        const valueContainer = el.closest(".adjustable").querySelector(".adjustable-value");
                        if (!valueContainer) return;
                        valueContainer.innerHTML = parseInt(valueContainer.innerHTML) + 1;
                        if (parseInt(valueContainer.innerHTML) > 18
                            || sheet.getTotal(html).total > sheet.getPointBuyTotal()) {
                            valueContainer.innerHTML = parseInt(valueContainer.innerHTML) - 1;
                        }
                        sheet.updateTotal(html);
                    }));
                html.querySelectorAll(".adjustable-minus").forEach(el =>
                    el.addEventListener("click", () => {
                        const valueContainer = el.closest(".adjustable").querySelector(".adjustable-value");
                        if (!valueContainer) return;
                        valueContainer.innerHTML = parseInt(valueContainer.innerHTML) - 1;
                        if (parseInt(valueContainer.innerHTML) < 8) {
                            valueContainer.innerHTML = parseInt(valueContainer.innerHTML) + 1;
                        }
                        sheet.updateTotal(html);
                    }));
            }
        });
        if (response) sheet.actor.setAttributes(response);
    }

    /* -------------------------------------------- */

    _unavailable() {
        foundry.applications.api.DialogV2.prompt({
            window: {title: "Sorry this content isn't finished."},
            content: "Sorry, this content isn't finished. If you have an idea of how it should work please let us know."
        });
    }

    _adjustActorPropertyBySpan(event) {
        event.preventDefault();
        event.stopPropagation();
        const el = event.currentTarget;

        this._mouseWheelAdd(event, el);
        const value = el.tagName.toUpperCase() === "INPUT" ? Number(el.value) : Number(el.innerText);
        const name = el.dataset.name || el.getAttribute("name");

        if (name) {
            const updateTarget = el.dataset.item ? this.actor.items.get(el.dataset.item) : this.actor;
            updateTarget.safeUpdate({[name]: value});
        }

        // ApplicationV2 has no _onSubmit: the update above is the write, and the sheet re-renders from it.
    }

    _adjustItemAttributeBySpan(event) {
        event.preventDefault();
        event.stopPropagation();
        const el = event.currentTarget;

        this._mouseWheelAdd(event, el);
        const value = el.tagName.toUpperCase() === "INPUT" ? Number(el.value) : Number(el.innerText);
        const item = el.dataset.item || el.getAttribute("item");
        const itemAttribute = el.dataset.itemAttribute || el.getAttribute("itemAttribute");

        if (item) {
            this.actor.items.get(item).setAttribute(itemAttribute, value);
        }

        // ApplicationV2 has no _onSubmit: the update above is the write, and the sheet re-renders from it.
    }

    _mouseWheelAdd(event, el) {
        const isInput = el.tagName.toUpperCase() === "INPUT";
        if (event instanceof WheelEvent) {
            const value = (isInput ? parseFloat(el.value) : parseFloat(el.innerText)) || 0;
            if (Number.isNaN(value)) return;
            const increase = -Math.sign(event.deltaY);
            const amount = parseFloat(el.dataset.wheelStep) || 1;
            if (isInput) el.value = value + amount * increase;
            else el.innerText = (value + amount * increase).toString();
        }
    }

    async _onMakeAttack(ev, type = Attack.TYPES.SINGLE_ATTACK) {
        if (ev.currentTarget.dataset.attackKeys) {
            const keys = ev.currentTarget.dataset.attackKeys.split(",").map(k => k.trim());
            await makeAttack({actorUUID: this.actor.uuid, type: Attack.TYPES.FULL_ATTACK, attackKeys: [keys]});
        } else {
            await makeAttack({actorUUID: this.actor.uuid, type, attackKeys: [ev.currentTarget.dataset.attackKey]});
        }
    }

    async _onStrikeDamage(event) {
        event.preventDefault();
        const {attackKey, action} = event.currentTarget.dataset;
        const attack = this.actor.attack.attacks.find(a => a.attackKey === attackKey);
        if (attack) await rollWeaponDamage(attack, {critical: action === "strike-critical"});
    }

    _onActivateItem(ev) {}

    onlyAllowsWeaponsDialog(weaponOnly = true) {
        if (this.actor.suppressDialog) return;
        foundry.applications.api.DialogV2.prompt({
            window: {title: weaponOnly ? "Weapon Systems Only" : "Weapon Systems Not Allowed"},
            content: weaponOnly
                ? "This slot only allows weapon systems to be added at this time."
                : "This slot does not allow weapon systems to be added at this time.",
            ok: {label: "Ok"}
        });
    }

    onlyAllowsAstromechsDialog() {
        foundry.applications.api.DialogV2.prompt({
            window: {title: "Astromech Droids Only"},
            content: "This slot only allows Astromech droids and other 2nd-Degree droids to be added at this time.",
            ok: {label: "Ok"}
        });
    }

    defenseToTableRow(value) {
        if (!Object.keys(value).includes('name') || !Object.keys(value).includes('total')) return "";
        const rows = [`<tr><th>${value.name}</th><td>${value.total}</td></tr>`];
        for (const mod of value.defenseModifiers ?? []) rows.push(this.defenseToTableRow(mod));
        return rows.join("");
    }

    _prerequisiteHasTypeInStructure(prereq, type) {
        if (!prereq) return false;
        if (prereq.type === type) return prereq;
        if (prereq.children) {
            for (const child of prereq.children) {
                const found = this._prerequisiteHasTypeInStructure(child, type);
                if (found) return found;
            }
        }
        return false;
    }
}
