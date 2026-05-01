"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BundleDragAndDropController = void 0;
const vscode = require("vscode");
const tree_1 = require("./tree");
/** Drag-and-drop controller for the native TreeView. */
class BundleDragAndDropController {
    model;
    // Accepted MIME types. resourceurls is used internally by VS Code Explorer.
    dropMimeTypes = [
        'text/uri-list', // Drag from VS Code Explorer
        'application/vnd.code.tree.explorerResourceSource', // Explorer tree source
        'files', // External files (desktop, Finder, etc.)
    ];
    dragMimeTypes = [];
    constructor(model) {
        this.model = model;
    }
    dispose() {
        // nothing to clean up; method present to satisfy interface
    }
    async handleDrop(target, dataTransfer, _token) {
        const uris = [];
        const seen = new Set();
        // 1) text/uri-list (primary MIME from VS Code Explorer)
        const uriList = dataTransfer.get('text/uri-list');
        if (uriList) {
            const text = await uriList.asString();
            for (const u of parseUriList(text)) {
                pushUnique(u);
            }
        }
        // 2) "files" from external drag sources
        dataTransfer.forEach((item) => {
            const f = item.asFile();
            if (f?.uri) {
                pushUnique(f.uri);
            }
        });
        if (!uris.length) {
            vscode.window.showWarningMessage('File Bundle: No files detected in drop.');
            return;
        }
        const targetGroupId = target instanceof tree_1.BundleGroupTreeItem ? target.group.id :
            target instanceof tree_1.BundleTreeItem ? target.groupId :
                this.model.activeGroupId;
        const group = await this.model.addUris(uris, targetGroupId);
        if (!group)
            return;
        vscode.window.setStatusBarMessage(`File Bundle: Added ${uris.length} file(s) to "${group.name}"`, 2000);
        function pushUnique(u) {
            if (u.scheme !== 'file')
                return;
            const k = u.toString().toLowerCase();
            if (seen.has(k))
                return;
            seen.add(k);
            uris.push(u);
        }
    }
}
exports.BundleDragAndDropController = BundleDragAndDropController;
function parseUriList(text) {
    const out = [];
    for (const raw of text.split(/\r?\n/)) {
        const line = raw.trim();
        if (!line || line.startsWith('#'))
            continue;
        out.push(toUriBestEffort(line));
    }
    return out;
}
function toUriBestEffort(s) {
    if (s.includes('://')) {
        try {
            return vscode.Uri.parse(s);
        }
        catch { /* fallthrough */ }
    }
    return vscode.Uri.file(s);
}
//# sourceMappingURL=dnd.js.map