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
exports.BundleDragAndDropController = void 0;
const vscode = __importStar(require("vscode"));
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
    async handleDrop(_target, dataTransfer, _token) {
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
        dataTransfer.forEach((item, mime) => {
            const f = item.asFile();
            if (f?.uri) {
                pushUnique(f.uri);
            }
        });
        if (!uris.length) {
            vscode.window.showWarningMessage('File Bundle: No files detected in drop.');
            return;
        }
        await this.model.addUris(uris);
        vscode.window.setStatusBarMessage(`File Bundle: Added ${uris.length} file(s)`, 2000);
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