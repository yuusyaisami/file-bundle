# File Bundle

A native (non-WebView) tree view for Visual Studio Code. Drop files into the view, then bundle their contents into a single text output.

## Features

- Native TreeView (no WebView)
- Multiple bundle groups that can be kept side-by-side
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
2. Create a **Bundle Group** from the toolbar when you want to keep multiple bundles.
3. Drag and drop files into the active group, or use **Add Files...**.
4. Click a bundle group to make it active.
5. Check the bottom bar for a quick summary of the active group.
6. Use the toolbar buttons:
   - **Generate Output**: opens the active bundle as a new editor tab
   - **Copy Output**: copies the active bundle to clipboard
   - **Export Output**: saves the active bundle as UTF-8 (.txt/.md)
   - **Clear**: remove all files from the active bundle

## Output format

Each file becomes a fenced block:

```
``` <label>
<full file content or a placeholder like "[binary (skipped)]">
```
```

## Code Volume (LOC)

As of 2026-11-30, tracked source files on the default branch were counted with `cloc 1.98`. Blank and comment lines, Markdown, configuration/data files, binaries, and generated files under `out/` are excluded.

| Language | Code lines |
| --- | ---: |
| TypeScript | 840 |
| JavaScript | 27 |

LOC is a source-line count and does not equal the number of logical program steps.
