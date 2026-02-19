import { HighlightColor } from './types';

export const COLORS: HighlightColor[] = [
    { id: 'critical', label: 'Critical', hex: '#FF4444', emoji: '🔴' },
    { id: 'important', label: 'Important', hex: '#FF8C42', emoji: '🟠' },
    { id: 'warning', label: 'Warning', hex: '#FFD966', emoji: '🟡' },
    { id: 'note', label: 'Note', hex: '#2ECC71', emoji: '🟢' },
    { id: 'reference', label: 'Reference', hex: '#3498DB', emoji: '🔵' },
    { id: 'review', label: 'Review', hex: '#9B59B6', emoji: '🟣' },
    { id: 'optimization', label: 'Optimization', hex: '#1ABC9C', emoji: '🩵' },
    { id: 'security', label: 'Security', hex: '#C0392B', emoji: '🟥' },
    { id: 'documentation', label: 'Documentation', hex: '#5DADE2', emoji: '🔷' },
    { id: 'question', label: 'Question', hex: '#BB8FCE', emoji: '🔮' },
    { id: 'archive', label: 'Archive', hex: '#95A5A6', emoji: '⬜' },
    { id: 'test', label: 'Test', hex: '#27AE60', emoji: '🟩' },
];

export const COLOR_MAP = new Map<string, HighlightColor>(
    COLORS.map(c => [c.id, c])
);

export function getColor(id: string): HighlightColor {
    return COLOR_MAP.get(id) ?? COLORS[4]; // fallback to 'reference' (blue)
}
