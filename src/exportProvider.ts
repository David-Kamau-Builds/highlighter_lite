import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import { HighlightManager } from './highlightManager';
import { getColor } from './colors';
import { COLORS } from './colors';

export class ExportProvider {
    constructor(private readonly manager: HighlightManager) { }

    // ── Export to Markdown ────────────────────────────────────────────────

    async exportMarkdown(): Promise<void> {
        const highlights = this.manager.getAll();
        if (highlights.length === 0) {
            vscode.window.showInformationMessage('Highlighter: Nothing to export.');
            return;
        }

        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (!workspaceFolders) {
            vscode.window.showErrorMessage('Highlighter: No workspace folder found.');
            return;
        }

        const rootPath = workspaceFolders[0].uri.fsPath;
        const projectName = path.basename(rootPath);

        // Group by file, sorted
        const byFile = new Map<string, typeof highlights>();
        for (const h of highlights) {
            const arr = byFile.get(h.fileUri) ?? [];
            arr.push(h);
            byFile.set(h.fileUri, arr);
        }

        const lines: string[] = [
            `# Code Highlights — ${projectName}`,
            '',
            `*Exported: ${new Date().toLocaleDateString()} — ${highlights.length} highlights across ${byFile.size} file${byFile.size === 1 ? '' : 's'}*`,
            '',
        ];

        const sortedFiles = [...byFile.keys()].sort();
        for (const fileUri of sortedFiles) {
            const fsPath = vscode.Uri.parse(fileUri).fsPath;
            const relPath = path.relative(rootPath, fsPath);
            lines.push(`## ${relPath}`, '');

            const fileHighlights = (byFile.get(fileUri) ?? [])
                .sort((a, b) => a.startLine - b.startLine);

            for (const h of fileHighlights) {
                const color = getColor(h.colorId);
                const lineRef = h.startLine === h.endLine
                    ? `Line ${h.startLine + 1}`
                    : `Lines ${h.startLine + 1}–${h.endLine + 1}`;
                const note = h.note ? ` — ${h.note}` : '';
                lines.push(`- ${color.emoji} **${lineRef}** \`${color.label}\`${note}`);
            }
            lines.push('');
        }

        const outPath = path.join(rootPath, 'HIGHLIGHTS.md');
        fs.writeFileSync(outPath, lines.join('\n'), 'utf8');

        const doc = await vscode.workspace.openTextDocument(outPath);
        await vscode.window.showTextDocument(doc);
        vscode.window.showInformationMessage(`Highlighter: Exported to HIGHLIGHTS.md`);
    }

    // ── Show Stats ────────────────────────────────────────────────────────

    showStats(): void {
        const highlights = this.manager.getAll();
        if (highlights.length === 0) {
            vscode.window.showInformationMessage('Highlighter: No highlights yet.');
            return;
        }

        const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? '';

        // Count by color
        const colorCounts = new Map<string, number>();
        const fileCounts = new Map<string, number>();
        let oldest = highlights[0];
        let newest = highlights[0];

        for (const h of highlights) {
            colorCounts.set(h.colorId, (colorCounts.get(h.colorId) ?? 0) + 1);
            fileCounts.set(h.fileUri, (fileCounts.get(h.fileUri) ?? 0) + 1);
            if (h.createdAt < oldest.createdAt) oldest = h;
            if (h.createdAt > newest.createdAt) newest = h;
        }

        const colorLines = [...colorCounts.entries()]
            .sort((a, b) => b[1] - a[1])
            .map(([id, n]) => {
                const c = getColor(id);
                return `${c.emoji} ${c.label}: ${n}`;
            });

        const topFiles = [...fileCounts.entries()]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5)
            .map(([uri, n]) => {
                const fsPath = vscode.Uri.parse(uri).fsPath;
                const relPath = workspaceRoot ? path.relative(workspaceRoot, fsPath) : path.basename(fsPath);
                return `${n}x  ${relPath}`;
            });

        const panel = vscode.window.createOutputChannel('Highlighter Stats', { log: false });
        panel.clear();
        panel.appendLine(`=== Highlighter Stats ===`);
        panel.appendLine(`Total highlights : ${highlights.length}`);
        panel.appendLine(`Files annotated  : ${fileCounts.size}`);
        panel.appendLine(``);
        panel.appendLine(`By color:`);
        colorLines.forEach(l => panel.appendLine(`  ${l}`));
        panel.appendLine(``);
        panel.appendLine(`Top files:`);
        topFiles.forEach(l => panel.appendLine(`  ${l}`));
        panel.appendLine(``);
        panel.appendLine(`Oldest: ${new Date(oldest.createdAt).toLocaleString()}`);
        panel.appendLine(`Newest: ${new Date(newest.createdAt).toLocaleString()}`);
        panel.show(true);
    }
}
