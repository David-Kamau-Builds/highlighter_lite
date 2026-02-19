import * as vscode from 'vscode';
import { HighlightManager } from './highlightManager';
import { DecorationManager } from './decorationManager';
import { Highlight } from './types';

const DEBOUNCE_MS = 100;

export class DriftTracker {
    private timer: NodeJS.Timeout | undefined;
    private disposable: vscode.Disposable;

    constructor(
        private readonly manager: HighlightManager,
        private readonly decorations: DecorationManager
    ) {
        this.disposable = vscode.workspace.onDidChangeTextDocument(event => {
            this.onDocumentChanged(event);
        });
    }

    private onDocumentChanged(event: vscode.TextDocumentChangeEvent): void {
        if (event.contentChanges.length === 0) return;
        const fileUri = event.document.uri.toString();
        if (this.manager.getForFile(fileUri).length === 0) return;

        // Debounce rapid keystrokes
        if (this.timer) clearTimeout(this.timer);
        this.timer = setTimeout(() => {
            this.processChanges(event.document.uri, event.contentChanges);
        }, DEBOUNCE_MS);
    }

    private processChanges(
        uri: vscode.Uri,
        changes: readonly vscode.TextDocumentContentChangeEvent[]
    ): void {
        const fileUri = uri.toString();
        const highlights = this.manager.getForFile(fileUri);
        if (highlights.length === 0) return;

        // Sort changes top-to-bottom by start line for correct cumulative delta
        const sortedChanges = [...changes].sort(
            (a, b) => a.range.start.line - b.range.start.line
        );

        const updated: Highlight[] = [];
        const removed: string[] = [];

        outer:
        for (const h of highlights) {
            let startLine = h.startLine;
            let endLine = h.endLine;

            for (const change of sortedChanges) {
                const changeStart = change.range.start.line;
                const changeEnd = change.range.end.line;
                const newLineCount = change.text.split('\n').length - 1;
                const lineDelta = newLineCount - (changeEnd - changeStart);

                // If the change completely overwrites this highlight, remove it
                if (changeStart <= startLine && changeEnd >= endLine && change.text === '') {
                    removed.push(h.id);
                    continue outer;
                }

                // If change is above the highlight, shift
                if (changeEnd <= startLine) {
                    startLine += lineDelta;
                    endLine += lineDelta;
                }
                // If change is fully inside the highlight (multi-line edits within), adjust end
                else if (changeStart >= startLine && changeEnd <= endLine) {
                    endLine += lineDelta;
                }
            }

            // Ensure we didn't go negative
            if (startLine < 0) startLine = 0;
            if (endLine < startLine) endLine = startLine;

            updated.push({ ...h, startLine, endLine });
        }

        // Apply: remove deleted, bulk-update shifted
        for (const id of removed) {
            this.manager.remove(id);
        }

        if (updated.length > 0) {
            this.manager.bulkUpdate(fileUri, updated);
        }

        // Re-apply decorations
        for (const editor of vscode.window.visibleTextEditors) {
            if (editor.document.uri.toString() === fileUri) {
                this.decorations.applyToEditor(editor, this.manager);
            }
        }
    }

    dispose(): void {
        if (this.timer) clearTimeout(this.timer);
        this.disposable.dispose();
    }
}
