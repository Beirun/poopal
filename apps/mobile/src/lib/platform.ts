/** True inside the Tauri shell (a device or the desktop window), false in a plain browser or in tests. */
export const isTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
