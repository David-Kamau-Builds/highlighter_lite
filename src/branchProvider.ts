import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import * as cp from 'child_process';

export class BranchProvider {
    private currentBranch: string = 'default';
    private watcher: vscode.FileSystemWatcher | undefined;
    private readonly _onBranchChange = new vscode.EventEmitter<string>();
    readonly onBranchChange = this._onBranchChange.event;

    constructor() {
        this.currentBranch = this.detectBranch();
        this.watchGitHead();
    }

    /** Returns the storage filename based on branch-aware config */
    getStorageFilename(): string {
        const config = vscode.workspace.getConfiguration('highlighter');
        const branchAware: boolean = config.get('branchAware', false);
        if (!branchAware || this.currentBranch === 'default') {
            return 'highlights.json';
        }
        // Sanitize branch name for filesystem
        const safe = this.currentBranch.replace(/[^a-zA-Z0-9-_]/g, '_');
        return `highlights.${safe}.json`;
    }

    getBranch(): string {
        return this.currentBranch;
    }

    private detectBranch(): string {
        const folders = vscode.workspace.workspaceFolders;
        if (!folders || folders.length === 0) return 'default';

        try {
            const result = cp.execSync('git rev-parse --abbrev-ref HEAD', {
                cwd: folders[0].uri.fsPath,
                timeout: 2000,
                encoding: 'utf8',
                stdio: ['ignore', 'pipe', 'ignore'],
            });
            return result.trim() || 'default';
        } catch {
            return 'default'; // Not a git repo or git not installed
        }
    }

    private watchGitHead(): void {
        const folders = vscode.workspace.workspaceFolders;
        if (!folders || folders.length === 0) return;

        const gitHeadPath = path.join(folders[0].uri.fsPath, '.git', 'HEAD');
        if (!fs.existsSync(gitHeadPath)) return;

        // Watch .git/HEAD for branch switches
        this.watcher = vscode.workspace.createFileSystemWatcher(
            new vscode.RelativePattern(
                path.join(folders[0].uri.fsPath, '.git'),
                'HEAD'
            )
        );

        this.watcher.onDidChange(() => {
            const newBranch = this.detectBranch();
            if (newBranch !== this.currentBranch) {
                this.currentBranch = newBranch;
                this._onBranchChange.fire(newBranch);
            }
        });
    }

    dispose(): void {
        this.watcher?.dispose();
        this._onBranchChange.dispose();
    }
}
