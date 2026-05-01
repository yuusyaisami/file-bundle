import * as vscode from 'vscode';
import { BundleModel, StoredGroup } from './model';
import { BundleGroupTreeItem, BundleTreeDataProvider, BundleTreeItem, BundleTreeNode } from './tree';
import { BundleDragAndDropController } from './dnd';
import { buildBundledText, exportBundledText, showOutput, OutputConfig } from './output';
import { collectBundleStats, formatBundleSummary } from './stats';

export async function activate(context: vscode.ExtensionContext) {
  // Store entries globally (not per-workspace) so the tool can be used anywhere.
  const model = new BundleModel(context.globalState);
  await model.load();

  const provider = new BundleTreeDataProvider(model);
  const dnd = new BundleDragAndDropController(model);

  const treeView = vscode.window.createTreeView<BundleTreeNode>('fileBundleView', {
    treeDataProvider: provider,
    dragAndDropController: dnd,
    canSelectMany: true,
    showCollapseAll: false
  });

  const refreshSummary = createSummaryRefresher(treeView, model);

  context.subscriptions.push(treeView, provider, dnd);
  context.subscriptions.push(model.onDidChange(refreshSummary));
  context.subscriptions.push(treeView.onDidChangeSelection(async event => {
    const selectedGroupIds = getGroupIdsFromNodes(event.selection);
    if (selectedGroupIds.length && !sameGroupIds(selectedGroupIds, model.activeGroupIds)) {
      await model.setActiveGroups(selectedGroupIds);
    }
  }));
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
      const group = await model.addUris(picked);
      if (!group) return;
      vscode.window.setStatusBarMessage(`File Bundle: Added ${picked.length} file(s) to "${group.name}"`, 2000);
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

      const group = await model.addUris(targets);
      if (!group) return;
      vscode.window.setStatusBarMessage(`File Bundle: Added ${targets.length} file(s) to "${group.name}"`, 2000);
      
      // Focus the File Bundle view after adding.
      vscode.commands.executeCommand('fileBundleView.focus');
    }),

    vscode.commands.registerCommand('fileBundle.createGroup', async () => {
      const name = await vscode.window.showInputBox({
        prompt: 'Bundle group name',
        value: model.getNextGroupName(),
        validateInput: value => value.trim() ? undefined : 'Name is required.'
      });
      if (typeof name !== 'string') return;

      const group = await model.createGroup(name);
      vscode.window.setStatusBarMessage(`File Bundle: Created "${group.name}"`, 2000);
      vscode.commands.executeCommand('fileBundleView.focus');
    }),

    vscode.commands.registerCommand('fileBundle.setActiveGroup', async (item?: BundleGroupTreeItem) => {
      const group =
        item?.group ??
        await pickGroup(model, 'Set active bundle');
      if (!group) return;

      await model.setActiveGroup(group.id);
      vscode.window.setStatusBarMessage(`File Bundle: Active bundle is "${group.name}"`, 2000);
    }),

    vscode.commands.registerCommand('fileBundle.renameGroup', async (item?: BundleGroupTreeItem) => {
      const group = item?.group ?? await pickGroup(model, 'Rename bundle group');
      if (!group) return;

      const name = await vscode.window.showInputBox({
        prompt: 'Bundle group name',
        value: group.name,
        validateInput: value => value.trim() ? undefined : 'Name is required.'
      });
      if (typeof name !== 'string') return;

      await model.renameGroup(group.id, name);
    }),

    vscode.commands.registerCommand('fileBundle.deleteGroup', async (item?: BundleGroupTreeItem) => {
      const group = item?.group ?? await pickGroup(model, 'Delete bundle group');
      if (!group) return;

      const confirmed = await vscode.window.showWarningMessage(
        `Delete bundle "${group.name}" and remove its ${group.entries.length} file(s)?`,
        { modal: true },
        'Delete'
      );
      if (confirmed !== 'Delete') return;

      await model.deleteGroup(group.id);
    }),

    vscode.commands.registerCommand('fileBundle.clear', async (item?: BundleGroupTreeItem | BundleTreeItem) => {
      const group = resolveGroup(model, item);
      if (!group) {
        vscode.window.showWarningMessage('File Bundle: No bundle group selected.');
        return;
      }
      await model.clear(group.id);
    }),

    vscode.commands.registerCommand('fileBundle.remove', async (item?: BundleTreeItem, items?: BundleTreeItem[]) => {
      const selected =
        (items?.length ? items : item ? [item] : treeView.selection)
          .filter((x): x is BundleTreeItem => x instanceof BundleTreeItem);

      if (!selected.length) return;

      const byGroup = new Map<string, vscode.Uri[]>();
      for (const selectedItem of selected) {
        const uris = byGroup.get(selectedItem.groupId) ?? [];
        uris.push(selectedItem.uri);
        byGroup.set(selectedItem.groupId, uris);
      }

      for (const [groupId, uris] of byGroup) {
        await model.removeUris(uris, groupId);
      }
    }),

    vscode.commands.registerCommand('fileBundle.generateOutput', async (item?: BundleGroupTreeItem | BundleTreeItem) => {
      const groups = resolveGroups(model, item);
      if (!groups.length) {
        vscode.window.showWarningMessage('File Bundle: No bundle group selected.');
        return;
      }
      const cfg = getConfig();
      const text = await buildBundledTextForGroups(groups, cfg);
      await showOutput(text, cfg);
    }),

    vscode.commands.registerCommand('fileBundle.copyOutput', async (item?: BundleGroupTreeItem | BundleTreeItem) => {
      const groups = resolveGroups(model, item);
      if (!groups.length) {
        vscode.window.showWarningMessage('File Bundle: No bundle group selected.');
        return;
      }
      const cfg = getConfig();
      const text = await buildBundledTextForGroups(groups, cfg);
      await vscode.env.clipboard.writeText(text);
      vscode.window.showInformationMessage(`File Bundle: copied ${formatGroupNames(groups)}.`);
    }),

    vscode.commands.registerCommand('fileBundle.exportOutput', async (item?: BundleGroupTreeItem | BundleTreeItem) => {
      const groups = resolveGroups(model, item);
      if (!groups.length) {
        vscode.window.showWarningMessage('File Bundle: No bundle group selected.');
        return;
      }
      const cfg = getConfig();
      const text = await buildBundledTextForGroups(groups, cfg);
      await exportBundledText(text);
    }),

    vscode.commands.registerCommand('fileBundle.copyBundle', async (item?: BundleGroupTreeItem | BundleTreeItem) => {
      const group = resolveGroup(model, item);
      if (!group) {
        vscode.window.showWarningMessage('File Bundle: No bundle group selected.');
        return;
      }
      const cfg = getConfig();
      const text = await buildBundledText(group.entries, cfg);
      await vscode.env.clipboard.writeText(text);
      vscode.window.showInformationMessage(`File Bundle: copied "${group.name}".`);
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
  treeView: vscode.TreeView<BundleTreeNode>,
  model: BundleModel
): () => Promise<void> {
  let token = 0;

  return async () => {
    const runToken = ++token;
    const groupCount = model.groups.length;
    const activeGroups = model.activeGroups;
    const entries = activeGroups.flatMap(group => group.entries);

    if (!groupCount) {
      treeView.message = 'No bundle groups yet. Create one from the toolbar, then drag files in or use Add Files.';
      return;
    }

    if (!activeGroups.length) {
      treeView.message = `${groupCount} bundle group(s) | Pick one or more groups to make active.`;
      return;
    }

    if (!entries.length) {
      treeView.message = `${groupCount} bundle group(s) | Active: ${formatGroupNames(activeGroups)} | Empty. Drop files here or use Add Files.`;
      return;
    }

    treeView.message = `${groupCount} bundle group(s) | Active: ${formatGroupNames(activeGroups)} | Calculating bundle summary...`;

    try {
      const stats = await collectBundleStats(entries);
      if (token !== runToken) return; // superseded by a later run
      treeView.message = `${groupCount} bundle group(s) | Active: ${formatGroupNames(activeGroups)} | ${formatBundleSummary(stats)}`;
    } catch (err) {
      console.error('File Bundle: failed to update summary bar', err);
      if (token !== runToken) return;
      treeView.message = `${groupCount} bundle group(s) | Active: ${formatGroupNames(activeGroups)} | ${entries.length} file(s) | summary unavailable`;
    }
  };
}

function resolveGroup(model: BundleModel, item?: BundleGroupTreeItem | BundleTreeItem): StoredGroup | undefined {
  if (item instanceof BundleGroupTreeItem) {
    return model.getGroup(item.group.id);
  }
  if (item instanceof BundleTreeItem) {
    return model.getGroup(item.groupId);
  }
  return model.activeGroup;
}

function resolveGroups(model: BundleModel, item?: BundleGroupTreeItem | BundleTreeItem): StoredGroup[] {
  const group = resolveGroup(model, item);
  return group ? [group] : [...model.activeGroups];
}

function getGroupIdsFromNodes(items: readonly BundleTreeNode[]): string[] {
  const seen = new Set<string>();
  const groupIds: string[] = [];

  for (const item of items) {
    const groupId = item instanceof BundleGroupTreeItem ? item.group.id : item instanceof BundleTreeItem ? item.groupId : undefined;
    if (!groupId || seen.has(groupId)) continue;
    seen.add(groupId);
    groupIds.push(groupId);
  }

  return groupIds;
}

function formatGroupNames(groups: readonly StoredGroup[]): string {
  if (!groups.length) return 'No bundle selected';
  if (groups.length === 1) return groups[0]!.name;

  const names = groups.map(group => group.name);
  if (names.length <= 3) return `${names.join(', ')}`;
  return `${names.slice(0, 2).join(', ')} +${names.length - 2} more`;
}

function sameGroupIds(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) return false;
  return left.every((groupId, index) => groupId === right[index]);
}

async function buildBundledTextForGroups(groups: readonly StoredGroup[], cfg: OutputConfig): Promise<string> {
  if (groups.length === 1) {
    return await buildBundledText(groups[0]!.entries, cfg);
  }

  const { preamble, postamble, ...bodyCfg } = cfg;
  const chunks: string[] = [];

  if (preamble) {
    chunks.push(preamble.trimEnd());
  }

  for (const group of groups) {
    const text = await buildBundledText(group.entries, { ...bodyCfg, preamble: '', postamble: '' });
    const chunk = text.trim();
    chunks.push(`# ${group.name}\n\n${chunk || '[no files]'}`);
  }

  if (postamble) {
    chunks.push(postamble.trimStart());
  }

  return chunks.join('\n\n');
}

async function pickGroup(model: BundleModel, placeHolder: string): Promise<StoredGroup | undefined> {
  if (!model.groups.length) {
    vscode.window.showWarningMessage('File Bundle: No bundle groups yet.');
    return undefined;
  }

  const picked = await vscode.window.showQuickPick(
    model.groups.map(group => ({
      label: group.name,
      description: `${group.entries.length} file(s)${model.activeGroupIds.includes(group.id) ? ' • active' : ''}`,
      group
    })),
    { placeHolder }
  );

  return picked?.group;
}
