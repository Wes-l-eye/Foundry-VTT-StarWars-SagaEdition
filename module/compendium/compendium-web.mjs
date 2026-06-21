import {getIndexEntriesByTypes} from "./compendium-util.mjs";
import {meetsPrerequisites} from "../prerequisite.mjs";
import {SimpleCache} from "../common/simple-cache.mjs";

export class CompendiumWeb extends foundry.appv1.api.Application {

    static _pattern = /\s\([\w#\s]*\)/;
    static _payloadPattern = new RegExp(CompendiumWeb._pattern, "g");

    static get defaultOptions() {
        return foundry.utils.mergeObject(super.defaultOptions, {
            template: "systems/swse/templates/compendium/compendium-web.hbs",
            id: null,
            popOut: true,
            width: 700,
            height: 1400,
            classes: ["web", "swse"],
            resizable: true,
            baseApplication: "CompendiumWeb"
        });
    }

    constructor(...args) {
        super(...args);

        this.cache = new SimpleCache();
        Hooks.on("renderApplication", async (event, target) => {
            if (event.appId !== this.appId) return;

            // v1 Application render hook passes jQuery; coerce to the DOM element
            // once here so all downstream native-DOM helpers receive an element.
            target = (target && target.jquery) ? target[0] : target;

            this.options = args[0];
            this.options.homebrewEnabled = game.settings.get("swse", "enableHomebrewContent");
            this.target = target;

            this.types = ['feat', 'talent'];
            if (this.options?.types) this.types = this.options.types;

            await this.addFilters(target, this.types);
            await this.populateFiltersFromArguments(target, this.options);
            await this.renderWeb(event, target, this.types);
        });
    }

    filters = [
        {
            type: "select",
            multiple: false,
            selector: "provider-filter",
            name: "Filter by Provider Source",
            mutation: (value) => (index) => {
                index.hide ||= !index.possibleProviders?.includes(value);
            },
            options: async (types) => {
                return [...await getIndexEntriesByTypes.call(this, types)]
                    .flatMap(([, item]) => item.system.possibleProviders)
                    .distinct().filter(i => !!i)
                    .map(book => ({value: book, display: book}));
            }
        },
        {
            type: "select",
            multiple: false,
            selector: "species-filter",
            name: "Filter by species",
            mutation: (value, exclude) => (index) => {
                if (exclude) {
                    index.hide ||= value ? index.species?.includes(value) : !index.species;
                } else {
                    index.hide ||= !index.species?.includes(value);
                }
            },
            options: async (types) => {
                return [...await getIndexEntriesByTypes.call(this, types)]
                    .flatMap(([, item]) => CompendiumWeb.getPrerequisitesByType(item.system.prerequisite, ["SPECIES"]))
                    .map(p => p.requirement).distinct()
                    .map(s => ({display: s, value: s}));
            },
            allowExclude: true
        },
        {
            type: "select",
            multiple: false,
            selector: "actor-filter",
            name: "Filter out by actor stats",
            mutation: (value) => (index) => {
                const actor = game.actors.get(value);
                index.hide ||= !(meetsPrerequisites(actor, index.prerequisite, {isAdd: true})).doesFail;
                for (const item of actor.items) {
                    if (item.name === index.name) { index.hasItem = true; break; }
                }
            },
            options: () => game.actors
                .filter(a => a.canUserModify(game.user, 'update'))
                .map(a => ({value: a.id, display: a.name}))
        },
        {
            type: "number",
            multiple: false,
            selector: "base-attack-bonus-filter",
            name: "Filter by Base Attack Bonus",
            mutation: (value) => (index) => {
                index.hide ||= !(index.baseAttackBonus <= parseInt(value));
            }
        },
        {
            type: "select",
            multiple: false,
            selector: "book-filter",
            name: "Filter by Book",
            mutation: (value, exclude) => (index) => {
                if (exclude) index.hide ||= index.book === value;
                else index.hide ||= index.book !== value;
            },
            options: async (types) => {
                return [...await getIndexEntriesByTypes.call(this, types)]
                    .map(([, item]) => item.system.source)
                    .distinct().filter(i => !!i)
                    .map(book => ({
                        value: book,
                        display: book.replace("Star Wars Saga Edition", "SWSE").replace("Clone Wars Saga Edition", "CWSE")
                    }));
            },
            allowExclude: true
        },
        {
            type: "boolean",
            multiple: false,
            selector: "homebrew-filter",
            name: "Filter out Homebrew",
            mutation: (value) => (index) => {
                if (value) index.hide ||= index.homebrew;
            }
        },
        {
            type: "text",
            multiple: false,
            selector: "name-filter",
            name: "Filter by Name",
            mutation: (value) => (index) => {
                index.hide ||= !(index.name.toLowerCase().includes(value.toLowerCase())
                    || (index.talentTree && index.talentTree.toLowerCase().includes(value.toLowerCase())));
            }
        }
    ];

    getCached(key, fn) {
        return this.cache ? this.cache.getCached(key, fn) : fn();
    }

    async renderWeb(e, target, types) {
        const items = await getIndexEntriesByTypes.call(this, types);

        const dependencyMap = new Map();
        const invertedDependencyMap = new Map();
        const itemFilterMeta = new Map();
        const rootItems = [];

        for (const item of items.values()) {
            itemFilterMeta.set(item.uuid, this.getMeta(item, target));
            const prerequisites = CompendiumWeb.getPrerequisitesByType(item.system.prerequisite, types);
            if (prerequisites?.length > 0) {
                for (const prerequisite of prerequisites) {
                    const requiredItem = this.getItemByPrerequisite(prerequisite, items);
                    if (requiredItem && item) {
                        if (invertedDependencyMap.has(requiredItem.uuid)) {
                            invertedDependencyMap.get(requiredItem.uuid).push(item.uuid);
                        } else {
                            invertedDependencyMap.set(requiredItem.uuid, [item.uuid]);
                        }
                        if (dependencyMap.has(item.uuid)) {
                            dependencyMap.get(item.uuid).push(requiredItem.uuid);
                        } else {
                            dependencyMap.set(item.uuid, [requiredItem.uuid]);
                        }
                    }
                }
            } else {
                rootItems.push(item);
            }
        }

        // Apply active filter values
        for (const filter of this.filters) {
            const input = target.querySelector(`.${filter.selector}.value`);
            if (!input) continue;
            const value = filter.type === "boolean" ? input.checked : input.value;
            const exclude = !!target.querySelector(`.${filter.selector}.exclude`)?.checked;
            if (value || exclude) {
                const test = filter.mutation(value, exclude);
                [...itemFilterMeta].map(([, meta]) => meta).forEach(test);
            }
        }

        const skipLinking = [...invertedDependencyMap]
            .filter(([, values]) => values?.filter(v => this.shouldDraw(v, itemFilterMeta, invertedDependencyMap)).length > 10)
            .map(([key]) => key);

        this.pruneBisections(invertedDependencyMap);

        const rootUuids = rootItems.map(r => r.uuid);
        const groupedIds = [];
        const groups = [];

        for (const rootUuid of rootUuids) {
            if (groupedIds.includes(rootUuid) || skipLinking.includes(rootUuid)) continue;
            const groupNodes = [rootUuid];
            const children = invertedDependencyMap.get(rootUuid);
            if (!children) { groups.push({groupNodes}); continue; }

            let newNodes = children;
            while (newNodes.length > 0) {
                const activeNodes = newNodes;
                newNodes = [];
                for (const activeNode of activeNodes) {
                    if (groupedIds.includes(activeNode)) continue;
                    const shouldLink = !skipLinking.includes(activeNode);
                    if (shouldLink) groupedIds.push(activeNode);
                    groupNodes.push(activeNode);
                    if (dependencyMap.has(activeNode)) newNodes.push(...dependencyMap.get(activeNode));
                    if (invertedDependencyMap.has(activeNode) && shouldLink) newNodes.push(...invertedDependencyMap.get(activeNode));
                }
            }
            groups.push({groupNodes: groupNodes.distinct()});
        }

        const depths = new Map();
        let deepestBranch = 0;
        for (const group of groups) {
            for (const groupNode of group.groupNodes) {
                const depth = this.getDepth(groupNode, dependencyMap);
                depths.set(groupNode, depth);
                deepestBranch = Math.max(deepestBranch, depth);
            }
        }

        const root = target.querySelector(".web-viewer");
        root.innerHTML = '';
        let groupNumber = 0;
        for (const group of groups) {
            const groupEl = await this.createGroup(
                group.groupNodes, deepestBranch, depths, items,
                groupNumber, invertedDependencyMap, itemFilterMeta);
            if (groupEl) root.append(groupEl);
            groupNumber++;
        }
    }

    getMeta(item) {
        return {
            uuid: item.uuid,
            name: item.name,
            possibleProviders: item.system.possibleProviders,
            book: item.system.source,
            homebrew: item.isHomeBrew,
            baseAttackBonus: this.getBabRequirement(item),
            species: this.getSpeciesRequirement(item),
            talentTree: item.system.talentTree,
            prerequisite: item.system.prerequisite
        };
    }

    getDepth(groupNode, dependencyMap) {
        const children = dependencyMap.get(groupNode);
        if (!children?.length) return 0;
        return Math.max(...children.map(c => this.getDepth(c, dependencyMap))) + 1;
    }

    getItemByPrerequisite(prerequisite, items) {
        let key = `${prerequisite.type.toUpperCase()}:${prerequisite.requirement}`;
        if (!items.has(key)) {
            const payloadFree = prerequisite.requirement.replace(CompendiumWeb._payloadPattern, "");
            key = `${prerequisite.type.toUpperCase()}:${payloadFree}`;
        }
        return items.get(key);
    }

    getSpeciesRequirement(item) {
        return CompendiumWeb.getPrerequisitesByType(item.system.prerequisite, ["SPECIES"]).map(p => p.requirement);
    }

    getBabRequirement(item) {
        const babs = CompendiumWeb.getPrerequisitesByType(item.system.prerequisite, ["BASE ATTACK BONUS"])
            .map(p => parseInt(p.requirement));
        babs.push(0);
        return Math.max(...babs);
    }

    async createGroup(grouping, deepestLevel, levels, items, groupNumber, invertedDependencyMapping, metaMapping) {
        const itemsByLevel = [];
        let shouldDrawGroup = false;

        for (const groupingElement of grouping) {
            if (!this.shouldDraw(groupingElement, metaMapping, invertedDependencyMapping)) continue;
            shouldDrawGroup = true;
            const level = levels.get(groupingElement);
            if (itemsByLevel[level]) itemsByLevel[level].push(groupingElement);
            else itemsByLevel[level] = [groupingElement];
        }

        if (!shouldDrawGroup) return null;

        const webGroup = document.createElement('div');
        webGroup.className = 'web-group';

        for (const level of itemsByLevel) {
            const webLevel = document.createElement('div');
            webLevel.className = 'web-level';

            for (const uuid of level) {
                if (uuid) {
                    const invDeps = invertedDependencyMapping.get(uuid) || [];
                    const block = this.getItemBlock(
                        await fromUuid(uuid), groupNumber, invDeps, metaMapping.get(uuid));
                    if (block) webLevel.append(block);
                } else {
                    const empty = document.createElement('div');
                    empty.className = 'web-item';
                    webLevel.append(empty);
                }
            }
            webGroup.append(webLevel);
        }

        const wrapper = document.createElement('div');
        wrapper.className = 'web-grouper';
        const inner = document.createElement('div');
        inner.style.cssText = 'width: 0; height: 0';
        const canvas = document.createElement('canvas');
        canvas.className = 'web-canvas';
        canvas.style.overflow = 'visible';
        inner.append(canvas);
        wrapper.append(inner, webGroup);
        return wrapper;
    }

    shouldDraw(uuid, metaMapping, invertedDependencyMapping) {
        const meta = metaMapping.get(uuid);
        if (!meta?.hide) return true;
        for (const mapping of invertedDependencyMapping.get(uuid) || []) {
            if (this.shouldDraw(mapping, metaMapping, invertedDependencyMapping)) return true;
        }
        return false;
    }

    getItemBlock(item, groupNumber, invertedDependencies = [], metaData) {
        const safeId = `${item.uuid.replaceAll(".", "-")}-${groupNumber}`;

        const img = document.createElement('img');
        img.src = item.img;
        img.alt = item.name;
        img.title = item.system.prerequisite?.text ?? '';
        img.draggable = true;
        img.id = safeId;
        img.classList.add(safeId);

        if (invertedDependencies?.length > 0) {
            img.dataset.drawTo = invertedDependencies
                .map(d => `${d.replaceAll(".", "-")}-${groupNumber}`).join(",");
            img.classList.add("mappable");
        }

        img.dataset.uuid = item.uuid;
        img.addEventListener("dragstart", ev => this._onDragStart(ev));
        img.addEventListener("dblclick", () => item.sheet.render(true));
        img.classList.add(item.type);

        const itemArea = document.createElement('div');
        itemArea.className = 'web-item';
        itemArea.append(img);

        if (item.type === "talent") {
            const talentDiv = document.createElement('div');
            talentDiv.className = 'text talent';
            talentDiv.textContent = `${item.system.talentTree}:`;
            itemArea.append(talentDiv);
        }

        const nameDiv = document.createElement('div');
        nameDiv.className = 'text';
        nameDiv.textContent = item.name;
        itemArea.append(nameDiv);

        if (metaData?.hasItem) itemArea.classList.add("owned");

        return itemArea;
    }

    _onDragStart(event) {
        const dataTransfer = event.dataTransfer;
        let dragData = JSON.parse(dataTransfer.getData("text/plain") || "{}");
        dragData.uuid = event.currentTarget.dataset.uuid;
        dragData.type = "Item";
        dataTransfer.setData("text/plain", JSON.stringify(dragData));
    }

    static getPrerequisitesByType(prerequisite, type = []) {
        if (!prerequisite) return [];
        const prerequisites = [];
        if (type.map(t => t.toLowerCase()).includes(prerequisite.type?.toLowerCase())) {
            prerequisites.push(prerequisite);
        } else if (prerequisite.children) {
            for (const child of prerequisite.children) {
                prerequisites.push(...CompendiumWeb.getPrerequisitesByType(child, type));
            }
        }
        return prerequisites;
    }

    get id() {
        return `${this.options.id}${this._original ? "-popout" : ""}`;
    }

    async getData(options = {}) {
        return {
            cssId: this.id,
            cssClass: this.options.classes.join(" "),
            user: game.user
        };
    }

    async populateFiltersFromArguments(target, options) {
        if (options.webFilters) {
            for (const [key, val] of Object.entries(options.webFilters)) {
                const input = target.querySelector(`.${key}`);
                if (input) input.value = val;
            }
        }
        if (!options.homebrewEnabled) {
            const input = target.querySelector('.homebrew-filter');
            if (input) { input.checked = true; input.disabled = true; }
        }
    }

    async addFilters(target, types) {
        const root = target.querySelector(".web-filters");
        if (!root) return;
        root.innerHTML = '';
        for (const filter of this.filters) {
            root.append(await this.createFilter(filter, target, types));
        }
    }

    async createFilter(filter, target, types) {
        let filterComponent;
        const onChange = ev => this.renderWeb(ev, target, this.types);

        switch (filter.type) {
            case "select": {
                filterComponent = document.createElement('select');
                if (filter.multiple) filterComponent.multiple = true;
                const defaultOpt = document.createElement('option');
                defaultOpt.value = '';
                defaultOpt.textContent = ' -- ';
                filterComponent.append(defaultOpt);
                const opts = (await filter.options(types)).sort((a, b) => a.display > b.display ? 1 : -1);
                for (const opt of opts) {
                    const o = document.createElement('option');
                    o.value = opt.value;
                    o.textContent = opt.display;
                    filterComponent.append(o);
                }
                filterComponent.addEventListener("change", onChange);
                break;
            }
            case "number":
                filterComponent = document.createElement('input');
                filterComponent.type = 'number';
                filterComponent.addEventListener("change", onChange);
                break;
            case "text":
                filterComponent = document.createElement('input');
                filterComponent.type = 'text';
                filterComponent.addEventListener("change", onChange);
                break;
            case "boolean":
                filterComponent = document.createElement('input');
                filterComponent.type = 'checkbox';
                filterComponent.addEventListener("change", onChange);
                break;
            default:
                filterComponent = document.createElement('div');
                filterComponent.textContent = 'unsupported filter type';
        }

        const containerId = filter.selector;
        filterComponent.classList.add(filter.selector, "value");
        filterComponent.id = containerId;

        const label = document.createElement('label');
        label.htmlFor = containerId;
        label.textContent = filter.name;

        const container = document.createElement('div');
        container.className = 'labeled-input';
        container.append(label, filterComponent);

        const topContainer = document.createElement('div');
        topContainer.className = 'flex-row flex';
        topContainer.append(container);

        if (filter.allowExclude) {
            const excludeComp = document.createElement('input');
            excludeComp.type = 'checkbox';
            excludeComp.classList.add(filter.selector, "exclude");
            excludeComp.addEventListener("change", onChange);

            const excludeLabel = document.createElement('label');
            excludeLabel.textContent = 'exclude';

            const excludeContainer = document.createElement('div');
            excludeContainer.className = 'labeled-input';
            excludeContainer.append(excludeLabel, excludeComp);
            topContainer.append(excludeContainer);
        }

        return topContainer;
    }

    // drawArrows is disabled (canvas arrow drawing feature - not yet in use)
    async drawArrows(target) {
        const groupers = target.querySelectorAll(".web-grouper");
        groupers.forEach(grouperElement => {
            const found = grouperElement.querySelectorAll(".mappable");
            const webCanvas = grouperElement.querySelector(".web-canvas");
            if (!webCanvas) return;
            webCanvas.width = target.clientWidth;
            webCanvas.height = target.clientHeight;
            const ctx = webCanvas.getContext("2d");

            for (const from of found) {
                const drawto = from.dataset.drawTo?.split(",") ?? [];
                for (const drawtoElement of drawto) {
                    const to = target.querySelector(`#${drawtoElement}`);
                    if (to) this.drawLine(webCanvas, ctx, from, to);
                }
            }
        });
    }

    drawLine(canvas, ctx, from, to) {
        const cRect = canvas.getBoundingClientRect();
        const fromRect = from.getBoundingClientRect();
        const toRect = to.getBoundingClientRect();
        const fromX = fromRect.left + fromRect.width / 2 - cRect.left;
        const fromY = fromRect.top + fromRect.height / 2 - cRect.top;
        const toX = toRect.left + toRect.width / 2 - cRect.left;
        const toY = toRect.top + toRect.height / 2 - cRect.top;
        ctx.moveTo(fromX, fromY);
        ctx.lineTo(toX, toY);
        ctx.stroke();
    }

    pruneBisections(invertedDependencyMap) {
        for (const key of invertedDependencyMap.keys()) {
            const bisected = this.findBisected(key, invertedDependencyMap);
            if (bisected.length > 0) {
                const existing = invertedDependencyMap.get(key);
                invertedDependencyMap.set(key, existing.filter(dep => !bisected.includes(dep)));
            }
        }
    }

    findBisected(key, invertedDependencyMap) {
        const bisected = [];
        const deps = invertedDependencyMap.get(key) ?? [];
        for (const dep of deps) {
            if (this.isBisected(key, dep, invertedDependencyMap)) bisected.push(dep);
        }
        return bisected;
    }

    isBisected(key, dep, invertedDependencyMap) {
        return this.allNonChildDescendents(key, invertedDependencyMap).includes(dep);
    }

    allNonChildDescendents(key, invertedDependencyMap) {
        const descendents = [];
        for (const child of invertedDependencyMap.get(key) ?? []) {
            descendents.push(...this.getDescendents(child, invertedDependencyMap));
        }
        return descendents;
    }

    getDescendents(key, invertedDependencyMap) {
        const descendents = [];
        const children = invertedDependencyMap.get(key);
        if (children) {
            descendents.push(...children);
            for (const child of children) {
                descendents.push(...this.getDescendents(child, invertedDependencyMap));
            }
        }
        return descendents;
    }
}

export function initializeCompendiumButtons() {
    Hooks.on("renderCompendiumDirectory", (e, t) => {
        const makeBtn = (tooltip, label, types) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `${types[0]}-web-button constant-button`;
            btn.dataset.tooltip = tooltip;
            btn.innerHTML = `<b class="button-text">${label}</b>`;
            btn.addEventListener("click", () => new CompendiumWeb({types}).render(true));
            return btn;
        };

        t.append(makeBtn("SWSE.TALENT_AND_FEAT_WEB", "Talent and Feat Web", ['feat', 'talent']));
        t.append(makeBtn("SWSE.FEAT_WEB", "Feat Web", ['feat']));
        t.append(makeBtn("SWSE.TALENT_WEB", "Talent Web", ['talent']));
    });
}
