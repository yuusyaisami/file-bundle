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
exports.collectBundleStats = collectBundleStats;
exports.formatBundleSummary = formatBundleSummary;
const vscode = __importStar(require("vscode"));
const util_1 = require("util");
const util_2 = require("./util");
/**
 * Read all referenced files and aggregate lightweight stats for the
 * summary bar. Falls back gracefully when files are missing or unreadable.
 */
async function collectBundleStats(entries) {
    const decoder = new util_1.TextDecoder('utf-8', { fatal: false });
    let totalBytes = 0;
    let totalChars = 0;
    let totalLines = 0;
    let skipped = 0;
    for (const entry of entries) {
        const uri = vscode.Uri.parse(entry.uri);
        let stat;
        try {
            stat = await vscode.workspace.fs.stat(uri);
        }
        catch {
            skipped++;
            continue;
        }
        if (stat.type & vscode.FileType.Directory) {
            skipped++;
            continue;
        }
        totalBytes += stat.size;
        try {
            const bytes = await vscode.workspace.fs.readFile(uri);
            const isBinary = (0, util_2.isLikelyBinary)(bytes);
            if (isBinary) {
                // For binary files we approximate character count by byte length and lines as 0.
                totalChars += bytes.length;
            }
            else {
                const text = decoder.decode(bytes);
                totalChars += text.length;
                totalLines += countLines(text);
            }
        }
        catch {
            skipped++;
        }
    }
    return { fileCount: entries.length, totalBytes, totalChars, totalLines, skipped };
}
function formatBundleSummary(stats) {
    if (stats.fileCount === 0) {
        return 'No files yet. Drop files here or use the toolbar buttons.';
    }
    const nf = new Intl.NumberFormat('en-US');
    const parts = [
        `${nf.format(stats.fileCount)} file${stats.fileCount === 1 ? '' : 's'}`,
        `${formatCompact(stats.totalChars)} chars`,
        `${formatCompact(stats.totalLines)} lines`,
        formatBytes(stats.totalBytes)
    ];
    if (stats.skipped > 0) {
        parts.push(`${stats.skipped} skipped`);
    }
    return parts.join(' | ');
}
function formatBytes(bytes) {
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    let value = bytes;
    let unitIndex = 0;
    while (value >= 1024 && unitIndex < units.length - 1) {
        value /= 1024;
        unitIndex++;
    }
    const formatted = value >= 10 || value === 0 ? value.toFixed(0) : value.toFixed(1);
    return `${formatted} ${units[unitIndex]}`;
}
function formatCompact(value) {
    const abs = Math.abs(value);
    if (abs >= 1_000_000_000)
        return `${trimTrailingZero(value / 1_000_000_000)}b`;
    if (abs >= 1_000_000)
        return `${trimTrailingZero(value / 1_000_000)}m`;
    if (abs >= 1_000)
        return `${trimTrailingZero(value / 1_000)}k`;
    return new Intl.NumberFormat('en-US').format(value);
}
function trimTrailingZero(num) {
    const s = num.toFixed(1);
    return s.endsWith('.0') ? s.slice(0, -2) : s;
}
function countLines(text) {
    if (!text)
        return 0;
    let lines = 1;
    for (let i = 0; i < text.length; i++) {
        if (text[i] === '\n')
            lines++;
    }
    return lines;
}
//# sourceMappingURL=stats.js.map