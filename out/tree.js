"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BundleTreeDataProvider = exports.BundleTreeItem = exports.BundleGroupTreeItem = void 0;
const vscode = require("vscode");
const path = require("path");
class BundleGroupTreeItem extends vscode.TreeItem {
    group;
    constructor(group, active) {
        super(group.name, active ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.Collapsed);
        this.group = group;
        this.id = `group:${group.id}`;
        this.contextValue = 'fileBundleGroup';
        this.tooltip = `${group.name}\n${group.entries.length} file(s)`;
        this.description = `${group.entries.length} file(s)${active ? ' • active' : ''}`;
        this.command = { command: 'fileBundle.setActiveGroup', title: 'Set Active Bundle', arguments: [this] };
    }
}
exports.BundleGroupTreeItem = BundleGroupTreeItem;
class BundleTreeItem extends vscode.TreeItem {
    groupId;
    uri;
    constructor(groupId, uri) {
        // Use the file name as the label.
        const fileName = path.basename(uri.fsPath);
        super(fileName, vscode.TreeItemCollapsibleState.None);
        this.groupId = groupId;
        this.uri = uri;
        this.id = `file:${groupId}:${uri.toString()}`;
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
    getChildren(element) {
        if (!element) {
            return this.model.groups
                .slice()
                .sort((a, b) => a.createdAt - b.createdAt)
                .map(group => new BundleGroupTreeItem(group, group.id === this.model.activeGroupId));
        }
        if (element instanceof BundleGroupTreeItem) {
            return element.group.entries
                .slice()
                .sort((a, b) => a.addedAt - b.addedAt)
                .map(entry => new BundleTreeItem(element.group.id, vscode.Uri.parse(entry.uri)));
        }
        return [];
    }
}
exports.BundleTreeDataProvider = BundleTreeDataProvider;
//# sourceMappingURL=tree.js.map