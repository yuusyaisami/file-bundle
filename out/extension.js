"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.activate = activate;
exports.deactivate = deactivate;
const vscode = require("vscode");
const model_1 = require("./model");
const tree_1 = require("./tree");
const dnd_1 = require("./dnd");
const output_1 = require("./output");
const stats_1 = require("./stats");
async function activate(context) {
    // Store entries globally (not per-workspace) so the tool can be used anywhere.
    const model = new model_1.BundleModel(context.globalState);
    await model.load();
    const provider = new tree_1.BundleTreeDataProvider(model);
    const dnd = new dnd_1.BundleDragAndDropController(model);
    const treeView = vscode.window.createTreeView('fileBundleView', {
        treeDataProvider: provider,
        dragAndDropController: dnd,
        canSelectMany: true,
        showCollapseAll: false
    });
    const refreshSummary = createSummaryRefresher(treeView, model);
    context.subscriptions.push(treeView, provider, dnd);
    context.subscriptions.push(model.onDidChange(refreshSummary));
    context.subscriptions.push(treeView.onDidChangeSelection(async (event) => {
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
        if (!picked?.length)
            return;
        const group = await model.addUris(picked);
        if (!group)
            return;
        vscode.window.setStatusBarMessage(`File Bundle: Added ${picked.length} file(s) to "${group.name}"`, 2000);
    }), 
    // Add from Explorer context menu or editor tab.
    vscode.commands.registerCommand('fileBundle.addToBundle', async (uri, uris) => {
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
        if (!group)
            return;
        vscode.window.setStatusBarMessage(`File Bundle: Added ${targets.length} file(s) to "${group.name}"`, 2000);
        // Focus the File Bundle view after adding.
        vscode.commands.executeCommand('fileBundleView.focus');
    }), vscode.commands.registerCommand('fileBundle.createGroup', async () => {
        const name = await vscode.window.showInputBox({
            prompt: 'Bundle group name',
            value: model.getNextGroupName(),
            validateInput: value => value.trim() ? undefined : 'Name is required.'
        });
        if (typeof name !== 'string')
            return;
        const group = await model.createGroup(name);
        vscode.window.setStatusBarMessage(`File Bundle: Created "${group.name}"`, 2000);
        vscode.commands.executeCommand('fileBundleView.focus');
    }), vscode.commands.registerCommand('fileBundle.setActiveGroup', async (item) => {
        const group = item?.group ??
            await pickGroup(model, 'Set active bundle');
        if (!group)
            return;
        await model.setActiveGroup(group.id);
        vscode.window.setStatusBarMessage(`File Bundle: Active bundle is "${group.name}"`, 2000);
    }), vscode.commands.registerCommand('fileBundle.renameGroup', async (item) => {
        const group = item?.group ?? await pickGroup(model, 'Rename bundle group');
        if (!group)
            return;
        const name = await vscode.window.showInputBox({
            prompt: 'Bundle group name',
            value: group.name,
            validateInput: value => value.trim() ? undefined : 'Name is required.'
        });
        if (typeof name !== 'string')
            return;
        await model.renameGroup(group.id, name);
    }), vscode.commands.registerCommand('fileBundle.deleteGroup', async (item) => {
        const group = item?.group ?? await pickGroup(model, 'Delete bundle group');
        if (!group)
            return;
        const confirmed = await vscode.window.showWarningMessage(`Delete bundle "${group.name}" and remove its ${group.entries.length} file(s)?`, { modal: true }, 'Delete');
        if (confirmed !== 'Delete')
            return;
        await model.deleteGroup(group.id);
    }), vscode.commands.registerCommand('fileBundle.clear', async (item) => {
        const group = resolveGroup(model, item);
        if (!group) {
            vscode.window.showWarningMessage('File Bundle: No bundle group selected.');
            return;
        }
        await model.clear(group.id);
    }), vscode.commands.registerCommand('fileBundle.remove', async (item, items) => {
        const selected = (items?.length ? items : item ? [item] : treeView.selection)
            .filter((x) => x instanceof tree_1.BundleTreeItem);
        if (!selected.length)
            return;
        const byGroup = new Map();
        for (const selectedItem of selected) {
            const uris = byGroup.get(selectedItem.groupId) ?? [];
            uris.push(selectedItem.uri);
            byGroup.set(selectedItem.groupId, uris);
        }
        for (const [groupId, uris] of byGroup) {
            await model.removeUris(uris, groupId);
        }
    }), vscode.commands.registerCommand('fileBundle.generateOutput', async (item) => {
        const groups = resolveGroups(model, item);
        if (!groups.length) {
            vscode.window.showWarningMessage('File Bundle: No bundle group selected.');
            return;
        }
        const cfg = getConfig();
        const text = await buildBundledTextForGroups(groups, cfg);
        await (0, output_1.showOutput)(text, cfg);
    }), vscode.commands.registerCommand('fileBundle.copyOutput', async (item) => {
        const groups = resolveGroups(model, item);
        if (!groups.length) {
            vscode.window.showWarningMessage('File Bundle: No bundle group selected.');
            return;
        }
        const cfg = getConfig();
        const text = await buildBundledTextForGroups(groups, cfg);
        await vscode.env.clipboard.writeText(text);
        vscode.window.showInformationMessage(`File Bundle: copied ${formatGroupNames(groups)}.`);
    }), vscode.commands.registerCommand('fileBundle.exportOutput', async (item) => {
        const groups = resolveGroups(model, item);
        if (!groups.length) {
            vscode.window.showWarningMessage('File Bundle: No bundle group selected.');
            return;
        }
        const cfg = getConfig();
        const text = await buildBundledTextForGroups(groups, cfg);
        await (0, output_1.exportBundledText)(text);
    }), vscode.commands.registerCommand('fileBundle.copyBundle', async (item) => {
        const group = resolveGroup(model, item);
        if (!group) {
            vscode.window.showWarningMessage('File Bundle: No bundle group selected.');
            return;
        }
        const cfg = getConfig();
        const text = await (0, output_1.buildBundledText)(group.entries, cfg);
        await vscode.env.clipboard.writeText(text);
        vscode.window.showInformationMessage(`File Bundle: copied "${group.name}".`);
    }));
}
function getConfig() {
    const cfg = vscode.workspace.getConfiguration('fileBundle');
    return {
        maxBytesPerFile: cfg.get('maxBytesPerFile', 1_000_000),
        binaryMode: cfg.get('binaryMode', 'skip'),
        labelStyle: cfg.get('labelStyle', 'relative'),
        outputTarget: cfg.get('outputTarget', 'editor'),
        preamble: cfg.get('preamble', ''),
        postamble: cfg.get('postamble', '')
    };
}
function deactivate() { }
/**
 * Keep the TreeView message updated with a compact summary.
 * Uses a monotonically increasing token to ignore stale async results.
 */
function createSummaryRefresher(treeView, model) {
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
            const stats = await (0, stats_1.collectBundleStats)(entries);
            if (token !== runToken)
                return; // superseded by a later run
            treeView.message = `${groupCount} bundle group(s) | Active: ${formatGroupNames(activeGroups)} | ${(0, stats_1.formatBundleSummary)(stats)}`;
        }
        catch (err) {
            console.error('File Bundle: failed to update summary bar', err);
            if (token !== runToken)
                return;
            treeView.message = `${groupCount} bundle group(s) | Active: ${formatGroupNames(activeGroups)} | ${entries.length} file(s) | summary unavailable`;
        }
    };
}
function resolveGroup(model, item) {
    if (item instanceof tree_1.BundleGroupTreeItem) {
        return model.getGroup(item.group.id);
    }
    if (item instanceof tree_1.BundleTreeItem) {
        return model.getGroup(item.groupId);
    }
    return model.activeGroup;
}
function resolveGroups(model, item) {
    const group = resolveGroup(model, item);
    return group ? [group] : [...model.activeGroups];
}
function getGroupIdsFromNodes(items) {
    const seen = new Set();
    const groupIds = [];
    for (const item of items) {
        const groupId = item instanceof tree_1.BundleGroupTreeItem ? item.group.id : item instanceof tree_1.BundleTreeItem ? item.groupId : undefined;
        if (!groupId || seen.has(groupId))
            continue;
        seen.add(groupId);
        groupIds.push(groupId);
    }
    return groupIds;
}
function formatGroupNames(groups) {
    if (!groups.length)
        return 'No bundle selected';
    if (groups.length === 1)
        return groups[0].name;
    const names = groups.map(group => group.name);
    if (names.length <= 3)
        return `${names.join(', ')}`;
    return `${names.slice(0, 2).join(', ')} +${names.length - 2} more`;
}
function sameGroupIds(left, right) {
    if (left.length !== right.length)
        return false;
    return left.every((groupId, index) => groupId === right[index]);
}
async function buildBundledTextForGroups(groups, cfg) {
    if (groups.length === 1) {
        return await (0, output_1.buildBundledText)(groups[0].entries, cfg);
    }
    const { preamble, postamble, ...bodyCfg } = cfg;
    const chunks = [];
    if (preamble) {
        chunks.push(preamble.trimEnd());
    }
    for (const group of groups) {
        const text = await (0, output_1.buildBundledText)(group.entries, { ...bodyCfg, preamble: '', postamble: '' });
        const chunk = text.trim();
        chunks.push(`# ${group.name}\n\n${chunk || '[no files]'}`);
    }
    if (postamble) {
        chunks.push(postamble.trimStart());
    }
    return chunks.join('\n\n');
}
async function pickGroup(model, placeHolder) {
    if (!model.groups.length) {
        vscode.window.showWarningMessage('File Bundle: No bundle groups yet.');
        return undefined;
    }
    const picked = await vscode.window.showQuickPick(model.groups.map(group => ({
        label: group.name,
        description: `${group.entries.length} file(s)${model.activeGroupIds.includes(group.id) ? ' • active' : ''}`,
        group
    })), { placeHolder });
    return picked?.group;
}
//# sourceMappingURL=extension.js.map