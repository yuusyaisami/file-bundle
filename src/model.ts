import * as vscode from 'vscode';
import { normalizeFsKey } from './util';

const STORAGE_KEY = 'fileBundle.entries.v2';

export type StoredEntry = {
  uri: string;      // Uri.toString()
  key: string;      // normalized fsPath key (dedupe)
  addedAt: number;  // epoch ms
};

export class BundleModel {
  private _entries: StoredEntry[] = [];
  private readonly _onDidChange = new vscode.EventEmitter<void>();
  public readonly onDidChange = this._onDidChange.event;

  constructor(private readonly state: vscode.Memento) {}

  get entries(): readonly StoredEntry[] { return this._entries; }

  async load(): Promise<void> {
    this._entries = this.state.get<StoredEntry[]>(STORAGE_KEY, []);
    this._onDidChange.fire();
  }

  private async save(): Promise<void> {
    await this.state.update(STORAGE_KEY, this._entries);
    this._onDidChange.fire();
  }

  async clear(): Promise<void> {
    this._entries = [];
    await this.save();
  }

  async addUris(uris: readonly vscode.Uri[]): Promise<void> {
    const now = Date.now();
    const seen = new Set(this._entries.map(e => e.key));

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

      this._entries.push({ uri: u.toString(), key, addedAt: now });
      seen.add(key);
    }

    await this.save();
  }

  async removeUris(uris: readonly vscode.Uri[]): Promise<void> {
    const remove = new Set(uris.map(u => normalizeFsKey(u.fsPath)));
    this._entries = this._entries.filter(e => !remove.has(e.key));
    await this.save();
  }
}
