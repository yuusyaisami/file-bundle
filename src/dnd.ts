import * as vscode from 'vscode';
import { BundleModel } from './model';
import { BundleGroupTreeItem, BundleTreeItem, BundleTreeNode } from './tree';

/** Drag-and-drop controller for the native TreeView. */
export class BundleDragAndDropController implements vscode.TreeDragAndDropController<BundleTreeNode> {
  // Accepted MIME types. resourceurls is used internally by VS Code Explorer.
  dropMimeTypes = [
    'text/uri-list',                                    // Drag from VS Code Explorer
    'application/vnd.code.tree.explorerResourceSource', // Explorer tree source
    'files',                                            // External files (desktop, Finder, etc.)
  ];
  dragMimeTypes: string[] = [];

  constructor(private readonly model: BundleModel) {}

  dispose(): void {
    // nothing to clean up; method present to satisfy interface
  }

  async handleDrop(
    target: BundleTreeNode | undefined,
    dataTransfer: vscode.DataTransfer,
    _token: vscode.CancellationToken
  ): Promise<void> {
    const uris: vscode.Uri[] = [];
    const seen = new Set<string>();

    // 1) text/uri-list (primary MIME from VS Code Explorer)
    const uriList = dataTransfer.get('text/uri-list');
    if (uriList) {
      const text = await uriList.asString();
      for (const u of parseUriList(text)) {
        pushUnique(u);
      }
    }

    // 2) "files" from external drag sources
    dataTransfer.forEach((item: vscode.DataTransferItem) => {
      const f = item.asFile();
      if (f?.uri) {
        pushUnique(f.uri);
      }
    });

    if (!uris.length) {
      vscode.window.showWarningMessage('File Bundle: No files detected in drop.');
      return;
    }

    const targetGroupId =
      target instanceof BundleGroupTreeItem ? target.group.id :
      target instanceof BundleTreeItem ? target.groupId :
      this.model.activeGroupId;

    const group = await this.model.addUris(uris, targetGroupId);
    if (!group) return;
    vscode.window.setStatusBarMessage(`File Bundle: Added ${uris.length} file(s) to "${group.name}"`, 2000);

    function pushUnique(u: vscode.Uri) {
      if (u.scheme !== 'file') return;
      const k = u.toString().toLowerCase();
      if (seen.has(k)) return;
      seen.add(k);
      uris.push(u);
    }
  }
}

function parseUriList(text: string): vscode.Uri[] {
  const out: vscode.Uri[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    out.push(toUriBestEffort(line));
  }
  return out;
}

function toUriBestEffort(s: string): vscode.Uri {
  if (s.includes('://')) {
    try { return vscode.Uri.parse(s); } catch { /* fallthrough */ }
  }
  return vscode.Uri.file(s);
}
