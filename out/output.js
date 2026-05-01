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
exports.buildBundledText = buildBundledText;
exports.showOutput = showOutput;
exports.exportBundledText = exportBundledText;
const vscode = __importStar(require("vscode"));
const util_1 = require("util");
const util_2 = require("./util");
let channel;
/**
 * Build a single Markdown-like text that contains all bundled files.
 * Respects the configured label style, binary handling, and size limits.
 */
async function buildBundledText(entries, cfg) {
    const decoder = new util_1.TextDecoder('utf-8', { fatal: false });
    return await vscode.window.withProgress({
        location: vscode.ProgressLocation.Notification,
        title: `File Bundle: bundling ${entries.length} file(s)`,
        cancellable: true
    }, async (progress, token) => {
        let out = '';
        if (cfg.preamble)
            out += (0, util_2.ensureLf)(cfg.preamble) + '\n';
        const list = entries.slice().sort((a, b) => a.addedAt - b.addedAt);
        for (let i = 0; i < list.length; i++) {
            if (token.isCancellationRequested) {
                out += '\n[cancelled]\n';
                break;
            }
            const e = list[i];
            const uri = vscode.Uri.parse(e.uri);
            progress.report({ message: `${i + 1}/${list.length}: ${uri.fsPath}` });
            const { label, body } = await readOne(uri, decoder, cfg);
            const fence = makeFence(body);
            out += `${fence} ${label}\n${(0, util_2.ensureLf)(body)}${fence}\n\n`;
        }
        if (cfg.postamble)
            out += '\n' + (0, util_2.ensureLf)(cfg.postamble);
        return out;
    });
}
async function showOutput(text, cfg) {
    if (cfg.outputTarget === 'outputChannel') {
        channel ??= vscode.window.createOutputChannel('File Bundle');
        channel.clear();
        channel.append(text);
        channel.show(true);
        return;
    }
    const doc = await vscode.workspace.openTextDocument({ content: text, language: 'markdown' });
    await vscode.window.showTextDocument(doc, { preview: false });
}
async function exportBundledText(text) {
    const uri = await vscode.window.showSaveDialog({
        saveLabel: 'Export',
        filters: { 'Text': ['txt', 'md'] },
        defaultUri: vscode.Uri.file('file-bundle.txt')
    });
    if (!uri)
        return;
    await vscode.workspace.fs.writeFile(uri, Buffer.from(text, 'utf8')); // Always UTF-8
    vscode.window.showInformationMessage(`File Bundle: exported to ${uri.fsPath}`);
}
async function readOne(uri, decoder, cfg) {
    const label = formatLabel(uri, cfg.labelStyle);
    let stat;
    try {
        stat = await vscode.workspace.fs.stat(uri);
    }
    catch {
        return { label, body: '[missing/unreadable]' };
    }
    if (stat.type & vscode.FileType.Directory) {
        return { label, body: '[directory (skipped)]' };
    }
    if (cfg.maxBytesPerFile > 0 && stat.size > cfg.maxBytesPerFile) {
        return { label, body: `[too large (>${cfg.maxBytesPerFile} bytes)]` };
    }
    let bytes;
    try {
        bytes = await vscode.workspace.fs.readFile(uri);
    }
    catch {
        return { label, body: '[read failed]' };
    }
    const binary = (0, util_2.isLikelyBinary)(bytes);
    if (binary && cfg.binaryMode === 'skip') {
        return { label, body: '[binary (skipped)]' };
    }
    if (binary && cfg.binaryMode === 'base64') {
        return { label, body: Buffer.from(bytes).toString('base64') };
    }
    return { label, body: decoder.decode(bytes) };
}
function formatLabel(uri, style) {
    if (style === 'full')
        return uri.fsPath;
    if (style === 'basename')
        return (0, util_2.relativeOr)(uri, 'basename'); // basename fallback
    // Default: relative when possible, otherwise full path to avoid ambiguity.
    return (0, util_2.relativeOr)(uri, 'full');
}
function makeFence(content) {
    const maxRun = (0, util_2.longestRun)(content, '`');
    const len = Math.max(3, maxRun + 1);
    return '`'.repeat(len);
}
//# sourceMappingURL=output.js.map