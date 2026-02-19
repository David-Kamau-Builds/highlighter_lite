import * as vscode from 'vscode';
import * as path from 'path';
import { HighlightManager } from './highlightManager';
import { getColor } from './colors';
import { navigateTo } from './commands';

interface SearchItem extends vscode.QuickPickItem {
    highlight: import('./types').Highlight;
}

export class SearchProvider {
    constructor(private readonly manager: HighlightManager) { }

    async search(): Promise<void> {
        const all = this.manager.getAll();
        if (all.length === 0) {
            vscode.window.showInformationMessage('Highlighter: No highlights in workspace.');
            return;
        }

        const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? '';

        const items: SearchItem[] = all
            .sort((a, b) => {
                if (a.fileUri !== b.fileUri) return a.fileUri.localeCompare(b.fileUri);
                return a.startLine - b.startLine;
            })
            .map(h => {
                const color = getColor(h.colorId);
                const fsPath = vscode.Uri.parse(h.fileUri).fsPath;
                const relPath = workspaceRoot
                    ? path.relative(workspaceRoot, fsPath)
                    : path.basename(fsPath);
                const lineLabel = `Line ${h.startLine + 1}`;
                const notePreview = h.note
                    ? h.note.slice(0, 60) + (h.note.length > 60 ? '…' : '')
                    : '(no note)';

                return {
                    label: `${color.emoji} ${relPath}:${h.startLine + 1}`,
                    description: color.label,
                    detail: notePreview,
                    highlight: h,
                };
            });

        const picked = await vscode.window.showQuickPick(items, {
            placeHolder: 'Type to filter highlights by file, line, or note…',
            title: 'Highlighter: Search Highlights',
            matchOnDescription: true,
            matchOnDetail: true,
        });

        if (picked) {
            await navigateTo(picked.highlight);
        }
    }
}
