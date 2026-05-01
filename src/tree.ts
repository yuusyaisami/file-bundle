import * as vscode from 'vscode';
import * as path from 'path';
import { BundleModel, StoredGroup } from './model';

export class BundleGroupTreeItem extends vscode.TreeItem {
  constructor(public readonly group: StoredGroup, active: boolean) {
    super(group.name, active ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.Collapsed);

    this.id = `group:${group.id}`;
    this.contextValue = 'fileBundleGroup';
    this.iconPath = new vscode.ThemeIcon(active ? 'check' : 'folder');
    this.tooltip = `${group.name}\n${active ? 'Active bundle' : 'Inactive bundle'}\n${group.entries.length} file(s)\nClick to activate. Ctrl/Cmd+click to activate several.`;
    this.description = active ? `Active | ${group.entries.length} file(s)` : `${group.entries.length} file(s)`;
  }
}

export class BundleTreeItem extends vscode.TreeItem {
  constructor(public readonly groupId: string, public readonly uri: vscode.Uri) {
    // Use the file name as the label.
    const fileName = path.basename(uri.fsPath);
    super(fileName, vscode.TreeItemCollapsibleState.None);
    
    this.id = `file:${groupId}:${uri.toString()}`;
    this.resourceUri = uri;  // VS Code applies file icons automatically.
    this.contextValue = 'fileBundleItem';
    this.command = { command: 'vscode.open', title: 'Open', arguments: [uri] };
    this.tooltip = uri.fsPath;
    
    // Show the parent folder in the description for quick context.
    const rel = vscode.workspace.asRelativePath(uri, false);
    if (rel !== uri.fsPath) {
      const dir = path.dirname(rel);
      this.description = dir === '.' ? '' : dir;
    } else {
      this.description = path.dirname(uri.fsPath);
    }
  }
}

export type BundleTreeNode = BundleGroupTreeItem | BundleTreeItem;

export class BundleTreeDataProvider implements vscode.TreeDataProvider<BundleTreeNode>, vscode.Disposable {
  private readonly _onDidChangeTreeData = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;
  private readonly sub: vscode.Disposable;

  constructor(private readonly model: BundleModel) {
    this.sub = model.onDidChange(() => this._onDidChangeTreeData.fire());
  }

  dispose(): void {
    this.sub.dispose();
    this._onDidChangeTreeData.dispose();
  }

  getTreeItem(element: BundleTreeNode): vscode.TreeItem {
    return element;
  }

  getChildren(element?: BundleTreeNode): vscode.ProviderResult<BundleTreeNode[]> {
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
