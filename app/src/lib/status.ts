import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { ApiError, hostJson } from './api';
import { useSession } from './session';
import { showToast } from './toast';
import type { HostInfo } from './types';

/** Client mode: poll the host every 10 s for status; a rejected key means the host ended the session. */
export function useHostStatus() {
  const host = useSession((s) => s.mode === 'client' ? s.host : null);
  const q = useQuery({ queryKey: ['stat', host?.base, host?.key], enabled: !!host, refetchInterval: 10_000, retry: 1, queryFn: () => hostJson<HostInfo>('/stat') });
  useEffect(() => {
    const set = useSession.getState().set;
    if (q.data) set({ info: q.data, conn: 'online' });
    else if (q.error instanceof ApiError && q.error.code === 'bad_key') {
      showToast('The host ended the session. Scan the new code to join again.');
      useSession.getState().disconnect();
    } else if (q.isError) set({ conn: 'offline' });
  }, [q.data, q.error, q.isError]);
}
