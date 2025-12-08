import * as vscode from 'vscode';
import { TextDecoder } from 'util';
import { StoredEntry } from './model';
import { ensureLf, isLikelyBinary, longestRun, relativeOr } from './util';

export type OutputConfig = {
  maxBytesPerFile: number;
  binaryMode: 'skip' | 'base64';
  labelStyle: 'relative' | 'basename' | 'full';
  outputTarget: 'editor' | 'outputChannel';
  preamble: string;
  postamble: string;
};

let channel: vscode.OutputChannel | undefined;

/**
 * Build a single Markdown-like text that contains all bundled files.
 * Respects the configured label style, binary handling, and size limits.
 */
export async function buildBundledText(entries: readonly StoredEntry[], cfg: OutputConfig): Promise<string> {
  const decoder = new TextDecoder('utf-8', { fatal: false });

  return await vscode.window.withProgress(
    {
      location: vscode.ProgressLocation.Notification,
      title: `File Bundle: bundling ${entries.length} file(s)`,
      cancellable: true
    },
    async (progress, token) => {
      let out = '';
      if (cfg.preamble) out += ensureLf(cfg.preamble) + '\n';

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
        out += `${fence} ${label}\n${ensureLf(body)}${fence}\n\n`;
      }

      if (cfg.postamble) out += '\n' + ensureLf(cfg.postamble);
      return out;
    }
  );
}

export async function showOutput(text: string, cfg: OutputConfig): Promise<void> {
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

export async function exportBundledText(text: string): Promise<void> {
  const uri = await vscode.window.showSaveDialog({
    saveLabel: 'Export',
    filters: { 'Text': ['txt', 'md'] },
    defaultUri: vscode.Uri.file('file-bundle.txt')
  });
  if (!uri) return;

  await vscode.workspace.fs.writeFile(uri, Buffer.from(text, 'utf8')); // Always UTF-8
  vscode.window.showInformationMessage(`File Bundle: exported to ${uri.fsPath}`);
}

async function readOne(
  uri: vscode.Uri,
  decoder: TextDecoder,
  cfg: OutputConfig
): Promise<{ label: string; body: string }> {
  const label = formatLabel(uri, cfg.labelStyle);

  let stat: vscode.FileStat | undefined;
  try {
    stat = await vscode.workspace.fs.stat(uri);
  } catch {
    return { label, body: '[missing/unreadable]' };
  }

  if (stat.type & vscode.FileType.Directory) {
    return { label, body: '[directory (skipped)]' };
  }

  if (cfg.maxBytesPerFile > 0 && stat.size > cfg.maxBytesPerFile) {
    return { label, body: `[too large (>${cfg.maxBytesPerFile} bytes)]` };
  }

  let bytes: Uint8Array;
  try {
    bytes = await vscode.workspace.fs.readFile(uri);
  } catch {
    return { label, body: '[read failed]' };
  }

  const binary = isLikelyBinary(bytes);
  if (binary && cfg.binaryMode === 'skip') {
    return { label, body: '[binary (skipped)]' };
  }

  if (binary && cfg.binaryMode === 'base64') {
    return { label, body: Buffer.from(bytes).toString('base64') };
  }

  return { label, body: decoder.decode(bytes) };
}

function formatLabel(uri: vscode.Uri, style: OutputConfig['labelStyle']): string {
  if (style === 'full') return uri.fsPath;
  if (style === 'basename') return relativeOr(uri, 'basename'); // basename fallback
  // Default: relative when possible, otherwise full path to avoid ambiguity.
  return relativeOr(uri, 'full');
}

function makeFence(content: string): string {
  const maxRun = longestRun(content, '`');
  const len = Math.max(3, maxRun + 1);
  return '`'.repeat(len);
}
