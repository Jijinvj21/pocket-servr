import { create } from 'zustand';

/** One-line status message at the top of the screen (downloads, errors). */
type Toast = { text: string; progress?: number; id: number } | null;
export const useToast = create<{ toast: Toast }>(() => ({ toast: null }));
let timer: ReturnType<typeof setTimeout> | undefined;

export function showToast(text: string, opts: { progress?: number; sticky?: boolean } = {}) {
  clearTimeout(timer);
  useToast.setState({ toast: { text, progress: opts.progress, id: Date.now() } });
  if (!opts.sticky) timer = setTimeout(() => useToast.setState({ toast: null }), 3000);
}
