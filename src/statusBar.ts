import * as vscode from 'vscode';
import { HighlightManager } from './highlightManager';

export class StatusBarManager {
    private item: vscode.StatusBarItem;

    constructor(private readonly manager: HighlightManager) {
        this.item = vscode.window.createStatusBarItem(
            vscode.StatusBarAlignment.Right,
            100
        );
        this.item.command = 'highlighter.search';
        this.item.name = 'Highlighter Lite';
        this.update();
        this.item.show();

        manager.onDidChange(() => this.update());
    }

    private update(): void {
        const total = this.manager.totalCount();
        if (total === 0) {
            this.item.text = '$(tag) Highlights';
            this.item.tooltip = 'No highlights — click to search';
        } else {
            this.item.text = `$(tag) ${total}`;
            this.item.tooltip = this.buildTooltip(total);
        }
    }

    private buildTooltip(total: number): vscode.MarkdownString {
        const md = new vscode.MarkdownString();
        md.appendMarkdown(`**${total} highlight${total === 1 ? '' : 's'}**\n\n`);

        // Count by color (top 3)
        const counts = new Map<string, number>();
        for (const h of this.manager.getAll()) {
            counts.set(h.colorId, (counts.get(h.colorId) ?? 0) + 1);
        }
        const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
        for (const [colorId, count] of sorted) {
            md.appendMarkdown(`${count}× ${colorId}\n\n`);
        }
        md.appendMarkdown('*Click to search highlights*');
        return md;
    }

    dispose(): void {
        this.item.dispose();
    }
}
