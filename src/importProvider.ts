import * as vscode from 'vscode';
import { HighlightManager } from './highlightManager';
import { DecorationManager } from './decorationManager';
import { COLORS, getColor } from './colors';
import { Highlight } from './types';
import { v4 as uuidv4 } from './uuid';

interface CommentTag {
    tag: string;
    colorId: string;
}

const TAG_COLOR_MAP: CommentTag[] = [
    { tag: 'FIXME', colorId: 'critical' },
    { tag: 'BUG', colorId: 'critical' },
    { tag: 'TODO', colorId: 'warning' },
    { tag: 'HACK', colorId: 'optimization' },
    { tag: 'XXX', colorId: 'review' },
    { tag: 'NOTE', colorId: 'note' },
    { tag: 'PERF', colorId: 'optimization' },
];

// Regex: matches // TAG, # TAG, /* TAG  (case-insensitive)
const TAG_PATTERN = new RegExp(
    `(?:\\/\\/|#|\\/\\*)\\s*(${TAG_COLOR_MAP.map(t => t.tag).join('|')})(?:[:\\s](.*))?`,
    'i'
);

interface PreviewItem extends vscode.QuickPickItem {
    highlight: Highlight;
}

export class ImportProvider {
    constructor(
        private readonly manager: HighlightManager,
        private readonly decorations: DecorationManager
    ) { }

    async importFromComments(): Promise<void> {
        await vscode.window.withProgress(
            { location: vscode.ProgressLocation.Notification, title: 'Highlighter: Scanning workspace…', cancellable: true },
            async (progress, token) => {
                const found = await this.scan(token);
                if (token.isCancellationRequested) return;

                if (found.length === 0) {
                    vscode.window.showInformationMessage('Highlighter: No TODO/FIXME comments found.');
                    return;
                }

                const items: PreviewItem[] = found.map(h => {
                    const color = getColor(h.colorId);
                    const fsPath = vscode.Uri.parse(h.fileUri).fsPath;
                    const relPath = vscode.workspace.workspaceFolders
                        ? require('path').relative(vscode.workspace.workspaceFolders[0].uri.fsPath, fsPath)
                        : require('path').basename(fsPath);
                    return {
                        label: `${color.emoji} ${relPath}:${h.startLine + 1}`,
                        description: color.label,
                        detail: h.note ?? '',
                        picked: true,
                        highlight: h,
                    };
                });

                const selected = await vscode.window.showQuickPick(items, {
                    canPickMany: true,
                    placeHolder: `Select comments to import (${found.length} found)`,
                    title: 'Highlighter: Import from Comments',
                });

                if (!selected || selected.length === 0) return;

                let imported = 0;
                for (const item of selected) {
                    if (this.manager.add(item.highlight)) imported++;
                }

                // Re-decorate visible editors
                for (const editor of vscode.window.visibleTextEditors) {
                    this.decorations.applyToEditor(editor, this.manager);
                }

                vscode.window.showInformationMessage(
                    `Highlighter: Imported ${imported} highlight${imported === 1 ? '' : 's'} from comments.`
                );
            }
        );
    }

    private async scan(token: vscode.CancellationToken): Promise<Highlight[]> {
        const MAX_FILE_SIZE = 1_000_000; // 1MB
        const results: Highlight[] = [];

        const files = await vscode.workspace.findFiles(
            '**/*.{ts,tsx,js,jsx,py,go,java,cs,cpp,c,h,rs,rb,php,swift,kt,vue,svelte,html,css,scss,md}',
            '{**/node_modules/**,**/dist/**,**/out/**,**/.git/**,**/build/**}'
        );

        for (const file of files) {
            if (token.isCancellationRequested) break;
            try {
                const stat = await vscode.workspace.fs.stat(file);
                if (stat.size > MAX_FILE_SIZE) continue;

                const doc = await vscode.workspace.openTextDocument(file);
                const fileUri = file.toString();

                for (let i = 0; i < doc.lineCount; i++) {
                    const lineText = doc.lineAt(i).text;
                    const match = TAG_PATTERN.exec(lineText);
                    if (!match) continue;

                    const tag = match[1].toUpperCase();
                    const note = match[2]?.trim() ?? '';
                    const tagEntry = TAG_COLOR_MAP.find(t => t.tag === tag) ?? TAG_COLOR_MAP[2];

                    results.push({
                        id: uuidv4(),
                        fileUri,
                        startLine: i,
                        startChar: 0,
                        endLine: i,
                        endChar: lineText.length,
                        colorId: tagEntry.colorId,
                        note: note || tag,
                        createdAt: Date.now(),
                    });
                }
            } catch {
                // Skip unreadable files
            }
        }

        return results;
    }
}
