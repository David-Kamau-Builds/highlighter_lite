import * as vscode from 'vscode';
import { HighlightManager } from './highlightManager';
import { getColor } from './colors';

export class HoverProvider implements vscode.HoverProvider {
    constructor(private readonly manager: HighlightManager) { }

    provideHover(
        document: vscode.TextDocument,
        position: vscode.Position,
        _token: vscode.CancellationToken
    ): vscode.Hover | undefined {
        const fileUri = document.uri.toString();
        const highlight = this.manager.findAtPosition(fileUri, position);
        if (!highlight) return undefined;

        const color = getColor(highlight.colorId);
        const date = new Date(highlight.createdAt).toLocaleDateString();

        const md = new vscode.MarkdownString();
        md.isTrusted = true; // Required for command: URIs
        md.supportHtml = false;

        md.appendMarkdown(`**${color.emoji} ${color.label}** highlight\n\n`);

        if (highlight.note) {
            md.appendMarkdown(`📝 ${highlight.note}\n\n`);
        }

        md.appendMarkdown(`*Added: ${date} · Line ${highlight.startLine + 1}*\n\n`);

        // Inline action links
        md.appendMarkdown(
            `[✏️ Edit note](command:highlighter.addNote) · ` +
            `[🎨 Change color](command:highlighter.changeColor) · ` +
            `[🗑 Remove](command:highlighter.removeHighlight)`
        );

        return new vscode.Hover(md);
    }
}
