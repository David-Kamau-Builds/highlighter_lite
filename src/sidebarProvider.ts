import * as vscode from 'vscode';
import * as path from 'path';
import { HighlightManager } from './highlightManager';
import { Highlight } from './types';
import { getColor } from './colors';
import { navigateTo, editNoteFromTree, removeHighlightById } from './commands';
import { DecorationManager } from './decorationManager';

export type SortMode = 'file' | 'color' | 'date';

// ─── Tree Item Types ──────────────────────────────────────────────────────────

export class FileTreeItem extends vscode.TreeItem {
    readonly type = 'file' as const;

    constructor(
        public readonly fileUri: string,
        public readonly highlights: Highlight[]
    ) {
        const workspaceFolders = vscode.workspace.workspaceFolders;
        const rootPath = workspaceFolders?.[0]?.uri.fsPath ?? '';
        const fsPath = vscode.Uri.parse(fileUri).fsPath;
        const relativePath = rootPath ? path.relative(rootPath, fsPath) : path.basename(fsPath);

        super(relativePath, vscode.TreeItemCollapsibleState.Expanded);

        this.description = `${highlights.length} highlight${highlights.length === 1 ? '' : 's'}`;
        this.tooltip = fsPath;
        this.iconPath = new vscode.ThemeIcon('file-code');
        this.contextValue = 'file';
        this.resourceUri = vscode.Uri.parse(fileUri);
    }
}

export class ColorGroupTreeItem extends vscode.TreeItem {
    readonly type = 'colorGroup' as const;

    constructor(
        public readonly colorId: string,
        public readonly highlights: Highlight[]
    ) {
        const color = getColor(colorId);
        super(
            `${color.emoji} ${color.label} (${highlights.length})`,
            vscode.TreeItemCollapsibleState.Expanded
        );
        this.contextValue = 'colorGroup';
        this.iconPath = new vscode.ThemeIcon('symbol-color');
    }
}

export class HighlightTreeItem extends vscode.TreeItem {
    readonly type = 'highlight' as const;

    constructor(public readonly highlight: Highlight, showFile = false) {
        const color = getColor(highlight.colorId);
        const lineLabel = `Line ${highlight.startLine + 1}`;
        const noteLabel = highlight.note
            ? `: ${highlight.note.slice(0, 40)}${highlight.note.length > 40 ? '…' : ''}`
            : '';

        let prefix = `${color.emoji} ${lineLabel}${noteLabel}`;
        if (showFile) {
            const fsPath = vscode.Uri.parse(highlight.fileUri).fsPath;
            const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? '';
            const rel = root ? path.relative(root, fsPath) : path.basename(fsPath);
            prefix = `${color.emoji} ${rel}:${highlight.startLine + 1}${noteLabel}`;
        }

        super(prefix, vscode.TreeItemCollapsibleState.None);

        this.tooltip = new vscode.MarkdownString(
            `**${color.emoji} ${color.label}** — Line ${highlight.startLine + 1}\n\n${highlight.note ?? '_No note_'}`
        );
        this.description = color.label;
        this.contextValue = 'highlight';

        this.command = {
            command: 'highlighter.navigateToHighlight',
            title: 'Go to Highlight',
            arguments: [highlight],
        };
    }
}

type TreeNode = FileTreeItem | ColorGroupTreeItem | HighlightTreeItem;

// ─── Provider ─────────────────────────────────────────────────────────────────

export class SidebarProvider implements vscode.TreeDataProvider<TreeNode> {
    private _onDidChangeTreeData = new vscode.EventEmitter<TreeNode | undefined | void>();
    readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

    private sortMode: SortMode = 'file';

    constructor(
        private readonly manager: HighlightManager,
        private readonly decorations: DecorationManager
    ) {
        manager.onDidChange(() => this.refresh());
    }

    // ─── Sort ─────────────────────────────────────────────────────────────────

    setSortMode(mode: SortMode): void {
        this.sortMode = mode;
        this.refresh();
    }

    getSortMode(): SortMode { return this.sortMode; }

    // ─── TreeDataProvider ─────────────────────────────────────────────────────

    refresh(): void {
        this._onDidChangeTreeData.fire();
    }

    getTreeItem(element: TreeNode): vscode.TreeItem {
        return element;
    }

    getChildren(element?: TreeNode): TreeNode[] {
        if (!element) {
            return this.getRootNodes();
        }

        if (element instanceof FileTreeItem) {
            return [...element.highlights]
                .sort((a, b) => a.startLine - b.startLine)
                .map(h => new HighlightTreeItem(h));
        }

        if (element instanceof ColorGroupTreeItem) {
            return [...element.highlights]
                .sort((a, b) => {
                    if (a.fileUri !== b.fileUri) return a.fileUri.localeCompare(b.fileUri);
                    return a.startLine - b.startLine;
                })
                .map(h => new HighlightTreeItem(h, true));
        }

        return [];
    }

    private getRootNodes(): TreeNode[] {
        const all = this.manager.getAll();
        if (all.length === 0) return [];

        switch (this.sortMode) {
            case 'file': return this.byFile(all);
            case 'color': return this.byColor(all);
            case 'date': return this.byDate(all);
        }
    }

    private byFile(all: Highlight[]): FileTreeItem[] {
        const files = this.manager.getAllFiles();
        if (files.length === 0) return [];
        return files
            .map(uri => new FileTreeItem(uri, this.manager.getForFile(uri)))
            .sort((a, b) => (a.label as string).localeCompare(b.label as string));
    }

    private byColor(all: Highlight[]): ColorGroupTreeItem[] {
        const groups = new Map<string, Highlight[]>();
        for (const h of all) {
            const arr = groups.get(h.colorId) ?? [];
            arr.push(h);
            groups.set(h.colorId, arr);
        }
        return [...groups.entries()]
            .sort((a, b) => b[1].length - a[1].length)
            .map(([colorId, highlights]) => new ColorGroupTreeItem(colorId, highlights));
    }

    private byDate(all: Highlight[]): HighlightTreeItem[] {
        return [...all]
            .sort((a, b) => b.createdAt - a.createdAt)
            .map(h => new HighlightTreeItem(h, true));
    }

    // ─── Command handlers ─────────────────────────────────────────────────────

    async handleNavigate(highlight: Highlight): Promise<void> {
        await navigateTo(highlight);
    }

    async handleEditNote(item: HighlightTreeItem): Promise<void> {
        await editNoteFromTree(item.highlight.id, this.manager);
    }

    handleRemove(item: HighlightTreeItem): void {
        removeHighlightById(item.highlight.id, this.manager, this.decorations);
    }

    dispose(): void {
        this._onDidChangeTreeData.dispose();
    }
}
