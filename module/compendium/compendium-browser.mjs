import {getInheritableAttribute} from "../attribute-helper.mjs";
import {meetsPrerequisites, formatPrerequisites} from "../prerequisite.mjs";
import {prerequisiteQuery, splitSearch} from "./search-query.mjs";
import {SimpleCache} from "../common/simple-cache.mjs";

export const naturalSort = function (arr, propertyKey = "") {
    const collator = new Intl.Collator(game.settings.get("core", "language"), {numeric: true});
    return arr.sort((a, b) => {
        const propA = propertyKey ? foundry.utils.getProperty(a, propertyKey) : a;
        const propB = propertyKey ? foundry.utils.getProperty(b, propertyKey) : b;
        return collator.compare(propA, propB);
    });
};


const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export class SWSECompendiumBrowser extends HandlebarsApplicationMixin(ApplicationV2) {
    constructor(options = {}) {
        super(options);

        this.items = [];
        this.filters = [];
        this.postFilters = [];
        this.activeFilters = {};

        this._data = {
            loaded: false,
            data: {},
            promise: null,
            progress: null,
        };

        this.lazyLoadTreshold = 80;
        this.lazyStart = 80;
        this.lazyIndex = 0;
        this.lazyAdd = 20;
        this.packs = {};
        this.filterQuery = /.*/;

        let split = options.filterString?.split(" ") || [];
        if (options.pack) {
            split.push(("-pack:" + options.pack).replace(/ /g, "_"));
        }
        this.defaultString = split.join(" ");
        this.selectedEntityType = options.type || "Item";

        // The actor that opened this browser (when launched from a character sheet). Drives the
        // per-entry prerequisite eligibility badge so you can see what you qualify for before adding.
        this.browserActor = options.actor;

        this.do_filter(this.defaultString);
        this._savedItems = [];
    }

    static DEFAULT_OPTIONS = {
        classes: ["swse", "app", "compendium-browser"],
        tag: "div",
        window: { resizable: true },
        position: { width: 720, height: window.innerHeight - 60, top: 30, left: 40 },
        // Custom options consumed by the browser (preserved by ApplicationV2's option merge).
        type: undefined,
        pack: undefined,
        filterString: undefined,
        actionModifier: undefined,
    };

    static PARTS = {
        body: { template: "systems/sagaedition/templates/compendium/compendium-browser.hbs" },
    };

    shouldForceRefresh() {
        if (!this._currentCompendiums) this.updateForceRefreshData();
        return false;
    }

    updateForceRefreshData(options = {save: false, refresh: true}) {
        if (options.refresh) {
            this._currentCompendiums = game.packs
                .filter(o => o.documentName === this.entityType && !this.shouldSkip(o))
                .map(o => `${o.metadata.package}.${o.metadata.name}`);
        }
        if (options.save) {
            const forceRefreshData = {};
            foundry.utils.setProperty(forceRefreshData, `diff.${this.type}`, this._currentCompendiums);
            return true;
        }
    }

    async _createInitialElements() {
        let items = [];
        for (let a = 0; items.length < this.lazyLoadTreshold && a < this.items.length; a++) {
            const item = this.items[a];
            if (this._passesFilters(item.item)) {
                item.item.compendiumModifier = this.options.actionModifier;
                items.push(item);
            }
            this.lazyIndex = a + 1;
        }
        for (let item of items) {
            await this._addEntryElement(item);
        }
    }

    /**
     * Compute (and memoize on the entry) whether {@link browserActor} meets this item's
     * prerequisites. Only meaningful for items that declare a prerequisite (feats, talents, …).
     * Memoized per entry object, which is rebuilt on each data load, so it stays fresh.
     * @param {object} item  The inner mapped item ({_id, name, system, …}).
     * @returns {{show: boolean, eligible: boolean, tooltip: string}}
     */
    /** Set of `${type}:${lowercased name}` for every item the opening actor already owns. Built once. */
    get ownedKeys() {
        if (!this._ownedKeys) {
            this._ownedKeys = new Set();
            if (this.browserActor) {
                for (const i of this.browserActor.items) {
                    this._ownedKeys.add(`${i.type}:${(i.name || "").toLowerCase()}`);
                }
            }
        }
        return this._ownedKeys;
    }

    _computeEligibility(item, prerequisiteCache) {
        if (item._eligibility) return item._eligibility;
        const prereq = item.system?.prerequisite;
        // Show the badge for things you "qualify for": anything with a prerequisite, plus feats/talents
        // even when they have none (so a no-prereq feat reads "Qualified" rather than blank). Other types
        // (equipment, etc.) get no badge to avoid clutter.
        const badgeWorthy = !!prereq || ["feat", "talent", "forcePower"].includes(item.type);
        const result = {show: !!this.browserActor && badgeWorthy, eligible: true, owned: false, hasSlot: true, tooltip: "No prerequisites."};
        if (this.browserActor) {
            result.owned = this.ownedKeys.has(`${item.type}:${(item.name || "").toLowerCase()}`);
        }
        if (this.browserActor && prereq) {
            try {
                const res = meetsPrerequisites(this.browserActor, prereq, {isLoad: true, prerequisiteCache});
                result.eligible = !res.doesFail;
                result.tooltip = res.doesFail
                    ? formatPrerequisites(res.failureList, "html")
                    : "You meet the prerequisites.";
            } catch (e) {
                console.warn("SWSE | compendium eligibility check failed for", item.name, e);
                result.show = false;
            }
        }
        // Talents and force powers need an available slot to actually be takeable — meeting the
        // prerequisites isn't enough (e.g. a Jedi qualifies for an Elite Trooper talent's prereqs but
        // has no Elite Trooper talent slot; a force power needs a remaining Force Power slot). Surface
        // that as a distinct "No slot" state.
        if (this.browserActor && (item.type === "talent" || item.type === "forcePower")) {
            result.hasSlot = this._hasItemSlot(item);
            if (result.eligible && !result.hasSlot) {
                result.tooltip = item.type === "forcePower"
                    ? `You meet the prerequisites, but have no Force Power slots remaining.`
                    : `You meet the prerequisites, but have no available talent slot for: ${(item.groupTypes || []).join(", ") || "this talent's tree"}.`;
            }
        }
        item._eligibility = result;
        return result;
    }

    /** True if the opening actor has an unused slot for this item (talent tree slot, or Force Power slot). */
    _hasItemSlot(item) {
        const available = this.browserActor.availableItems || {};
        if (item.type === "forcePower") {
            // Force powers draw from a (usually shared) "Force Powers" pool, or a power-specific category.
            const category = item.system?.activeCategory || "Force Powers";
            return (available[category] || 0) > 0;
        }
        // Talent: needs a slot in one of its provider trees (a matching bonus tree lets any slot apply).
        const possible = item.groupTypes || []; // mapped from system.possibleProviders
        const bonusTrees = getInheritableAttribute({
            entity: this.browserActor, attributeKey: "bonusTalentTree", reduce: "VALUES"
        }) || [];
        if (bonusTrees.filter(t => possible.includes(t)).length > 0) {
            return Object.entries(available).some(([id, c]) => id.includes("Talent") && (c || 0) > 0);
        }
        return possible.some(tree => (available[tree] || 0) > 0);
    }

    /**
     * Sort entries with the actor's qualifying items first (then alphabetical). Without an actor
     * this is a plain natural sort. Eligibility must already be computed on each entry.
     */
    _sortEntries(entries) {
        if (!this.browserActor) return naturalSort(entries, "item.name");
        const collator = new Intl.Collator(game.settings.get("core", "language"), {numeric: true});
        return entries.sort((a, b) => {
            const rank = e => {
                const el = e.item._eligibility;
                if (!el) return 0;
                if (el.eligible === false) return 2;   // missing prereqs: last
                if (el.hasSlot === false) return 1;     // qualify but no talent slot: middle
                return 0;                               // takeable (or owned): first
            };
            const ra = rank(a), rb = rank(b);
            if (ra !== rb) return ra - rb;
            return collator.compare(a.item.name, b.item.name);
        });
    }

    async _addEntryElement(item) {
        const list = this.rootElement?.querySelector(".directory-list");
        if (!list) return; // not yet rendered
        this._computeEligibility(item.item);
        const html = await foundry.applications.handlebars.renderTemplate(
            "systems/sagaedition/templates/compendium/compendium-browser_entry.hbs", item);
        const tmp = document.createElement('div');
        tmp.innerHTML = html.trim();
        const elem = tmp.firstElementChild;

        list.append(elem);
        this.activateEntryListeners(elem);
        return elem;
    }

    _clearEntryElements() {
        const list = this.rootElement?.querySelector(".directory-list");
        if (list) list.innerHTML = '';
    }

    activateEntryListeners(elem) {
        elem.addEventListener("click", ev => {
            const li = ev.currentTarget;
            this._onEntry(li.getAttribute("data-collection"), li.getAttribute("data-entry-id"));
        });
        elem.setAttribute("draggable", true);
        elem.addEventListener("dragstart", this._onDragStart, false);
    }

    async _initLazyLoad() {
        await this._createInitialElements();
        const rootElem = this.rootElement?.querySelector(".directory-list");
        if (!rootElem) return; // not yet rendered

        const lazyLoad = async () => {
            let createdItems = 0;
            for (let a = this.lazyIndex; a < this.items.length && createdItems < this.lazyAdd; a++) {
                const item = this.items[a];
                if (this._passesFilters(item.item)) {
                    createdItems++;
                    await this._addEntryElement(item);
                }
                this.lazyIndex++;
            }
        };

        rootElem.addEventListener("scroll", () => {
            const top = rootElem.scrollTop + rootElem.clientHeight;
            const bottom = rootElem.scrollHeight - this.lazyLoadTreshold;
            if (top >= bottom) lazyLoad();
        });
    }

    async _onDrop(event) {
        const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
        if (!data.type) throw new Error("You must define the type of document data being dropped");
        const collection = this.getCollection();
        if (!collection) return false;
        if (data.pack === collection.collection) return false;
        const cls = collection.documentClass;
        const document = await cls.fromDropData(data);
        const importDocument = collection.importDocument(document);
        this.refresh();
        return importDocument;
    }

    _getEntryContextOptions() {
        return [
            {
                label: "COMPENDIUM.ImportEntry",
                icon: '<i class="fas fa-download"></i>',
                visible: () => {
                    const collection = this.getCollection();
                    return false && !!collection && collection.documentClass.canUserCreate(game.user);
                },
                callback: li => {
                    const collection = this.getCollection();
                    const id = li.getAttribute ? li.getAttribute("data-entry-id") : li.dataset.entryId;
                    return collection.importFromCompendium(collection, id, {}, {renderSheet: true});
                }
            },
            {
                label: "COMPENDIUM.DeleteEntry",
                icon: '<i class="fas fa-trash"></i>',
                visible: () => game.user.isGM && !!this.getCollection(),
                callback: async li => {
                    const id = li.getAttribute ? li.getAttribute("data-entry-id") : li.dataset.entryId;
                    const document = await this.getCollection().getDocument(id);
                    return foundry.applications.api.DialogV2.confirm({
                        window: {title: `${game.i18n.localize("COMPENDIUM.DeleteEntry")} ${document.name}`},
                        content: `<h4>${game.i18n.localize("AreYouSure")}</h4><p>${game.i18n.localize("COMPENDIUM.DeleteEntryWarning")}</p>`,
                        yes: {callback: () => { document.delete(); this.refresh(); }}
                    });
                }
            }
        ];
    }

    async loadData() {
        return new Promise(resolve => {
            let promise = this._data.promise;
            if (!promise) {
                promise = this._gatherData();
                this._data.promise = promise;
            }
            promise.then(async () => {
                this._data.loaded = true;
                this._data.promise = null;
                try {
                    // await this.saveEntries();
                } catch (err) {
                    console.error(err);
                    await this.clearEntries();
                }
                resolve(this._data.data);
            });
        });
    }

    async _gatherData() {
        try {
            await this._fetchMetadata();
        } catch (err) {
            console.warn(err);
            this._savedItems = [];
            await this._fetchMetadata();
        }
        this._data.data = {
            filters: this.filters,
            collection: this.items.reduce((cur, o) => { cur[o.item._id] = o; return cur; }, {}),
            labels: { itemCount: this.items.length },
        };
    }

    get type() { return this.options.type; }
    get title() { return [this.type, "Browser"].join(" "); }
    get entityType() { return this.selectedEntityType; }
    getBasicFilters() { return [null]; }

    shouldSkip(p) {
        const config = game.settings.get("core", "compendiumConfiguration")[p.collection];
        if (foundry.utils.getProperty(config, "sagaedition.disabled") === true) return true;
        if (!p.visible && !game.user.isGM) return true;
        return false;
    }

    _onProgress(progress) {
        progress.loaded++;
        progress.pct = Math.round((progress.loaded * 100) / progress.total);
        // v14: SceneNavigation.displayProgressBar is deprecated in favor of a progress notification.
        if (!this._progressBar || !ui.notifications.has(this._progressBar)) {
            this._progressBar = ui.notifications.info(progress.message, {progress: true});
        }
        this._progressBar.update({message: progress.message, pct: progress.pct / 100});
    }

    async loadCompendium(p, filters = [null]) {
        const progress = this._data.progress;
        let items = [];
        p.clear();
        for (let filter of filters) {
            const values = await p.getDocuments(filter);
            for (let i of values) {
                this.packs[p.collection] = p;
                items.push(this._mapEntry(p, i));
            }
        }
        this._onProgress(progress);
        return items;
    }

    async _fetchMetadata() {
        this.items = [];
        const packs = [];
        const progress = {pct: 0, message: game.i18n.localize("SWSE.LoadingCompendiumBrowser"), loaded: -1, total: 0};

        for (let p of game.packs.values()) {
            if (p.documentClass.documentName === this.entityType && !this.shouldSkip(p)) {
                progress.total++;
                packs.push(p);
            } else if (Object.hasOwnProperty.call(this.packs, p.collection)) {
                delete this.packs[p.collection];
            }
        }

        if (packs.length === 0) { this.filters = []; return; }

        this._data.progress = progress;
        this._onProgress(progress);

        Promise.all(packs.map(p => this.loadCompendium(p, this.getBasicFilters()))).then(response => {
            response.forEach(items => this.items.push(...items));
            // Eager-compute eligibility so we can sort qualifying-first. Cheap for items without a
            // prerequisite (the helper short-circuits); meetsPrerequisites only runs for items that have one.
            if (this.browserActor) {
                const sharedCache = new SimpleCache(); // reuse sub-checks (e.g. "has feat X") across all items
                for (const entry of this.items) this._computeEligibility(entry.item, sharedCache);
            }
            this.items = this._sortEntries(this.items);
            this._fetchGeneralFilters();
            this._initLazyLoad();
        });
    }

    _mapEntry(pack, item) {
        return {
            collection: { _id: pack.collection, label: pack.metadata.label },
            item: {
                _id: item._id,
                name: item.name,
                type: item.type,
                img: item.img,
                system: item.system,
                uuid: `Compendium.${pack.metadata.id}.${item._id}`,
                pack: pack.collection,
                talentTree: item.system?.talentTree,
                groupTypes: item.system?.possibleProviders || [],
                subType: item.system?.subtype,
                isExotic: item.system?.subtype?.toLowerCase().includes("exotic"),
                prerequisiteText: item.system?.prerequisite?.text || "",
            },
        };
    }

    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        this.updateForceRefreshData();
        if (this.shouldForceRefresh() || !this._data.loaded) await this.loadData();
        await this.updateForceRefreshData({save: true, refresh: false});
        Object.assign(context, foundry.utils.duplicate(this._data.data));
        context.searchString = this.searchString;
        context.type = this.type;
        return context;
    }

    async refresh() {
        await this.loadData();
        this.render();
    }

    _fetchGeneralFilters() { this.filters = []; }

    /** v2 ApplicationV2 exposes the rendered content element directly (no jQuery). */
    get rootElement() {
        return this.element;
    }

    /** @override — one-time setup bound to the persistent root element (context menu + drop). */
    _onFirstRender(context, options) {
        super._onFirstRender(context, options);
        // Context menu: bound to the persistent root, delegated to dynamically-added entries.
        this._entryContextMenu = new foundry.applications.ux.ContextMenu.implementation(
            this.element, ".directory-item", this._getEntryContextOptions(), {jQuery: false});
        // Drop target is the root element (which persists across re-renders) — wire once to avoid stacking.
        this.element.addEventListener("dragover", ev => ev.preventDefault());
        this.element.addEventListener("drop", ev => this._onDrop(ev));

        // Live-update eligibility/owned badges when the opening actor changes (e.g. you add the feat,
        // train a skill, or level up). Embedded-item hooks pass the Item (.parent === actor); updateActor
        // passes the Actor itself. Debounced so a multi-item add coalesces into one refresh.
        if (this.browserActor) {
            const belongs = doc => doc === this.browserActor || doc?.parent === this.browserActor;
            const onChange = doc => { if (belongs(doc)) this._scheduleActorRefresh(); };
            this._actorHooks = ["createItem", "deleteItem", "updateItem", "updateActor"]
                .map(hook => [hook, Hooks.on(hook, onChange)]);
        }
    }

    /** Invalidate cached eligibility/owned data and re-render with fresh badges + ordering. Debounced. */
    _scheduleActorRefresh() {
        if (this._actorRefreshTimeout) clearTimeout(this._actorRefreshTimeout);
        this._actorRefreshTimeout = setTimeout(() => this._refreshForActor(), 150);
    }

    _refreshForActor() {
        if (!this.browserActor) return;
        this._ownedKeys = null; // rebuild owned set from the actor's current items
        const cache = new SimpleCache();
        for (const entry of this.items) {
            entry.item._eligibility = null; // force recompute against the actor's new state
            this._computeEligibility(entry.item, cache);
        }
        this.items = this._sortEntries(this.items);
        this._filterResults(); // clears + rebuilds the visible list (re-renders badges in new order)
    }

    /** @override — tear down the actor-change hooks so the browser doesn't leak listeners after close. */
    _onClose(options) {
        if (this._actorHooks) {
            for (const [hook, id] of this._actorHooks) Hooks.off(hook, id);
            this._actorHooks = null;
        }
        if (this._actorRefreshTimeout) { clearTimeout(this._actorRefreshTimeout); this._actorRefreshTimeout = null; }
        return super._onClose(options);
    }

    /** @override — wire content listeners after each (re)render; ApplicationV2 replaces content so these are fresh. */
    _onRender(context, options) {
        super._onRender(context, options);
        const html = this.element;

        const search = html.querySelector('input[name="search"]');
        if (search) {
            search.addEventListener("keyup", this._onFilterResults.bind(this));
            search.value = this.defaultString;
        }

        html.querySelectorAll('.filter input[type="checkbox"]')
            .forEach(el => el.addEventListener("change", this._onActivateBooleanFilter.bind(this)));
        html.querySelectorAll(".filter h3")
            .forEach(el => el.addEventListener("click", this._toggleFilterVisibility.bind(this)));
        html.querySelector("button.refresh")
            ?.addEventListener("click", this.refresh.bind(this));

        this._determineFilteredItemCount();
    }

    async _onEntry(collectionKey, entryId) {
        const pack = game.packs.find(o => o.collection === collectionKey);
        const entity = await pack.getDocument(entryId);
        entity.sheet.render(true);
    }

    _onDragStart(event) {
        const li = this;
        const packName = li.getAttribute("data-collection");
        const pack = game.packs.find(p => p.collection === packName);
        if (!pack) { event.preventDefault(); return false; }
        event.dataTransfer.setData("text/plain", JSON.stringify({
            type: pack.documentClass.documentName,
            pack: pack.collection,
            id: li.getAttribute("data-document-id"),
            uuid: li.getAttribute("data-uuid"),
            modifier: li.getAttribute("data-action-modifier")
        }));
    }

    _toggleFilterVisibility(event) {
        event.preventDefault();
        const title = event.currentTarget;
        // Walk siblings to find .filter-content
        const content = title.closest(".filter")?.querySelector(".filter-content")
            ?? title.nextElementSibling;
        if (!content) return;
        content.style.display = content.style.display === "none" ? "block" : "none";
    }

    _onFilterResults(event) {
        event.preventDefault();
        this.do_filter(event.currentTarget.value);
    }

    do_filter(raw_string) {
        const filter = async (query, prerequisites) => {
            this.filterQuery = query;
            this.prerequisiteQuery = prerequisites;
            await this._filterResults();
        };

        const {filters: filterStrings, text: groomedString} = splitSearch(raw_string);

        this.postFilters = this.generateFilters(filterStrings);
        if (!game.settings.get("sagaedition", "enableHomebrewContent")) {
            this.postFilters.push({
                type: 'homebrew',
                test: item => !getInheritableAttribute({entity: item, attributeKey: "isHomebrew", reduce: "OR"})
            });
        }

        this.searchString = groomedString;
        if (this._filterTimeout) { clearTimeout(this._filterTimeout); this._filterTimeout = null; }
        this._filterTimeout = setTimeout(() =>
            filter(new RegExp(RegExp.escape(groomedString), "i"), prerequisiteQuery(groomedString)), 100);
    }

    generateFilters(filterStrings) {
        return filterStrings.map(f => this.generateFilter(f));
    }

    generateFilter(filterString) {
        if (filterString.startsWith("-type")) {
            const s = filterString.split(":")[1];
            if (s) return {type: 'type', test: item => new RegExp(RegExp.escape(s), "i").test(item.type)};
        } else if (filterString.startsWith("-subtype")) {
            const s = filterString.split(":")[1];
            if (s) return {type: 'subtype', test: item => new RegExp(RegExp.escape(s), "i").test(item.subType)};
        } else if (filterString.startsWith("-pack")) {
            const s = filterString.split(":")[1]?.replace(/_/g, " ");
            if (s) return {type: 'pack', test: item => new RegExp(RegExp.escape(s), "i").test(item.pack)};
        } else if (filterString.startsWith("-exotic")) {
            return {type: 'exotic', test: item => !!item.isExotic};
        } else if (filterString.startsWith("-qualifying") || filterString.startsWith("-eligible")) {
            // Only show items the opening actor can actually take: prerequisites met AND (for talents)
            // an available talent slot. No-op without an actor.
            return {type: 'eligible', test: item => {
                if (!this.browserActor) return true;
                const el = this._computeEligibility(item);
                return el.eligible && el.hasSlot !== false;
            }};
        } else if (filterString.startsWith("-notowned") || filterString.startsWith("-not-owned")) {
            // Hide items the actor already owns — useful when browsing for what to add next.
            return {type: 'notowned', test: item => {
                if (!this.browserActor) return true;
                return !this.ownedKeys.has(`${item.type}:${(item.name || "").toLowerCase()}`);
            }};
        }
    }

    _onActivateBooleanFilter(event) {
        event.preventDefault();
        const input = event.currentTarget;
        const path = input.closest(".filter").dataset.path;
        const key = input.name;
        const value = input.checked;
        const filter = this._data.data.filters.find(o => o.path === path);
        if (filter) { if (!filter.active) filter.active = {}; }

        if (value) {
            if (!this.activeFilters[path].includes(key)) {
                this.activeFilters[path].push(key);
                if (filter) filter.active[key] = true;
            }
        } else {
            const index = this.activeFilters[path].indexOf(key);
            if (index >= 0) {
                this.activeFilters[path].splice(index, 1);
                if (filter?.active[key] != null) delete filter.active[key];
            }
        }
        return this._filterResults();
    }

    async _filterResults() {
        // May be scheduled (debounced) before the app finishes rendering.
        if (!this.rootElement) return;
        this.lazyIndex = 0;
        this._clearEntryElements();
        const rootElem = this.rootElement.querySelector(".directory-list");
        if (rootElem) rootElem.scrollTop = 0;
        await this._createInitialElements();
        this._determineFilteredItemCount();
    }

    _determineFilteredItemCount() {
        let itemCount = 0;
        for (const item of this.items) {
            if (this._passesFilters(item.item)) itemCount++;
        }
        const countEl = this.rootElement?.querySelector('span[data-type="filterItemCount"]');
        if (countEl) countEl.textContent = itemCount;
        // The items load after the first render, so the template's total is 0 until it is set here.
        const totalEl = this.rootElement?.querySelector('span[data-type="itemCount"]');
        if (totalEl) totalEl.textContent = this.items.length;
    }

    _passesFilters(item) {
        const matchesProviderGroup = item.groupTypes
            .map(type => this.filterQuery.test(type))
            .reduce((a, b) => a || b, false);

        if (!this.filterQuery.test(item.name)
            && !this.filterQuery.test(item.talentTree)
            && !this.filterQuery.test(item.type)
            && !this.filterQuery.test(item.subType)
            && !(this.prerequisiteQuery ?? this.filterQuery).test(item.prerequisiteText)
            && !matchesProviderGroup) return false;

        const groupedFilters = {};
        this.postFilters.forEach(f => {
            if (!f) return;
            groupedFilters[f.type] = groupedFilters[f.type] || [];
            groupedFilters[f.type].push(f);
        });

        for (const key of Object.keys(groupedFilters)) {
            if (!groupedFilters[key].map(f => f.test(item)).reduce((a, b) => a || b, false)) return false;
        }
        return true;
    }

    getSaveEntries() {
        const propKeys = ["_id", "name", "img"];
        return this.items.map(i => {
            const resultObj = {collection: i.collection, item: {}};
            for (const k of Object.keys(i.item)) {
                if (k !== "data") resultObj.item[k] = i.item[k];
            }
            for (const k of propKeys) {
                if (foundry.utils.hasProperty(i.item, k)) {
                    foundry.utils.setProperty(resultObj, `item.${k}`, foundry.utils.getProperty(i.item, k));
                }
            }
            return resultObj;
        });
    }

    saveEntries() { return false; }
    clearEntries() { return false; }

    getCollection() {
        const search = this.rootElement?.querySelector('input[name="search"]');
        const values = search?.value.split(" ") ?? [];
        let compendium;
        for (const value of values) {
            if (!value || !value.startsWith("-pack")) continue;
            if (!compendium) {
                const name = value.split(":")[1];
                compendium = game.packs.get(name) ?? game.packs.get(name?.replace("_", " "));
            }
        }
        return compendium;
    }
}
