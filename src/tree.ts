import * as vscode from 'vscode';
import * as path from 'path';
import { BundleModel, StoredEntry } from './model';

export class BundleTreeItem extends vscode.TreeItem {
  constructor(public readonly uri: vscode.Uri) {
    // Use the file name as the label.
    const fileName = path.basename(uri.fsPath);
    super(fileName, vscode.TreeItemCollapsibleState.None);
    
    this.id = uri.toString();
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

export class BundleTreeDataProvider implements vscode.TreeDataProvider<BundleTreeItem>, vscode.Disposable {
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

  getTreeItem(element: BundleTreeItem): vscode.TreeItem {
    return element;
  }

  getChildren(): vscode.ProviderResult<BundleTreeItem[]> {
    // Keep the insertion order visible.
    return this.model.entries
      .slice()
      .sort((a, b) => a.addedAt - b.addedAt)
      .map(e => new BundleTreeItem(vscode.Uri.parse(e.uri)));
  }
}
