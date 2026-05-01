import * as vscode from 'vscode';
import { normalizeFsKey } from './util';

const STORAGE_KEY = 'fileBundle.groups.v1';
const LEGACY_STORAGE_KEY = 'fileBundle.entries.v2';

export type StoredEntry = {
  uri: string;      // Uri.toString()
  key: string;      // normalized fsPath key (dedupe)
  addedAt: number;  // epoch ms
};

export type StoredGroup = {
  id: string;
  name: string;
  createdAt: number;
  entries: StoredEntry[];
};

type StoredState = {
  activeGroupId?: string;
  groups: StoredGroup[];
};

export class BundleModel {
  private _groups: StoredGroup[] = [];
  private _activeGroupId: string | undefined;
  private readonly _onDidChange = new vscode.EventEmitter<void>();
  public readonly onDidChange = this._onDidChange.event;

  constructor(private readonly state: vscode.Memento) {}

  get groups(): readonly StoredGroup[] { return this._groups; }
  get activeGroupId(): string | undefined { return this._activeGroupId; }
  get activeGroup(): StoredGroup | undefined {
    return this._activeGroupId ? this.getGroup(this._activeGroupId) : undefined;
  }
  get entries(): readonly StoredEntry[] { return this.activeGroup?.entries ?? []; }

  async load(): Promise<void> {
    const stored = this.state.get<StoredState | undefined>(STORAGE_KEY);
    if (stored?.groups?.length) {
      this._groups = stored.groups;
      this._activeGroupId = this.resolveActiveGroupId(stored.activeGroupId);
      this._onDidChange.fire();
      return;
    }

    const legacyEntries = this.state.get<StoredEntry[]>(LEGACY_STORAGE_KEY, []);
    if (legacyEntries.length) {
      const group = this.makeGroup(this.getNextGroupName(), legacyEntries);
      this._groups = [group];
      this._activeGroupId = group.id;
      await this.save();
      await this.state.update(LEGACY_STORAGE_KEY, undefined);
      return;
    }

    this._groups = [];
    this._activeGroupId = undefined;
    this._onDidChange.fire();
  }

  private async save(): Promise<void> {
    await this.state.update(STORAGE_KEY, {
      activeGroupId: this._activeGroupId,
      groups: this._groups
    } satisfies StoredState);
    this._onDidChange.fire();
  }

  getGroup(groupId: string): StoredGroup | undefined {
    return this._groups.find(group => group.id === groupId);
  }

  getNextGroupName(): string {
    let index = 1;
    const existing = new Set(this._groups.map(group => group.name));
    while (existing.has(`Bundle ${index}`)) {
      index++;
    }
    return `Bundle ${index}`;
  }

  async createGroup(name?: string): Promise<StoredGroup> {
    const group = this.makeGroup(name?.trim() || this.getNextGroupName(), []);
    this._groups.push(group);
    this._activeGroupId = group.id;
    await this.save();
    return group;
  }

  async renameGroup(groupId: string, name: string): Promise<void> {
    const group = this.getGroup(groupId);
    const nextName = name.trim();
    if (!group || !nextName) return;

    group.name = nextName;
    await this.save();
  }

  async setActiveGroup(groupId: string): Promise<void> {
    if (!this.getGroup(groupId) || this._activeGroupId === groupId) return;
    this._activeGroupId = groupId;
    await this.save();
  }

  async deleteGroup(groupId: string): Promise<void> {
    const index = this._groups.findIndex(group => group.id === groupId);
    if (index < 0) return;

    this._groups.splice(index, 1);
    if (this._activeGroupId === groupId) {
      this._activeGroupId = this._groups[Math.min(index, this._groups.length - 1)]?.id;
    }
    await this.save();
  }

  async clear(groupId = this._activeGroupId): Promise<void> {
    const group = groupId ? this.getGroup(groupId) : undefined;
    if (!group) return;
    group.entries = [];
    await this.save();
  }

  async addUris(uris: readonly vscode.Uri[], groupId = this._activeGroupId): Promise<StoredGroup | undefined> {
    const group = await this.resolveTargetGroup(groupId);
    if (!group) return undefined;

    const now = Date.now();
    const seen = new Set(group.entries.map(e => e.key));

    for (const u of uris) {
      if (u.scheme !== 'file') continue;

      // Only keep existing files (skip folders).
      try {
        const stat = await vscode.workspace.fs.stat(u);
        if (stat.type & vscode.FileType.Directory) continue;
      } catch {
        continue;
      }

      const key = normalizeFsKey(u.fsPath);
      if (seen.has(key)) continue;

      group.entries.push({ uri: u.toString(), key, addedAt: now });
      seen.add(key);
    }

    await this.save();
    return group;
  }

  async removeUris(uris: readonly vscode.Uri[], groupId = this._activeGroupId): Promise<void> {
    const group = groupId ? this.getGroup(groupId) : undefined;
    if (!group) return;

    const remove = new Set(uris.map(u => normalizeFsKey(u.fsPath)));
    group.entries = group.entries.filter(e => !remove.has(e.key));
    await this.save();
  }

  private resolveActiveGroupId(groupId: string | undefined): string | undefined {
    if (groupId && this.getGroup(groupId)) return groupId;
    return this._groups[0]?.id;
  }

  private async resolveTargetGroup(groupId: string | undefined): Promise<StoredGroup | undefined> {
    const existing = groupId ? this.getGroup(groupId) : undefined;
    if (existing) return existing;

    if (this._groups.length > 0) {
      const fallback = this.activeGroup ?? this._groups[0];
      this._activeGroupId = fallback.id;
      return fallback;
    }

    return await this.createGroup();
  }

  private makeGroup(name: string, entries: StoredEntry[]): StoredGroup {
    return {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      name,
      createdAt: Date.now(),
      entries: entries.slice()
    };
  }
}
