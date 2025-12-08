# File Bundle

A native (non-WebView) tree view for Visual Studio Code. Drop files into the view, then bundle their contents into a single text output.

## Features

- Native TreeView (no WebView)
- Drag & drop files and folders
- Folder scan with limits (max files / max depth)
- Default excludes for common unwanted files (e.g. .exe, .meta)
- Bottom summary bar showing file count, character count, line count, and total size
- Generate bundled output:
  - Open as an editor document (Markdown)
  - Copy to clipboard
  - Export to a UTF-8 text file

## Usage

1. Open the **File Bundle** view from the Activity Bar.
2. Drag and drop files or folders into the view, or use **Add Files...**.
3. Check the bottom bar for a quick summary of referenced files.
4. Use the toolbar buttons:
   - **Generate Output**: opens the bundled text in a new editor tab
   - **Copy Output**: copies bundled text to clipboard
   - **Export Output**: saves bundled text as UTF-8 (.txt/.md)
   - **Clear**: remove all items

## Output format

Each file becomes a fenced block:

```
``` <label>
<full file content or a placeholder like "[binary (skipped)]">
```
```
