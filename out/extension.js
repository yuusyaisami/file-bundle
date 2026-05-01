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
exports.activate = activate;
exports.deactivate = deactivate;
const vscode = __importStar(require("vscode"));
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
        await model.addUris(picked);
        vscode.window.setStatusBarMessage(`File Bundle: Added ${picked.length} file(s)`, 2000);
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
        await model.addUris(targets);
        vscode.window.setStatusBarMessage(`File Bundle: Added ${targets.length} file(s)`, 2000);
        // Focus the File Bundle view after adding.
        vscode.commands.executeCommand('fileBundleView.focus');
    }), vscode.commands.registerCommand('fileBundle.clear', async () => {
        await model.clear();
    }), vscode.commands.registerCommand('fileBundle.remove', async (item, items) => {
        const selected = (items?.length ? items : item ? [item] : treeView.selection)
            .filter((x) => x instanceof tree_1.BundleTreeItem);
        if (!selected.length)
            return;
        await model.removeUris(selected.map(x => x.uri));
    }), vscode.commands.registerCommand('fileBundle.generateOutput', async () => {
        const cfg = getConfig();
        const text = await (0, output_1.buildBundledText)(model.entries, cfg);
        await (0, output_1.showOutput)(text, cfg);
    }), vscode.commands.registerCommand('fileBundle.copyOutput', async () => {
        const cfg = getConfig();
        const text = await (0, output_1.buildBundledText)(model.entries, cfg);
        await vscode.env.clipboard.writeText(text);
        vscode.window.showInformationMessage(`File Bundle: copied ${model.entries.length} file(s).`);
    }), vscode.commands.registerCommand('fileBundle.exportOutput', async () => {
        const cfg = getConfig();
        const text = await (0, output_1.buildBundledText)(model.entries, cfg);
        await (0, output_1.exportBundledText)(text);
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
        const entries = model.entries.slice();
        if (!entries.length) {
            treeView.message = (0, stats_1.formatBundleSummary)({ fileCount: 0, totalBytes: 0, totalChars: 0, totalLines: 0, skipped: 0 });
            return;
        }
        treeView.message = `Calculating stats for ${entries.length} file(s)...`;
        try {
            const stats = await (0, stats_1.collectBundleStats)(entries);
            if (token !== runToken)
                return; // superseded by a later run
            treeView.message = (0, stats_1.formatBundleSummary)(stats);
        }
        catch (err) {
            console.error('File Bundle: failed to update summary bar', err);
            if (token !== runToken)
                return;
            treeView.message = `${entries.length} file(s) | stats unavailable`;
        }
    };
}
//# sourceMappingURL=extension.js.map