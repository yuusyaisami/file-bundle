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
        this.iconPath = new vscode.ThemeIcon(active ? 'check' : 'folder');
        this.tooltip = `${group.name}\n${active ? 'Active bundle' : 'Inactive bundle'}\n${group.entries.length} file(s)\nClick to activate. Ctrl/Cmd+click to activate several.`;
        this.description = active ? `Active | ${group.entries.length} file(s)` : `${group.entries.length} file(s)`;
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
                .map(group => new BundleGroupTreeItem(group, this.model.activeGroupIds.includes(group.id)));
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