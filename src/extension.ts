import * as vscode from 'vscode';
import { StorageManager } from './storageManager';
import { HighlightManager } from './highlightManager';
import { DecorationManager } from './decorationManager';
import { SidebarProvider, HighlightTreeItem } from './sidebarProvider';
import { HoverProvider } from './hoverProvider';
import { StatusBarManager } from './statusBar';
import { SearchProvider } from './searchProvider';
import { ExportProvider } from './exportProvider';
import { ImportProvider } from './importProvider';
import { BranchProvider } from './branchProvider';
import { DriftTracker } from './driftTracker';
import {
    highlightSelection,
    highlightWord,
    addNote,
    changeColor,
    removeHighlight,
    navigateHighlight,
    toggleVisibility,
    clearAllHighlights,
    editNoteFromTree,
    removeHighlightById,
    navigateTo,
} from './commands';
import { Highlight } from './types';

export function activate(context: vscode.ExtensionContext): void {

    // ─── Branch provider (must come first — affects storage filename) ────────
    const branchProvider = new BranchProvider();

    // ─── Storage + manager ───────────────────────────────────────────────────
    const storage = new StorageManager(branchProvider.getStorageFilename());
    const manager = new HighlightManager(storage);

    // ─── Reload highlights on branch switch ─────────────────────────────────
    branchProvider.onBranchChange(newBranch => {
        storage.setFilename(branchProvider.getStorageFilename());
        manager.reload();
        for (const editor of vscode.window.visibleTextEditors) {
            decorations.applyToEditor(editor, manager);
        }
        vscode.window.setStatusBarMessage(`Highlighter: Switched to branch "${newBranch}"`, 3000);
    });

    // ─── Core services ───────────────────────────────────────────────────────
    const decorations = new DecorationManager();
    const sidebar = new SidebarProvider(manager, decorations);
    const hover = new HoverProvider(manager);
    const statusBar = new StatusBarManager(manager);
    const search = new SearchProvider(manager);
    const exporter = new ExportProvider(manager);
    const importer = new ImportProvider(manager, decorations);
    const driftTracker = new DriftTracker(manager, decorations);

    // ─── Sidebar tree view ───────────────────────────────────────────────────
    const treeView = vscode.window.createTreeView('highlighter.sidebar', {
        treeDataProvider: sidebar,
        showCollapseAll: true,
    });

    // Update badge
    manager.onDidChange(() => {
        const count = manager.totalCount();
        treeView.badge = count > 0 ? { value: count, tooltip: `${count} highlight${count === 1 ? '' : 's'}` } : undefined;
    });

    // ─── Hover provider ──────────────────────────────────────────────────────
    const hoverDisposable = vscode.languages.registerHoverProvider(
        { scheme: 'file' },
        hover
    );

    // ─── Commands ────────────────────────────────────────────────────────────
    const cmds: vscode.Disposable[] = [
        vscode.commands.registerCommand('highlighter.highlight', () =>
            highlightSelection(manager, decorations)
        ),
        vscode.commands.registerCommand('highlighter.highlightWord', () =>
            highlightWord(manager, decorations)
        ),
        vscode.commands.registerCommand('highlighter.addNote', () =>
            addNote(manager, decorations)
        ),
        vscode.commands.registerCommand('highlighter.changeColor', () =>
            changeColor(manager, decorations)
        ),
        vscode.commands.registerCommand('highlighter.removeHighlight', () =>
            removeHighlight(manager, decorations)
        ),
        vscode.commands.registerCommand('highlighter.nextHighlight', () =>
            navigateHighlight(manager, 'next')
        ),
        vscode.commands.registerCommand('highlighter.prevHighlight', () =>
            navigateHighlight(manager, 'prev')
        ),
        vscode.commands.registerCommand('highlighter.toggleVisibility', () =>
            toggleVisibility(manager, decorations)
        ),
        vscode.commands.registerCommand('highlighter.clearAll', () =>
            clearAllHighlights(manager, decorations)
        ),
        vscode.commands.registerCommand('highlighter.refresh', () =>
            sidebar.refresh()
        ),
        vscode.commands.registerCommand('highlighter.search', () =>
            search.search()
        ),
        vscode.commands.registerCommand('highlighter.exportMarkdown', () =>
            exporter.exportMarkdown()
        ),
        vscode.commands.registerCommand('highlighter.showStats', () =>
            exporter.showStats()
        ),
        vscode.commands.registerCommand('highlighter.importFromComments', () =>
            importer.importFromComments()
        ),

        // Sort mode commands
        vscode.commands.registerCommand('highlighter.sortByFile', () => {
            sidebar.setSortMode('file');
            vscode.window.setStatusBarMessage('Highlighter: Sorted by file', 2000);
        }),
        vscode.commands.registerCommand('highlighter.sortByColor', () => {
            sidebar.setSortMode('color');
            vscode.window.setStatusBarMessage('Highlighter: Sorted by color', 2000);
        }),
        vscode.commands.registerCommand('highlighter.sortByDate', () => {
            sidebar.setSortMode('date');
            vscode.window.setStatusBarMessage('Highlighter: Sorted by date', 2000);
        }),

        // Navigation from tree item click
        vscode.commands.registerCommand('highlighter.navigateToHighlight', (h: Highlight) =>
            navigateTo(h)
        ),

        // Tree inline actions
        vscode.commands.registerCommand('highlighter.editNoteFromTree', (item: HighlightTreeItem) =>
            sidebar.handleEditNote(item)
        ),
        vscode.commands.registerCommand('highlighter.removeHighlightFromTree', (item: HighlightTreeItem) =>
            sidebar.handleRemove(item)
        ),
    ];

    // ─── Apply decorations to already-open editors ──────────────────────────
    for (const editor of vscode.window.visibleTextEditors) {
        decorations.applyToEditor(editor, manager);
    }

    // ─── Event listeners ─────────────────────────────────────────────────────

    const onEditorChange = vscode.window.onDidChangeActiveTextEditor(editor => {
        if (editor) decorations.applyToEditor(editor, manager);
    });

    const onVisibleChange = vscode.window.onDidChangeVisibleTextEditors(editors => {
        for (const editor of editors) {
            decorations.applyToEditor(editor, manager);
        }
    });

    const onConfigChange = vscode.workspace.onDidChangeConfiguration(e => {
        if (e.affectsConfiguration('highlighter')) {
            decorations.reload(manager);
        }
    });

    const onWillSave = vscode.workspace.onWillSaveTextDocument(() => {
        manager.flushNow();
    });

    // ─── Register all disposables ─────────────────────────────────────────────
    context.subscriptions.push(
        { dispose: () => branchProvider.dispose() },
        storage,
        { dispose: () => manager.dispose() },
        { dispose: () => decorations.dispose() },
        { dispose: () => sidebar.dispose() },
        { dispose: () => statusBar.dispose() },
        { dispose: () => driftTracker.dispose() },
        treeView,
        hoverDisposable,
        onEditorChange,
        onVisibleChange,
        onConfigChange,
        onWillSave,
        ...cmds
    );
}

export function deactivate(): void {
    // All cleaned up via context.subscriptions
}
