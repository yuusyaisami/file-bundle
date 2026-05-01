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
exports.BundleTreeDataProvider = exports.BundleTreeItem = void 0;
const vscode = __importStar(require("vscode"));
const path = __importStar(require("path"));
class BundleTreeItem extends vscode.TreeItem {
    uri;
    constructor(uri) {
        // Use the file name as the label.
        const fileName = path.basename(uri.fsPath);
        super(fileName, vscode.TreeItemCollapsibleState.None);
        this.uri = uri;
        this.id = uri.toString();
        this.resourceUri = uri; // VS Code applies file icons automatically.
        this.contextValue = 'fileBundleItem';
        this.command = { command: 'vscode.open', title: 'Open', arguments: [uri] };
        this.tooltip = uri.fsPath;
        // Show the parent folder in the description for quick context.
        const rel = vscode.workspace.asRelativePath(uri, false);
        if (rel !== uri.fsPath) {
            const dir = path.dirname(rel);
            this.description = dir === '.' ? '' : dir;
        }
        else {
            this.description = path.dirname(uri.fsPath);
        }
    }
}
exports.BundleTreeItem = BundleTreeItem;
class BundleTreeDataProvider {
    model;
    _onDidChangeTreeData = new vscode.EventEmitter();
    onDidChangeTreeData = this._onDidChangeTreeData.event;
    sub;
    constructor(model) {
        this.model = model;
        this.sub = model.onDidChange(() => this._onDidChangeTreeData.fire());
    }
    dispose() {
        this.sub.dispose();
        this._onDidChangeTreeData.dispose();
    }
    getTreeItem(element) {
        return element;
    }
    getChildren() {
        // Keep the insertion order visible.
        return this.model.entries
            .slice()
            .sort((a, b) => a.addedAt - b.addedAt)
            .map(e => new BundleTreeItem(vscode.Uri.parse(e.uri)));
    }
}
exports.BundleTreeDataProvider = BundleTreeDataProvider;
//# sourceMappingURL=tree.js.map