"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeFsKey = normalizeFsKey;
exports.isLikelyBinary = isLikelyBinary;
exports.relativeOr = relativeOr;
exports.ensureLf = ensureLf;
exports.longestRun = longestRun;
const path = require("path");
const vscode = require("vscode");
function normalizeFsKey(fsPath) {
    const p = path.normalize(fsPath);
    // Windows paths are case-insensitive; lowercase to keep dedup robust.
    return process.platform === 'win32' ? p.toLowerCase() : p;
}
function isLikelyBinary(bytes) {
    // Look at the first chunk; good enough for a quick heuristic.
    const n = Math.min(bytes.length, 4096);
    if (n === 0)
        return false;
    let suspicious = 0;
    for (let i = 0; i < n; i++) {
        const b = bytes[i];
        if (b === 0)
            return true; // NUL almost always means binary.
        // Count control characters except for tab/newline/CR.
        if (b < 32 && b !== 9 && b !== 10 && b !== 13)
            suspicious++;
    }
    return (suspicious / n) > 0.20;
}
function relativeOr(uri, fallback) {
    const rel = vscode.workspace.asRelativePath(uri, false);
    if (rel !== uri.fsPath)
        return rel;
    if (fallback === 'basename') {
        return path.basename(uri.fsPath);
    }
    return uri.fsPath;
}
function ensureLf(s) {
    return s.endsWith('\n') ? s : s + '\n';
}
function longestRun(text, ch) {
    let max = 0, cur = 0;
    for (let i = 0; i < text.length; i++) {
        if (text[i] === ch) {
            cur++;
            if (cur > max)
                max = cur;
        }
        else {
            cur = 0;
        }
    }
    return max;
}
//# sourceMappingURL=util.js.map