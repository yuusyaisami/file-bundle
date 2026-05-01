"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.BundleModel = void 0;
const vscode = __importStar(require("vscode"));
const util_1 = require("./util");
const STORAGE_KEY = 'fileBundle.entries.v2';
class BundleModel {
    state;
    _entries = [];
    _onDidChange = new vscode.EventEmitter();
    onDidChange = this._onDidChange.event;
    constructor(state) {
        this.state = state;
    }
    get entries() { return this._entries; }
    async load() {
        this._entries = this.state.get(STORAGE_KEY, []);
        this._onDidChange.fire();
    }
    async save() {
        await this.state.update(STORAGE_KEY, this._entries);
        this._onDidChange.fire();
    }
    async clear() {
        this._entries = [];
        await this.save();
    }
    async addUris(uris) {
        const now = Date.now();
        const seen = new Set(this._entries.map(e => e.key));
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
            this._entries.push({ uri: u.toString(), key, addedAt: now });
            seen.add(key);
        }
        await this.save();
    }
    async removeUris(uris) {
        const remove = new Set(uris.map(u => (0, util_1.normalizeFsKey)(u.fsPath)));
        this._entries = this._entries.filter(e => !remove.has(e.key));
        await this.save();
    }
}
exports.BundleModel = BundleModel;
//# sourceMappingURL=model.js.map