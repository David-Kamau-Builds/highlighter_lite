import * as vscode from 'vscode';
import { Highlight } from './types';
import { StorageManager } from './storageManager';

const WARN_THRESHOLD = 500;
const MAX_HIGHLIGHTS = 1000;

export class HighlightManager {
    /** fileUri → highlights for that file */
    private store = new Map<string, Highlight[]>();
    private _onDidChange = new vscode.EventEmitter<void>();
    readonly onDidChange = this._onDidChange.event;

    constructor(private readonly storage: StorageManager) {
        this.loadFromDisk();
    }

    // ─── Load ────────────────────────────────────────────────────────────────

    private loadFromDisk(): void {
        const data = this.storage.load();
        this.store.clear();
        for (const h of data.highlights) {
            const arr = this.store.get(h.fileUri) ?? [];
            arr.push(h);
            this.store.set(h.fileUri, arr);
        }
    }

    reload(): void {
        this.loadFromDisk();
        this._onDidChange.fire();
    }

    // ─── CRUD ────────────────────────────────────────────────────────────────

    add(highlight: Highlight): boolean {
        const total = this.totalCount();
        if (total >= MAX_HIGHLIGHTS) {
            vscode.window.showWarningMessage(
                `Highlighter: reached the maximum of ${MAX_HIGHLIGHTS} highlights. Remove some before adding new ones.`
            );
            return false;
        }
        if (total === WARN_THRESHOLD) {
            vscode.window.showInformationMessage(
                `Highlighter: you have ${WARN_THRESHOLD} highlights. Consider cleaning up to maintain performance.`
            );
        }

        const arr = this.store.get(highlight.fileUri) ?? [];
        arr.push(highlight);
        this.store.set(highlight.fileUri, arr);
        this.save();
        this._onDidChange.fire();
        return true;
    }

    remove(id: string): boolean {
        for (const [uri, arr] of this.store) {
            const idx = arr.findIndex(h => h.id === id);
            if (idx !== -1) {
                arr.splice(idx, 1);
                if (arr.length === 0) this.store.delete(uri);
                this.save();
                this._onDidChange.fire();
                return true;
            }
        }
        return false;
    }

    updateNote(id: string, note: string): boolean {
        for (const arr of this.store.values()) {
            const h = arr.find(x => x.id === id);
            if (h) {
                h.note = note;
                this.save();
                this._onDidChange.fire();
                return true;
            }
        }
        return false;
    }

    changeColor(id: string, colorId: string): boolean {
        for (const arr of this.store.values()) {
            const h = arr.find(x => x.id === id);
            if (h) {
                h.colorId = colorId;
                this.save();
                this._onDidChange.fire();
                return true;
            }
        }
        return false;
    }

    /** Replace all highlights for a single file atomically — used by DriftTracker */
    bulkUpdate(fileUri: string, highlights: Highlight[]): void {
        if (highlights.length === 0) {
            this.store.delete(fileUri);
        } else {
            this.store.set(fileUri, highlights);
        }
        this.save();
        this._onDidChange.fire();
    }

    getForFile(fileUri: string): Highlight[] {
        return this.store.get(fileUri) ?? [];
    }

    getAll(): Highlight[] {
        const all: Highlight[] = [];
        for (const arr of this.store.values()) all.push(...arr);
        return all;
    }

    getAllFiles(): string[] {
        return [...this.store.keys()];
    }

    findAtPosition(fileUri: string, position: vscode.Position): Highlight | undefined {
        const highlights = this.getForFile(fileUri);
        return highlights.find(h => {
            const start = new vscode.Position(h.startLine, h.startChar);
            const end = new vscode.Position(h.endLine, h.endChar);
            const range = new vscode.Range(start, end);
            return range.contains(position);
        });
    }

    findOverlapping(fileUri: string, range: vscode.Range): Highlight | undefined {
        return this.getForFile(fileUri).find(h => {
            const hRange = new vscode.Range(h.startLine, h.startChar, h.endLine, h.endChar);
            return hRange.intersection(range) !== undefined;
        });
    }

    findById(id: string): Highlight | undefined {
        for (const arr of this.store.values()) {
            const found = arr.find(h => h.id === id);
            if (found) return found;
        }
        return undefined;
    }

    clearAll(): void {
        this.store.clear();
        this.save();
        this._onDidChange.fire();
    }

    totalCount(): number {
        let n = 0;
        for (const arr of this.store.values()) n += arr.length;
        return n;
    }

    // ─── Persistence ─────────────────────────────────────────────────────────

    private save(): void {
        this.storage.scheduleSave(this.getAll());
    }

    flushNow(): void {
        this.storage.flush(this.getAll());
    }

    dispose(): void {
        this._onDidChange.dispose();
    }
}
