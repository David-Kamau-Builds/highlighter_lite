import * as vscode from 'vscode';
import { Highlight } from './types';
import { COLORS, getColor } from './colors';
import { HighlightManager } from './highlightManager';

function hexToRgba(hex: string, alpha: number): string {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function hexToFaded(hex: string): string {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, 0.55)`;
}

export class DecorationManager {
    /** colorId → background TextEditorDecorationType */
    private bgTypes = new Map<string, vscode.TextEditorDecorationType>();
    /** colorId → ghost-text TextEditorDecorationType */
    private ghostTypes = new Map<string, vscode.TextEditorDecorationType>();
    private visible = true;

    constructor() {
        this.buildDecorationTypes();
    }

    // ─── Build / Rebuild ──────────────────────────────────────────────────────

    private buildDecorationTypes(): void {
        this.disposeTypes();
        const config = vscode.workspace.getConfiguration('highlighter');
        const opacity: number = config.get('opacity', 0.2);
        const showGutter: boolean = config.get('showGutter', false);

        for (const color of COLORS) {
            // Background highlight
            const bgType = vscode.window.createTextEditorDecorationType({
                backgroundColor: hexToRgba(color.hex, opacity),
                isWholeLine: false,
                gutterIconPath: showGutter ? this.makeGutterIcon(color.hex) : undefined,
                gutterIconSize: showGutter ? 'contain' : undefined,
                rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed,
            });
            this.bgTypes.set(color.id, bgType);

            // Ghost text (inline note)
            const ghostType = vscode.window.createTextEditorDecorationType({
                after: {
                    color: hexToFaded(color.hex),
                    fontStyle: 'italic',
                    margin: '0 0 0 1.5em',
                },
                rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed,
            });
            this.ghostTypes.set(color.id, ghostType);
        }
    }

    private makeGutterIcon(hex: string): vscode.Uri {
        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);
        const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='8' height='8'><circle cx='4' cy='4' r='4' fill='rgb(${r},${g},${b})'/></svg>`;
        const encoded = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
        return vscode.Uri.parse(encoded);
    }

    // ─── Apply / Clear ───────────────────────────────────────────────────────

    applyToEditor(editor: vscode.TextEditor, manager: HighlightManager): void {
        if (!this.visible) {
            this.clearEditor(editor);
            return;
        }

        const config = vscode.workspace.getConfiguration('highlighter');
        const showInlineNotes: boolean = config.get('showInlineNotes', false);

        const fileUri = editor.document.uri.toString();
        const highlights = manager.getForFile(fileUri);

        // Group by colorId
        const byColorBg = new Map<string, vscode.Range[]>();
        const byColorGhost = new Map<string, vscode.DecorationOptions[]>();

        for (const h of highlights) {
            const range = new vscode.Range(h.startLine, h.startChar, h.endLine, h.endChar);

            // Background
            const bgArr = byColorBg.get(h.colorId) ?? [];
            bgArr.push(range);
            byColorBg.set(h.colorId, bgArr);

            // Ghost text (only if enabled and note exists)
            if (showInlineNotes && h.note) {
                const ghostArr = byColorGhost.get(h.colorId) ?? [];
                ghostArr.push({
                    range: new vscode.Range(h.endLine, h.endChar, h.endLine, h.endChar),
                    renderOptions: {
                        after: { contentText: `  ∥ ${h.note.slice(0, 60)}${h.note.length > 60 ? '…' : ''}` },
                    },
                });
                byColorGhost.set(h.colorId, ghostArr);
            }
        }

        // Apply decorations
        for (const [colorId, bgType] of this.bgTypes) {
            editor.setDecorations(bgType, byColorBg.get(colorId) ?? []);
        }
        for (const [colorId, ghostType] of this.ghostTypes) {
            editor.setDecorations(ghostType, byColorGhost.get(colorId) ?? []);
        }
    }

    clearEditor(editor: vscode.TextEditor): void {
        for (const t of this.bgTypes.values()) editor.setDecorations(t, []);
        for (const t of this.ghostTypes.values()) editor.setDecorations(t, []);
    }

    clearAll(editors: readonly vscode.TextEditor[]): void {
        for (const editor of editors) this.clearEditor(editor);
    }

    // ─── Visibility ───────────────────────────────────────────────────────────

    get isVisible(): boolean { return this.visible; }

    setVisible(val: boolean, manager: HighlightManager): void {
        this.visible = val;
        for (const editor of vscode.window.visibleTextEditors) {
            this.applyToEditor(editor, manager);
        }
    }

    // ─── Config reload ────────────────────────────────────────────────────────

    reload(manager: HighlightManager): void {
        this.buildDecorationTypes();
        if (this.visible) {
            for (const editor of vscode.window.visibleTextEditors) {
                this.applyToEditor(editor, manager);
            }
        }
    }

    // ─── Dispose ─────────────────────────────────────────────────────────────

    private disposeTypes(): void {
        for (const t of this.bgTypes.values()) t.dispose();
        for (const t of this.ghostTypes.values()) t.dispose();
        this.bgTypes.clear();
        this.ghostTypes.clear();
    }

    dispose(): void {
        this.disposeTypes();
    }
}
