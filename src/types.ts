export interface HighlightColor {
    id: string;
    label: string;
    hex: string;
    emoji: string;
}

export interface Highlight {
    id: string;
    fileUri: string;
    startLine: number;
    startChar: number;
    endLine: number;
    endChar: number;
    colorId: string;
    note?: string;
    createdAt: number;
}

export interface WorkspaceData {
    version: number;
    highlights: Highlight[];
}

export interface HighlightTreeItem {
    type: 'file' | 'highlight';
    label: string;
    fileUri?: string;
    highlight?: Highlight;
}
