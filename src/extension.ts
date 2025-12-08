import * as vscode from 'vscode';
import { BundleModel } from './model';
import { BundleTreeDataProvider, BundleTreeItem } from './tree';
import { BundleDragAndDropController } from './dnd';
import { buildBundledText, exportBundledText, showOutput, OutputConfig } from './output';
import { collectBundleStats, formatBundleSummary } from './stats';

export async function activate(context: vscode.ExtensionContext) {
  // Store entries globally (not per-workspace) so the tool can be used anywhere.
  const model = new BundleModel(context.globalState);
  await model.load();

  const provider = new BundleTreeDataProvider(model);
  const dnd = new BundleDragAndDropController(model);

  const treeView = vscode.window.createTreeView<BundleTreeItem>('fileBundleView', {
    treeDataProvider: provider,
    dragAndDropController: dnd,
    canSelectMany: true,
    showCollapseAll: false
  });

  const refreshSummary = createSummaryRefresher(treeView, model);

  context.subscriptions.push(treeView, provider, dnd);
  context.subscriptions.push(model.onDidChange(refreshSummary));
  await refreshSummary();

  context.subscriptions.push(
    // Add via file picker dialog.
    vscode.commands.registerCommand('fileBundle.addFiles', async () => {
      const picked = await vscode.window.showOpenDialog({
        canSelectMany: true,
        canSelectFiles: true,
        canSelectFolders: false,
        openLabel: 'Add'
      });
      if (!picked?.length) return;
      await model.addUris(picked);
      vscode.window.setStatusBarMessage(`File Bundle: Added ${picked.length} file(s)`, 2000);
    }),

    // Add from Explorer context menu or editor tab.
    vscode.commands.registerCommand('fileBundle.addToBundle', async (uri?: vscode.Uri, uris?: vscode.Uri[]) => {
      // Support Explorer multi-select.
      const targets = uris?.length ? uris : uri ? [uri] : [];
      
      // If invoked without arguments, fall back to the active editor.
      if (targets.length === 0) {
        const activeUri = vscode.window.activeTextEditor?.document.uri;
        if (activeUri && activeUri.scheme === 'file') {
          targets.push(activeUri);
        }
      }

      if (targets.length === 0) {
        vscode.window.showWarningMessage('File Bundle: No file selected.');
        return;
      }

      await model.addUris(targets);
      vscode.window.setStatusBarMessage(`File Bundle: Added ${targets.length} file(s)`, 2000);
      
      // Focus the File Bundle view after adding.
      vscode.commands.executeCommand('fileBundleView.focus');
    }),

    vscode.commands.registerCommand('fileBundle.clear', async () => {
      await model.clear();
    }),

    vscode.commands.registerCommand('fileBundle.remove', async (item?: BundleTreeItem, items?: BundleTreeItem[]) => {
      const selected =
        (items?.length ? items : item ? [item] : treeView.selection)
          .filter((x): x is BundleTreeItem => x instanceof BundleTreeItem);

      if (!selected.length) return;
      await model.removeUris(selected.map(x => x.uri));
    }),

    vscode.commands.registerCommand('fileBundle.generateOutput', async () => {
      const cfg = getConfig();
      const text = await buildBundledText(model.entries, cfg);
      await showOutput(text, cfg);
    }),

    vscode.commands.registerCommand('fileBundle.copyOutput', async () => {
      const cfg = getConfig();
      const text = await buildBundledText(model.entries, cfg);
      await vscode.env.clipboard.writeText(text);
      vscode.window.showInformationMessage(`File Bundle: copied ${model.entries.length} file(s).`);
    }),

    vscode.commands.registerCommand('fileBundle.exportOutput', async () => {
      const cfg = getConfig();
      const text = await buildBundledText(model.entries, cfg);
      await exportBundledText(text);
    })
  );
}

function getConfig(): OutputConfig {
  const cfg = vscode.workspace.getConfiguration('fileBundle');
  return {
    maxBytesPerFile: cfg.get<number>('maxBytesPerFile', 1_000_000),
    binaryMode: cfg.get<'skip' | 'base64'>('binaryMode', 'skip'),
    labelStyle: cfg.get<'relative' | 'basename' | 'full'>('labelStyle', 'relative'),
    outputTarget: cfg.get<'editor' | 'outputChannel'>('outputTarget', 'editor'),
    preamble: cfg.get<string>('preamble', ''),
    postamble: cfg.get<string>('postamble', '')
  };
}

export function deactivate() {}

/**
 * Keep the TreeView message updated with a compact summary.
 * Uses a monotonically increasing token to ignore stale async results.
 */
function createSummaryRefresher(
  treeView: vscode.TreeView<BundleTreeItem>,
  model: BundleModel
): () => Promise<void> {
  let token = 0;

  return async () => {
    const runToken = ++token;
    const entries = model.entries.slice();

    if (!entries.length) {
      treeView.message = formatBundleSummary({ fileCount: 0, totalBytes: 0, totalChars: 0, totalLines: 0, skipped: 0 });
      return;
    }

    treeView.message = `Calculating stats for ${entries.length} file(s)...`;

    try {
      const stats = await collectBundleStats(entries);
      if (token !== runToken) return; // superseded by a later run
      treeView.message = formatBundleSummary(stats);
    } catch (err) {
      console.error('File Bundle: failed to update summary bar', err);
      if (token !== runToken) return;
      treeView.message = `${entries.length} file(s) | stats unavailable`;
    }
  };
}
