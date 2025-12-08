import * as path from 'path';
import * as vscode from 'vscode';

export function normalizeFsKey(fsPath: string): string {
  const p = path.normalize(fsPath);
  // Windows paths are case-insensitive; lowercase to keep dedup robust.
  return process.platform === 'win32' ? p.toLowerCase() : p;
}

export function isLikelyBinary(bytes: Uint8Array): boolean {
  // Look at the first chunk; good enough for a quick heuristic.
  const n = Math.min(bytes.length, 4096);
  if (n === 0) return false;

  let suspicious = 0;
  for (let i = 0; i < n; i++) {
    const b = bytes[i];
    if (b === 0) return true; // NUL almost always means binary.
    // Count control characters except for tab/newline/CR.
    if (b < 32 && b !== 9 && b !== 10 && b !== 13) suspicious++;
  }
  return (suspicious / n) > 0.20;
}

export function relativeOr(uri: vscode.Uri, fallback: 'full' | 'basename'): string {
  const rel = vscode.workspace.asRelativePath(uri, false);
  if (rel !== uri.fsPath) return rel;

  if (fallback === 'basename') {
    return path.basename(uri.fsPath);
  }
  return uri.fsPath;
}

export function ensureLf(s: string): string {
  return s.endsWith('\n') ? s : s + '\n';
}

export function longestRun(text: string, ch: string): number {
  let max = 0, cur = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === ch) {
      cur++;
      if (cur > max) max = cur;
    } else {
      cur = 0;
    }
  }
  return max;
}
