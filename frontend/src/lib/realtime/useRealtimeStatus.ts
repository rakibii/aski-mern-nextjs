import { useSyncExternalStore } from 'react';
import {
  getRealtimeState,
  getServerRealtimeState,
  subscribeRealtimeStatus,
  type RealtimeState,
} from './status';

/** The live connection's current state, shared by the whole tab. */
export const useRealtimeStatus = (): RealtimeState =>
  useSyncExternalStore(subscribeRealtimeStatus, getRealtimeState, getServerRealtimeState);

export default useRealtimeStatus;
