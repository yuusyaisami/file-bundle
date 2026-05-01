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
exports.normalizeFsKey = normalizeFsKey;
exports.isLikelyBinary = isLikelyBinary;
exports.relativeOr = relativeOr;
exports.ensureLf = ensureLf;
exports.longestRun = longestRun;
const path = __importStar(require("path"));
const vscode = __importStar(require("vscode"));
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