import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { Highlight, WorkspaceData } from './types';

const GITIGNORE_ENTRY_PREFIX = '.vscode/highlights';
const CURRENT_VERSION = 1;
const SAVE_DEBOUNCE_MS = 500;

export class StorageManager {
    private storageDir: string | undefined;
    private filename: string = 'highlights.json';
    private saveTimer: NodeJS.Timeout | undefined;
    private dirty = false;

    constructor(filename: string = 'highlights.json') {
        this.filename = filename;
        this.storageDir = this.resolveStorageDir();
    }

    setFilename(filename: string): void {
        this.filename = filename;
    }

    private resolveStorageDir(): string | undefined {
        const folders = vscode.workspace.workspaceFolders;
        if (!folders || folders.length === 0) return undefined;
        return path.join(folders[0].uri.fsPath, '.vscode');
    }

    private get storagePath(): string | undefined {
        return this.storageDir ? path.join(this.storageDir, this.filename) : undefined;
    }

    load(): WorkspaceData {
        const filePath = this.storagePath;
        if (!filePath) return this.emptyData();

        try {
            if (!fs.existsSync(filePath)) return this.emptyData();
            const raw = fs.readFileSync(filePath, 'utf8');
            const parsed = JSON.parse(raw) as WorkspaceData;
            if (!parsed || !Array.isArray(parsed.highlights)) return this.emptyData();
            return { version: parsed.version ?? CURRENT_VERSION, highlights: parsed.highlights };
        } catch {
            return this.emptyData();
        }
    }

    scheduleSave(highlights: Highlight[]): void {
        this.dirty = true;
        if (this.saveTimer) clearTimeout(this.saveTimer);
        this.saveTimer = setTimeout(() => this.flush(highlights), SAVE_DEBOUNCE_MS);
    }

    flush(highlights: Highlight[]): void {
        if (this.saveTimer) {
            clearTimeout(this.saveTimer);
            this.saveTimer = undefined;
        }
        if (!this.dirty && highlights.length === 0) return;
        this.persist(highlights);
        this.dirty = false;
    }

    private persist(highlights: Highlight[]): void {
        const filePath = this.storagePath;
        if (!filePath) return;

        try {
            const dir = path.dirname(filePath);
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

            const data: WorkspaceData = { version: CURRENT_VERSION, highlights };
            fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
            this.ensureGitignore();
        } catch (err) {
            console.error('[Highlighter] Failed to save highlights:', err);
        }
    }

    private ensureGitignore(): void {
        const folders = vscode.workspace.workspaceFolders;
        if (!folders || folders.length === 0) return;

        const gitignorePath = path.join(folders[0].uri.fsPath, '.gitignore');
        // Match any .vscode/highlights*.json pattern
        const entry = '.vscode/highlights*.json';

        try {
            let content = '';
            if (fs.existsSync(gitignorePath)) {
                content = fs.readFileSync(gitignorePath, 'utf8');
                // Check for any existing highlights entry
                if (content.includes(GITIGNORE_ENTRY_PREFIX)) return;
                if (!content.endsWith('\n')) content += '\n';
            }
            fs.appendFileSync(gitignorePath, `${entry}\n`, 'utf8');
        } catch {
            // Non-fatal
        }
    }

    private emptyData(): WorkspaceData {
        return { version: CURRENT_VERSION, highlights: [] };
    }

    dispose(): void {
        if (this.saveTimer) clearTimeout(this.saveTimer);
    }
}
