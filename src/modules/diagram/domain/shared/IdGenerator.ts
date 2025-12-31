export function generateId(prefix: string = ''): string {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
        return prefix + crypto.randomUUID();
    }
    // Fallback
    return prefix + Math.random().toString(36).slice(2) + Date.now().toString(36);
}
