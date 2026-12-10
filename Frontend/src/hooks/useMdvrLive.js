import { useEffect, useMemo, useState } from 'react';
import { getMdvrSocket } from '../socket';

const listFromPayload = (payload) => payload?.data?.data?.list || payload?.data?.list || [];

export const useMdvrLive = (deviceIds = [], token = '') => {
  const [connected, setConnected] = useState(false);
  const [gpsList, setGpsList] = useState([]);
  const [statusList, setStatusList] = useState([]);
  const [updatedAt, setUpdatedAt] = useState(null);

  const idsKey = useMemo(
    () => (Array.isArray(deviceIds) ? deviceIds.filter(Boolean).join(',') : ''),
    [deviceIds]
  );

  useEffect(() => {
    if (!token || !idsKey) return undefined;

    const socket = getMdvrSocket();
    const ids = idsKey.split(',');

    const onConnect = () => {
      setConnected(true);
      socket.emit('mdvr:subscribe', { token, deviceIds: ids });
    };
    const onDisconnect = () => setConnected(false);
    const onGps = (payload) => {
      setGpsList(listFromPayload(payload));
      setUpdatedAt(payload?.ts || Date.now());
    };
    const onStatus = (payload) => {
      setStatusList(listFromPayload(payload));
      setUpdatedAt(payload?.ts || Date.now());
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('mdvr:gps', onGps);
    socket.on('mdvr:status', onStatus);

    if (socket.connected) {
      onConnect();
    }

    return () => {
      socket.emit('mdvr:unsubscribe');
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('mdvr:gps', onGps);
      socket.off('mdvr:status', onStatus);
    };
  }, [token, idsKey]);

  return { connected, gpsList, statusList, updatedAt };
};