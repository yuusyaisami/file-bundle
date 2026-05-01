"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BundleModel = void 0;
const crypto_1 = require("crypto");
const vscode = require("vscode");
const util_1 = require("./util");
const STORAGE_KEY = 'fileBundle.groups.v1';
const LEGACY_STORAGE_KEY = 'fileBundle.entries.v2';
class BundleModel {
    state;
    _groups = [];
    _activeGroupIds = [];
    _onDidChange = new vscode.EventEmitter();
    onDidChange = this._onDidChange.event;
    constructor(state) {
        this.state = state;
    }
    get groups() { return this._groups; }
    get activeGroupIds() { return this._activeGroupIds; }
    get activeGroupId() { return this._activeGroupIds[0]; }
    get activeGroups() {
        return this._activeGroupIds.map(groupId => this.getGroup(groupId)).filter((group) => !!group);
    }
    get activeGroup() {
        return this.activeGroups[0];
    }
    get entries() { return this.activeGroup?.entries ?? []; }
    async load() {
        const stored = this.state.get(STORAGE_KEY);
        if (stored?.groups?.length) {
            this._groups = stored.groups;
            this._activeGroupIds = this.resolveActiveGroupIds(stored.activeGroupIds ?? (stored.activeGroupId ? [stored.activeGroupId] : []));
            this._onDidChange.fire();
            return;
        }
        const legacyEntries = this.state.get(LEGACY_STORAGE_KEY, []);
        if (legacyEntries.length) {
            const group = this.makeGroup(this.getNextGroupName(), legacyEntries);
            this._groups = [group];
            this._activeGroupIds = [group.id];
            await this.save();
            await this.state.update(LEGACY_STORAGE_KEY, undefined);
            return;
        }
        this._groups = [];
        this._activeGroupIds = [];
        this._onDidChange.fire();
    }
    async save() {
        const activeGroupIds = this.resolveActiveGroupIds(this._activeGroupIds);
        this._activeGroupIds = activeGroupIds;
        await this.state.update(STORAGE_KEY, {
            activeGroupId: activeGroupIds[0],
            activeGroupIds,
            groups: this._groups
        });
        this._onDidChange.fire();
    }
    getGroup(groupId) {
        return this._groups.find(group => group.id === groupId);
    }
    getNextGroupName() {
        let index = 1;
        const existing = new Set(this._groups.map(group => group.name));
        while (existing.has(`Bundle ${index}`)) {
            index++;
        }
        return `Bundle ${index}`;
    }
    async createGroup(name) {
        const group = this.makeGroup(name?.trim() || this.getNextGroupName(), []);
        this._groups.push(group);
        this._activeGroupIds = [group.id];
        await this.save();
        return group;
    }
    async renameGroup(groupId, name) {
        const group = this.getGroup(groupId);
        const nextName = name.trim();
        if (!group || !nextName)
            return;
        group.name = nextName;
        await this.save();
    }
    async setActiveGroup(groupId) {
        await this.setActiveGroups([groupId]);
    }
    async setActiveGroups(groupIds) {
        const next = this.resolveActiveGroupIds(groupIds);
        if (sameGroupIds(this._activeGroupIds, next))
            return;
        this._activeGroupIds = next;
        await this.save();
    }
    async deleteGroup(groupId) {
        const index = this._groups.findIndex(group => group.id === groupId);
        if (index < 0)
            return;
        this._groups.splice(index, 1);
        this._activeGroupIds = this._activeGroupIds.filter(id => id !== groupId);
        if (!this._activeGroupIds.length && this._groups.length) {
            this._activeGroupIds = [this._groups[Math.min(index, this._groups.length - 1)].id];
        }
        await this.save();
    }
    async clear(groupId) {
        const targetIds = groupId ? [groupId] : this._activeGroupIds;
        const cleared = new Set();
        for (const id of targetIds) {
            if (cleared.has(id))
                continue;
            const group = this.getGroup(id);
            if (!group)
                continue;
            group.entries = [];
            cleared.add(id);
        }
        if (!cleared.size)
            return;
        await this.save();
    }
    async addUris(uris, groupId = this.activeGroupId) {
        const group = await this.resolveTargetGroup(groupId);
        if (!group)
            return undefined;
        const now = Date.now();
        const seen = new Set(group.entries.map(e => e.key));
        for (const u of uris) {
            if (u.scheme !== 'file')
                continue;
            // Only keep existing files (skip folders).
            try {
                const stat = await vscode.workspace.fs.stat(u);
                if (stat.type & vscode.FileType.Directory)
                    continue;
            }
            catch {
                continue;
            }
            const key = (0, util_1.normalizeFsKey)(u.fsPath);
            if (seen.has(key))
                continue;
            group.entries.push({ uri: u.toString(), key, addedAt: now });
            seen.add(key);
        }
        await this.save();
        return group;
    }
    async removeUris(uris, groupId = this.activeGroupId) {
        const group = groupId ? this.getGroup(groupId) : undefined;
        if (!group)
            return;
        const remove = new Set(uris.map(u => (0, util_1.normalizeFsKey)(u.fsPath)));
        group.entries = group.entries.filter(e => !remove.has(e.key));
        await this.save();
    }
    resolveActiveGroupIds(groupIds) {
        const seen = new Set();
        const next = [];
        for (const groupId of groupIds) {
            if (!groupId || seen.has(groupId))
                continue;
            if (!this.getGroup(groupId))
                continue;
            seen.add(groupId);
            next.push(groupId);
        }
        if (!next.length) {
            const fallback = this._groups[0]?.id;
            if (fallback)
                next.push(fallback);
        }
        return next;
    }
    async resolveTargetGroup(groupId) {
        const existing = groupId ? this.getGroup(groupId) : undefined;
        if (existing)
            return existing;
        if (this._groups.length > 0) {
            const fallback = this.activeGroup ?? this._groups[0];
            this._activeGroupIds = [fallback.id];
            return fallback;
        }
        return await this.createGroup();
    }
    makeGroup(name, entries) {
        return {
            id: (0, crypto_1.randomUUID)(),
            name,
            createdAt: Date.now(),
            entries: entries.slice()
        };
    }
}
exports.BundleModel = BundleModel;
function sameGroupIds(left, right) {
    if (left.length !== right.length)
        return false;
    return left.every((groupId, index) => groupId === right[index]);
}
//# sourceMappingURL=model.js.map