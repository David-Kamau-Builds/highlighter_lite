import * as vscode from 'vscode';
import { v4 as uuidv4 } from 'uuid';
import { COLORS, getColor } from './colors';
import { Highlight } from './types';
import { HighlightManager } from './highlightManager';
import { DecorationManager } from './decorationManager';

// ─── Highlight Selection ──────────────────────────────────────────────────────

export async function highlightSelection(
    manager: HighlightManager,
    decorations: DecorationManager
): Promise<void> {
    const editor = vscode.window.activeTextEditor;
    if (!editor) return;

    const selection = editor.selection;
    if (selection.isEmpty) {
        vscode.window.showInformationMessage('Highlighter: Select some text first.');
        return;
    }

    const picked = await pickColor();
    if (!picked) return;

    // Warn on overlap
    const range = new vscode.Range(selection.start, selection.end);
    const existing = manager.findOverlapping(editor.document.uri.toString(), range);
    if (existing) {
        const answer = await vscode.window.showWarningMessage(
            'This overlaps an existing highlight. Replace it?',
            'Replace', 'Keep Both'
        );
        if (answer === 'Replace') {
            manager.remove(existing.id);
        }
    }

    const highlight: Highlight = {
        id: uuidv4(),
        fileUri: editor.document.uri.toString(),
        startLine: selection.start.line,
        startChar: selection.start.character,
        endLine: selection.end.line,
        endChar: selection.end.character,
        colorId: picked,
        createdAt: Date.now(),
    };

    if (manager.add(highlight)) {
        decorations.applyToEditor(editor, manager);
    }
}

// ─── Highlight Word at Cursor ─────────────────────────────────────────────────

export async function highlightWord(
    manager: HighlightManager,
    decorations: DecorationManager
): Promise<void> {
    const editor = vscode.window.activeTextEditor;
    if (!editor) return;

    const wordRange = editor.document.getWordRangeAtPosition(editor.selection.active);
    if (!wordRange) {
        vscode.window.showInformationMessage('Highlighter: No word at cursor.');
        return;
    }

    const picked = await pickColor();
    if (!picked) return;

    const highlight: Highlight = {
        id: uuidv4(),
        fileUri: editor.document.uri.toString(),
        startLine: wordRange.start.line,
        startChar: wordRange.start.character,
        endLine: wordRange.end.line,
        endChar: wordRange.end.character,
        colorId: picked,
        createdAt: Date.now(),
    };

    if (manager.add(highlight)) {
        decorations.applyToEditor(editor, manager);
    }
}

// ─── Add / Edit Note ──────────────────────────────────────────────────────────

export async function addNote(
    manager: HighlightManager,
    _decorations: DecorationManager
): Promise<void> {
    const editor = vscode.window.activeTextEditor;
    if (!editor) return;

    const position = editor.selection.active;
    const fileUri = editor.document.uri.toString();
    const highlight = manager.findAtPosition(fileUri, position);

    if (!highlight) {
        vscode.window.showInformationMessage('Highlighter: No highlight at cursor position.');
        return;
    }

    const note = await vscode.window.showInputBox({
        prompt: 'Add a note to this highlight',
        value: highlight.note ?? '',
        placeHolder: 'Enter your note here…',
        title: 'Highlighter: Add/Edit Note',
    });

    if (note !== undefined) manager.updateNote(highlight.id, note);
}

// ─── Change Color ─────────────────────────────────────────────────────────────

export async function changeColor(
    manager: HighlightManager,
    decorations: DecorationManager
): Promise<void> {
    const editor = vscode.window.activeTextEditor;
    if (!editor) return;

    const position = editor.selection.active;
    const fileUri = editor.document.uri.toString();
    const highlight = manager.findAtPosition(fileUri, position);

    if (!highlight) {
        vscode.window.showInformationMessage('Highlighter: No highlight at cursor position.');
        return;
    }

    const picked = await pickColor(highlight.colorId);
    if (!picked) return;

    manager.changeColor(highlight.id, picked);
    decorations.applyToEditor(editor, manager);
}

// ─── Remove Highlight ─────────────────────────────────────────────────────────

export async function removeHighlight(
    manager: HighlightManager,
    decorations: DecorationManager
): Promise<void> {
    const editor = vscode.window.activeTextEditor;
    if (!editor) return;

    const position = editor.selection.active;
    const fileUri = editor.document.uri.toString();
    const highlight = manager.findAtPosition(fileUri, position);

    if (!highlight) {
        vscode.window.showInformationMessage('Highlighter: No highlight at cursor position.');
        return;
    }

    manager.remove(highlight.id);
    decorations.applyToEditor(editor, manager);
}

// ─── Navigate ─────────────────────────────────────────────────────────────────

export async function navigateHighlight(
    manager: HighlightManager,
    direction: 'next' | 'prev'
): Promise<void> {
    const editor = vscode.window.activeTextEditor;
    if (!editor) return;

    const all = manager.getAll().sort((a, b) => {
        if (a.fileUri !== b.fileUri) return a.fileUri.localeCompare(b.fileUri);
        return a.startLine - b.startLine;
    });

    if (all.length === 0) {
        vscode.window.showInformationMessage('Highlighter: No highlights in workspace.');
        return;
    }

    const currentUri = editor.document.uri.toString();
    const currentLine = editor.selection.active.line;

    let targetIndex: number;

    if (direction === 'next') {
        const idx = all.findIndex(h =>
            h.fileUri > currentUri ||
            (h.fileUri === currentUri && h.startLine > currentLine)
        );
        targetIndex = idx === -1 ? 0 : idx;
    } else {
        let idx = -1;
        for (let i = all.length - 1; i >= 0; i--) {
            const h = all[i];
            if (h.fileUri < currentUri || (h.fileUri === currentUri && h.startLine < currentLine)) {
                idx = i;
                break;
            }
        }
        targetIndex = idx === -1 ? all.length - 1 : idx;
    }

    await navigateTo(all[targetIndex]);
}

export async function navigateTo(highlight: Highlight): Promise<void> {
    const uri = vscode.Uri.parse(highlight.fileUri);
    const range = new vscode.Range(
        highlight.startLine, highlight.startChar,
        highlight.endLine, highlight.endChar
    );

    const doc = await vscode.workspace.openTextDocument(uri);
    const editor = await vscode.window.showTextDocument(doc, { preview: false });
    editor.revealRange(range, vscode.TextEditorRevealType.InCenterIfOutsideViewport);
    editor.selection = new vscode.Selection(range.start, range.end);
}

// ─── Toggle Visibility ────────────────────────────────────────────────────────

export function toggleVisibility(
    manager: HighlightManager,
    decorations: DecorationManager
): void {
    const newVal = !decorations.isVisible;
    decorations.setVisible(newVal, manager);
    vscode.window.setStatusBarMessage(
        `Highlighter: Highlights ${newVal ? 'visible' : 'hidden'}`,
        3000
    );
}

// ─── Clear All ────────────────────────────────────────────────────────────────

export async function clearAllHighlights(
    manager: HighlightManager,
    decorations: DecorationManager
): Promise<void> {
    const count = manager.totalCount();
    if (count === 0) {
        vscode.window.showInformationMessage('Highlighter: No highlights to clear.');
        return;
    }

    const answer = await vscode.window.showWarningMessage(
        `Remove all ${count} highlight${count === 1 ? '' : 's'}?`,
        { modal: true },
        'Remove All'
    );

    if (answer === 'Remove All') {
        manager.clearAll();
        decorations.clearAll(vscode.window.visibleTextEditors);
        vscode.window.showInformationMessage('Highlighter: All highlights cleared.');
    }
}

// ─── Tree action helpers ──────────────────────────────────────────────────────

export async function editNoteFromTree(
    id: string,
    manager: HighlightManager
): Promise<void> {
    const highlight = manager.findById(id);
    if (!highlight) return;

    const note = await vscode.window.showInputBox({
        prompt: 'Edit note',
        value: highlight.note ?? '',
        placeHolder: 'Enter your note here…',
        title: 'Highlighter: Edit Note',
    });

    if (note !== undefined) manager.updateNote(id, note);
}

export function removeHighlightById(
    id: string,
    manager: HighlightManager,
    decorations: DecorationManager
): void {
    manager.remove(id);
    for (const editor of vscode.window.visibleTextEditors) {
        decorations.applyToEditor(editor, manager);
    }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function pickColor(currentId?: string): Promise<string | undefined> {
    const items = COLORS.map(c => ({
        label: `${c.emoji} ${c.label}`,
        description: c.hex,
        id: c.id,
        // Mark current color
        detail: c.id === currentId ? '← current' : undefined,
    }));

    const picked = await vscode.window.showQuickPick(items, {
        placeHolder: 'Choose a highlight color',
        title: 'Highlighter: Pick Color',
    });

    return picked?.id;
}
