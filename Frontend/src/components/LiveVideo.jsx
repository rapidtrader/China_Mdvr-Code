import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import Hls from 'hls.js';
import flvjs from 'flv.js';
import { apiUrl } from '../api';
import { useMdvrLive } from '../hooks/useMdvrLive';

const getVideoListFromResponse = (videoResult) => {
  const possibleLists = [
    videoResult?.data?.data?.videos,
    videoResult?.data?.videos,
    videoResult?.data?.data?.list,
    videoResult?.data?.list
  ];

  const firstList = possibleLists.find((list) => Array.isArray(list));
  return firstList || [];
};

const getPreviewFailureMessage = (videoResult) =>
  videoResult?.message ||
  videoResult?.error ||
  videoResult?.data?.message ||
  (videoResult?.timedOut ? 'Preview request timed out' : '');

const isVendorPreviewSuccess = (videoResult) => {
  if (!videoResult?.success) return false;
  const vendorCode = videoResult?.data?.code;
  if (typeof vendorCode === 'number' && vendorCode !== 200) return false;
  return true;
};

const placeholderForChannel = (deviceId, channel, errDesc) => ({
  deviceId,
  channel,
  errCode: -1,
  errDesc: errDesc || 'Stream unavailable'
});

const isPageHttps = () =>
  typeof window !== 'undefined' && window.location?.protocol === 'https:';

const isWebRtcPlaybackUrl = (url) =>
  typeof url === 'string' && url.toLowerCase().includes('/index/api/webrtc');

const isWebSocketPlaybackUrl = (url) =>
  typeof url === 'string' &&
  (url.startsWith('ws://') ||
    url.startsWith('wss://') ||
    /\.live\.(mp4|flv)(\?|$)/i.test(url));

/** HTTPS pages cannot fetch vendor http://:9330 — play via same-origin proxy. WebRTC stays as-is (SDP proxy). */
const rewriteForBrowser = (url) => {
  if (!url || isWebRtcPlaybackUrl(url)) return url;
  let next = url;
  if (next.startsWith('ws://')) {
    next = `http://${next.slice('ws://'.length)}`;
  }
  if (isPageHttps() && next.startsWith('http://')) {
    const token =
      typeof localStorage !== 'undefined' ? localStorage.getItem('authToken') || '' : '';
    const params = new URLSearchParams({ url: next });
    if (token) params.set('token', token);
    return apiUrl(`/api/media/play?${params.toString()}`);
  }
  return next;
};

const getPlayableCandidates = (video) => {
  const directCandidates = [
    video?.hlsUrl,
    video?.hlsURL,
    video?.flvUrl,
    video?.flvURL,
    video?.wsFlv,
    video?.playUrl,
    video?.playURL,
    video?.url,
    video?.videoUrl
  ].filter((value) => typeof value === 'string' && value.trim().length > 0);

  const normalized = directCandidates.map(rewriteForBrowser);

  const webrtcUrls = normalized.filter((u) => isWebRtcPlaybackUrl(u));
  const mediaUrls = normalized.filter((u) => !isWebRtcPlaybackUrl(u));

  // HTTPS: WebRTC first (already proxied). HTTP pages can use vendor http media directly.
  if (isPageHttps()) {
    return [...webrtcUrls, ...mediaUrls];
  }
  return [...mediaUrls, ...webrtcUrls];
};

const getPlayableUrl = (video) => getPlayableCandidates(video)[0] || '';

const isVideoPlayable = (video) =>
  Boolean(getPlayableUrl(video)) && (video?.errCode === undefined || video?.errCode === 0);

const sortOnlineChannelsFirst = (list) =>
  [...list].sort((a, b) => {
    const aOnline = isVideoPlayable(a) ? 0 : 1;
    const bOnline = isVideoPlayable(b) ? 0 : 1;
    if (aOnline !== bOnline) return aOnline - bOnline;
    return (Number(a?.channel) || 0) - (Number(b?.channel) || 0);
  });

const hasDirectMediaUrl = (video) =>
  getPlayableCandidates(video).some((u) => !isWebRtcPlaybackUrl(u));

const normalizeChannelVideo = (video, deviceId, channel) => ({
  ...video,
  deviceId: video?.deviceId || deviceId,
  channel: video?.channel ?? channel,
  errCode: video?.errCode ?? (getPlayableUrl(video) ? 0 : -1),
  errDesc: video?.errDesc || video?.errMsg || ''
});

const startWebRtcPlayback = async ({ videoEl, webrtcUrl, onConnectionState }) => {
  if (!videoEl) throw new Error('Missing video element');
  if (!webrtcUrl) throw new Error('Missing webrtcUrl');

  const authToken =
    typeof localStorage !== 'undefined' ? localStorage.getItem('authToken') : null;
  if (!authToken) {
    throw new Error('No authentication token');
  }

  const pc = new RTCPeerConnection();
  const abortController = new AbortController();

  pc.addEventListener('connectionstatechange', () => {
    onConnectionState?.(pc.connectionState);
  });

  // Receive-only (same intent as demo's recvOnly: true)
  pc.addTransceiver('video', { direction: 'recvonly' });
  pc.addTransceiver('audio', { direction: 'recvonly' });

  pc.addEventListener('track', (event) => {
    if (event.streams && event.streams.length > 0) {
      videoEl.srcObject = event.streams[0];
    } else {
      videoEl.srcObject = new MediaStream([event.track]);
    }
  });

  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);

  const proxyResponse = await fetch(apiUrl('/api/media/webrtcSdp'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`
    },
    body: JSON.stringify({ sdpUrl: webrtcUrl, sdp: offer.sdp }),
    signal: abortController.signal
  });

  const proxyPayload = await proxyResponse.json().catch(() => ({}));

  if (!proxyResponse.ok || proxyPayload.success === false) {
    const parts = [
      proxyPayload.message,
      proxyPayload.errorCode && `code=${proxyPayload.errorCode}`,
      proxyPayload.error && proxyPayload.error !== proxyPayload.message ? proxyPayload.error : null,
      proxyPayload.upstreamStatus != null ? `upstream HTTP ${proxyPayload.upstreamStatus}` : null,
      proxyPayload.data != null && typeof proxyPayload.data === 'object'
        ? JSON.stringify(proxyPayload.data)
        : proxyPayload.data != null
          ? String(proxyPayload.data)
          : null
    ].filter(Boolean);
    throw new Error(
      parts.length > 0
        ? parts.join(' — ')
        : `WebRTC SDP proxy failed: HTTP ${proxyResponse.status}`
    );
  }

  if (proxyPayload.code !== 0 || !proxyPayload.sdp) {
    const detail =
      proxyPayload.msg ||
      proxyPayload.message ||
      (proxyPayload.data != null ? JSON.stringify(proxyPayload.data) : '');
    throw new Error(detail || 'WebRTC SDP exchange failed');
  }

  await pc.setRemoteDescription({ type: 'answer', sdp: proxyPayload.sdp });

  return {
    close: () => {
      abortController.abort();
      try {
        pc.getSenders().forEach((s) => s.track?.stop?.());
        pc.getReceivers().forEach((r) => r.track?.stop?.());
      } catch (_e) {
        // ignore
      }
      pc.close();
      videoEl.srcObject = null;
    }
  };
};

const StreamPlayer = ({ video, uniqueKey, onRequestAlternateStream }) => {
  const videoRef = useRef(null);
  const hlsRef = useRef(null);
  const flvRef = useRef(null);
  const webrtcRef = useRef(null);
  const alternateStreamRequestedRef = useRef(false);
  const playCandidates = useMemo(() => getPlayableCandidates(video), [video]);
  const [candidateIndex, setCandidateIndex] = useState(0);
  const playUrl = playCandidates[candidateIndex] || '';

  useEffect(() => {
    setCandidateIndex(0);
    alternateStreamRequestedRef.current = false;
  }, [uniqueKey]);

  const tryNextCandidate = () => {
    setCandidateIndex((prev) => {
      if (prev < playCandidates.length - 1) {
        return prev + 1;
      }
      return prev;
    });
  };

  useEffect(() => {
    const player = videoRef.current;

    if (!player || !playUrl) {
      return undefined;
    }

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
    if (flvRef.current) {
      flvRef.current.destroy();
      flvRef.current = null;
    }
    if (webrtcRef.current) {
      webrtcRef.current.close();
      webrtcRef.current = null;
    }

    const lowerUrl = playUrl.toLowerCase();
    const isHlsStream = lowerUrl.includes('.m3u8');
    const isFlvStream = lowerUrl.includes('.flv') && flvjs.isSupported();
    const isWebRtcStream = lowerUrl.includes('/index/api/webrtc');
    const isWsMp4Like = isWebSocketPlaybackUrl(playUrl) && flvjs.isSupported();

    if (isWebRtcStream) {
      startWebRtcPlayback({
        videoEl: player,
        webrtcUrl: playUrl,
        onConnectionState: (state) => {
          console.log('WebRTC connection state:', state);
        }
      })
        .then((ctrl) => {
          webrtcRef.current = ctrl;
        })
        .catch((e) => {
          const errMsg = e?.message || String(e);
          const streamNotFound = /stream not found/i.test(errMsg);
          if (
            streamNotFound &&
            !alternateStreamRequestedRef.current &&
            typeof onRequestAlternateStream === 'function'
          ) {
            alternateStreamRequestedRef.current = true;
            onRequestAlternateStream(video);
            return;
          }
          if (!streamNotFound) {
            console.error('WebRTC playback error:', { url: playUrl, error: errMsg });
          }
          tryNextCandidate();
        });
    } else if (isWsMp4Like || isFlvStream) {
      const flvPlayer = flvjs.createPlayer(
        {
          type: 'flv',
          url: playUrl,
          isLive: true
        },
        {
          enableStashBuffer: false
        }
      );
      flvPlayer.attachMediaElement(player);
      flvPlayer.load();
      flvPlayer.play().catch(() => {
        tryNextCandidate();
      });
      flvPlayer.on(flvjs.Events.ERROR, () => {
        tryNextCandidate();
      });
      flvRef.current = flvPlayer;
    } else if (isHlsStream && Hls.isSupported()) {
      const hls = new Hls();
      hls.loadSource(playUrl);
      hls.attachMedia(player);
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data?.fatal) {
          tryNextCandidate();
        }
      });
      hlsRef.current = hls;
    } else {
      player.src = playUrl;
    }

    const onVideoError = () => {
      console.error('Video playback error:', {
        url: playUrl,
        candidates: playCandidates,
        candidateIndex,
        mediaError: player.error,
        deviceId: video?.deviceId,
        channel: video?.channel
      });
      tryNextCandidate();
    };

    player.addEventListener('error', onVideoError);
    player.play().catch(() => {
      // Autoplay may fail due to browser policies.
    });

    return () => {
      player.removeEventListener('error', onVideoError);
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      if (flvRef.current) {
        flvRef.current.destroy();
        flvRef.current = null;
      }
      if (webrtcRef.current) {
        webrtcRef.current.close();
        webrtcRef.current = null;
      }
    };
  }, [candidateIndex, playCandidates, playUrl, uniqueKey, video, onRequestAlternateStream]);

  return (
    <video
      ref={videoRef}
      className="w-full h-full object-contain"
      controls
      autoPlay
      muted
      playsInline
    >
      Your browser does not support the video tag.
    </video>
  );
};

const LiveVideo = () => {
  const [videoData, setVideoData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [warning, setWarning] = useState('');
  const [token, setToken] = useState('');
  const [selectedDevice, setSelectedDevice] = useState('');
  const [selectedChannels, setSelectedChannels] = useState([1, 2, 3, 4, 5, 6, 7, 8]);
  const [previewWarning, setPreviewWarning] = useState('');
  const [deviceIds, setDeviceIds] = useState([]);
  const [isChannelDropdownOpen, setIsChannelDropdownOpen] = useState(false);
  const orderedVideoData = useMemo(() => sortOnlineChannelsFirst(videoData), [videoData]);
  const { connected: socketLive, gpsList, statusList, updatedAt } = useMdvrLive(deviceIds, token);
  const liveGps = gpsList.find((row) => row.deviceId === selectedDevice) || gpsList[0];
  const liveStatus =
    statusList.find((row) => row.deviceId === selectedDevice) || statusList[0];

  useEffect(() => {
    // Get token from localStorage
    const storedToken = localStorage.getItem('authToken');
    if (!storedToken) {
      setError('No authentication token found. Please login again.');
      setLoading(false);
      return;
    }
    
    setToken(storedToken);
    fetchDeviceData(storedToken);
  }, []);

  // Set up auto-refresh interval with proper dependencies
  // useEffect(() => {
  //   if (!selectedDevice || !token) return;

  //   const interval = setInterval(() => {
  //     fetchVideoPreview(token, selectedDevice, selectedChannels);
  //   }, 60000);

  //   return () => clearInterval(interval);
  // }, [selectedDevice, token, selectedChannels]);

  const fetchDeviceData = async (authToken) => {
    try {
      setLoading(true);
      setError('');
      setWarning('');

      // Get device data to get device IDs
      const deviceResponse = await fetch(apiUrl('/api/devices'), {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${authToken}`,
          'Content-Type': 'application/json'
        }
      });

      const deviceData = await deviceResponse.json();
      
      const deviceList =
        deviceData.data?.data?.list || deviceData.data?.list || [];

      if (!deviceData.success || deviceList.length === 0) {
        setError('Failed to fetch device data');
        setLoading(false);
        return;
      }

      const deviceIds = deviceList.map((device) => device.deviceId);
      setDeviceIds(deviceIds);
      
      if (deviceIds.length > 0) {
        setSelectedDevice(deviceIds[0]);
      }
    } catch (err) {
      setError('Network error. Please try again.');
      console.error('Device fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  const requestPreview = async (
    authToken,
    deviceId,
    channelList,
    playFormat,
    streamType = 0
  ) => {
    const videoResponse = await fetch(apiUrl('/api/media/previewVideo'), {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${authToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        deviceId,
        channels: channelList,
        dataType: 1,
        streamType,
        playFormat
      })
    });
    return videoResponse.json();
  };

  const closePreviewOnVendor = async (authToken, deviceId, channelList) => {
    try {
      await fetch(apiUrl('/api/media/closePreviewVideo'), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${authToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          deviceId,
          channels: channelList,
          dataType: 1,
          streamType: 0
        })
      });
    } catch {
      // best-effort
    }
  };

  const fetchBestPreviewForChannels = async (authToken, deviceId, channelList) => {
    let lastError = '';
    let webrtcOnlyVideos = [];

    for (const playFormat of [2, 1]) {
      const videoResult = await requestPreview(authToken, deviceId, channelList, playFormat, 0);
      if (!isVendorPreviewSuccess(videoResult)) {
        lastError = getPreviewFailureMessage(videoResult) || lastError;
        continue;
      }
      const videoList = getVideoListFromResponse(videoResult);
      if (videoList.length === 0) continue;
      if (videoList.some((entry) => hasDirectMediaUrl(entry))) {
        return { videos: videoList, lastError: '' };
      }
      if (webrtcOnlyVideos.length === 0) webrtcOnlyVideos = videoList;
      if (webrtcOnlyVideos.length > 0) {
        return { videos: webrtcOnlyVideos, lastError: '' };
      }
    }

    return { videos: webrtcOnlyVideos, lastError };
  };

  const fetchOneChannel = async (authToken, deviceId, channel) => {
    let lastError = '';
    for (const streamType of [0, 1]) {
      const videoResult = await requestPreview(authToken, deviceId, [channel], 2, streamType);
      if (!isVendorPreviewSuccess(videoResult)) {
        lastError = getPreviewFailureMessage(videoResult) || lastError;
        continue;
      }
      const videoList = getVideoListFromResponse(videoResult);
      if (videoList[0]) return { video: videoList[0], error: '' };
    }
    const fallback = await requestPreview(authToken, deviceId, [channel], 1, 0);
    if (isVendorPreviewSuccess(fallback)) {
      const videoList = getVideoListFromResponse(fallback);
      if (videoList[0]) return { video: videoList[0], error: '' };
    }
    return {
      video: null,
      error: getPreviewFailureMessage(fallback) || lastError || 'fail to start preview: 652'
    };
  };

  const refetchChannelForDirectPlayback = useCallback(
    async (video) => {
      const deviceId = video?.deviceId || selectedDevice;
      const channel = video?.channel;
      if (!token || !deviceId || channel == null) return;

      const videoResult = await requestPreview(token, deviceId, [channel], 1);
      if (!isVendorPreviewSuccess(videoResult)) return;
      const videoList = getVideoListFromResponse(videoResult);
      const match = videoList.find((entry) => entry?.channel === channel) || videoList[0];
      if (match && hasDirectMediaUrl(match)) {
        setVideoData((prev) =>
          prev.map((row) =>
            row.channel === channel ? normalizeChannelVideo(match, deviceId, channel) : row
          )
        );
      }
    },
    [token, selectedDevice]
  );

  const fetchVideoPreview = async (authToken, deviceId, channels = selectedChannels) => {
    const sortedChannels = [...channels].sort((a, b) => a - b);
    if (sortedChannels.length === 0) {
      setVideoData([]);
      setPreviewWarning('');
      return;
    }

    try {
      setLoading(true);
      setError('');
      setPreviewWarning('');
      setVideoData(sortedChannels.map((ch) => placeholderForChannel(deviceId, ch, 'Connecting…')));

      await closePreviewOnVendor(authToken, deviceId, sortedChannels);

      const batch = await fetchBestPreviewForChannels(authToken, deviceId, sortedChannels);
      let lastError = batch.lastError || '';
      const mergedByChannel = new Map();

      batch.videos.forEach((video) => {
        const ch = video?.channel;
        if (ch != null) {
          mergedByChannel.set(ch, normalizeChannelVideo(video, deviceId, ch));
        }
      });

      const missing = sortedChannels.filter((ch) => !mergedByChannel.has(ch));
      const skipPerChannelRetry = /timeout/i.test(lastError);
      if (missing.length > 0 && !skipPerChannelRetry) {
        const queue = [...missing];
        const workers = Array.from({ length: Math.min(2, queue.length) }, async () => {
          while (queue.length > 0) {
            const ch = queue.shift();
            const one = await fetchOneChannel(authToken, deviceId, ch);
            if (one.error) lastError = one.error;
            mergedByChannel.set(
              ch,
              one.video
                ? normalizeChannelVideo(one.video, deviceId, ch)
                : placeholderForChannel(deviceId, ch, one.error || lastError)
            );
            setVideoData(
              sortedChannels.map(
                (channel) =>
                  mergedByChannel.get(channel) ||
                  placeholderForChannel(deviceId, channel, 'Connecting…')
              )
            );
          }
        });
        await Promise.all(workers);
      }

      const displayList = sortedChannels.map(
        (ch) =>
          mergedByChannel.get(ch) ||
          placeholderForChannel(deviceId, ch, lastError || 'Stream unavailable')
      );

      setVideoData(displayList);

      const playableCount = displayList.filter((v) => isVideoPlayable(v)).length;
      if (playableCount === 0) {
        setError(
          /652/.test(lastError)
            ? 'Vendor cannot start live video (652). Device is offline, ACC is off, or SIM/APN is not connected — this is not an app bug.'
            : lastError || 'Failed to fetch video preview'
        );
      } else if (playableCount < sortedChannels.length) {
        setPreviewWarning(
          `${playableCount} of ${sortedChannels.length} channel(s) streaming. Others may be offline.`
        );
      }
    } catch (err) {
      setError('Network error. Please try again.');
      console.error('Video preview fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleDeviceChange = (deviceId) => {
    setSelectedDevice(deviceId);
  };

  const handleChannelChange = (channel) => {
    setSelectedChannels((prev) => {
      if (prev.includes(channel)) {
        return prev.filter((c) => c !== channel);
      } else {
        return [...prev, channel];
      }
    });
  };

  useEffect(() => {
    if (!token || !selectedDevice) return undefined;
    if (selectedChannels.length === 0) {
      setVideoData([]);
      return undefined;
    }

    const timer = setTimeout(() => {
      fetchVideoPreview(token, selectedDevice, selectedChannels);
    }, 350);

    return () => clearTimeout(timer);
  }, [token, selectedDevice, selectedChannels]);

  const handleRefresh = () => {
    if (token && selectedDevice) {
      fetchVideoPreview(token, selectedDevice);
    }
  };

  const showBlockingLoader = loading && videoData.length === 0 && !error;

  if (showBlockingLoader) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading video preview...</p>
        </div>
      </div>
    );
  }

  if (error && videoData.length === 0) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center max-w-lg px-4">
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded relative mb-4" role="alert">
            <span className="block sm:inline">{error}</span>
          </div>
          <button
            type="button"
            onClick={handleRefresh}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-2 px-4 rounded"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 mt-16 sm:mt-0">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center mb-4 sm:mb-6 space-y-4 sm:space-y-0">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Live Video Preview</h1>
          <p className="text-gray-600 mt-1 text-sm sm:text-base">Real-time video streaming from MDVR devices</p>
          <p className="mt-1 text-xs text-gray-500">
            Socket {socketLive ? 'live' : 'connecting…'}
            {updatedAt ? ` · ${new Date(updatedAt).toLocaleTimeString()}` : ''}
            {liveStatus
              ? ` · ${liveStatus.state === 1 ? 'Device Online' : 'Device Offline'} · ACC ${liveStatus.accState === 0 ? 'OFF' : 'ON'}`
              : ''}
            {liveGps?.gps
              ? ` · ${Number(liveGps.gps.latitude).toFixed(5)}, ${Number(liveGps.gps.longitude).toFixed(5)} · ${liveGps.gps.speed ?? 0} km/h`
              : ''}
          </p>
        </div>
        <button
          onClick={handleRefresh}
          className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2 px-4 rounded-lg flex items-center shadow transition-colors duration-200 text-sm sm:text-base"
        >
          <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          Refresh
        </button>
      </div>

      {warning && (
        <div className="mb-4 rounded-md border border-yellow-300 bg-yellow-50 px-4 py-3 text-sm text-yellow-800">
          {warning}
        </div>
      )}

      {error && videoData.length > 0 && (
        <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {previewWarning && (
        <div className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {previewWarning}
        </div>
      )}

      {loading && videoData.length > 0 && (
        <div className="mb-4 text-sm text-indigo-700">Updating streams for selected channels…</div>
      )}

      {/* Controls */}
      <div className="bg-white rounded-lg shadow-md p-4 mb-4 sm:mb-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Select Device</label>
            <select
              value={selectedDevice}
              onChange={(e) => handleDeviceChange(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {deviceIds.map(deviceId => (
                <option key={deviceId} value={deviceId}>{deviceId}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Select Channels</label>
            <div className="relative">
              <button
                onClick={() => setIsChannelDropdownOpen(!isChannelDropdownOpen)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white text-left flex items-center justify-between"
              >
                <span>
                  {selectedChannels.length === 0
                    ? 'Select channels'
                    : selectedChannels.length === 1
                      ? `Channel ${selectedChannels[0]}`
                      : `${selectedChannels.length} channels selected`}
                </span>
                <svg
                  className={`w-4 h-4 transition-transform ${isChannelDropdownOpen ? 'rotate-180' : ''}`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              {isChannelDropdownOpen && (
                <div className="absolute z-10 mt-1 w-full bg-white border border-gray-300 rounded-md shadow-lg max-h-60 overflow-auto">
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((channel) => (
                    <button
                      key={channel}
                      onClick={() => handleChannelChange(channel)}
                      className="w-full px-3 py-2 text-left hover:bg-gray-100 flex items-center justify-between"
                    >
                      <span>Channel {channel}</span>
                      {selectedChannels.includes(channel) && (
                        <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Status</label>
            <div className="flex items-center">
              <div className={`w-3 h-3 rounded-full mr-2 ${videoData.length > 0 ? 'bg-green-400' : 'bg-red-400'}`}></div>
              <span className="text-sm text-gray-600">
                {videoData.length > 0 ? 'Stream Active' : 'No Stream'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Video Grid — one tile per selected channel */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
        {(orderedVideoData.length > 0
          ? orderedVideoData
          : selectedChannels.map((ch) => placeholderForChannel(selectedDevice, ch, 'Loading…'))
        ).map((video) => (
          <div key={`${video.deviceId}_${video.channel}`} className="bg-white rounded-lg shadow-lg overflow-hidden">
            <div className="bg-gray-900 aspect-video relative">
              {isVideoPlayable(video) ? (
                <StreamPlayer
                  video={video}
                  uniqueKey={`${video.deviceId}_${video.channel}_${getPlayableUrl(video)}`}
                  onRequestAlternateStream={refetchChannelForDirectPlayback}
                />
              ) : (
                <div className="flex items-center justify-center h-full">
                  <div className="text-center text-white">
                    <svg className="w-16 h-16 mx-auto mb-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                    <p className="text-gray-400">Video Stream Unavailable</p>
                    <p className="text-sm text-gray-500 mt-2">{video.errDesc || 'Connection error'}</p>
                  </div>
                </div>
              )}
            </div>
            <div className="p-3 sm:p-4">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center mb-2 space-y-2 sm:space-y-0">
                <h3 className="text-base sm:text-lg font-semibold text-gray-900">Channel {video.channel}</h3>
                <div className={`px-2 py-1 rounded-full text-xs font-medium ${
                  isVideoPlayable(video) ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                }`}>
                  {isVideoPlayable(video) ? 'Online' : 'Offline'}
                </div>
              </div>
              <div className="space-y-1 text-sm text-gray-600">
                <div className="flex justify-between">
                  <span>Device ID:</span>
                  <span className="font-medium text-gray-900">{video.deviceId}</span>
                </div>
                {video.plateNumber && (
                  <div className="flex justify-between">
                    <span>Plate Number:</span>
                    <span className="font-medium text-gray-900">{video.plateNumber}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  {/* <span>Stream URL:</span>
                  <span className="text-xs text-blue-600 truncate max-w-[150px] sm:max-w-[200px]" title={getPlayableUrl(video)}>
                    {getPlayableUrl(video) ? getPlayableUrl(video) : 'N/A'}
                  </span> */}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {videoData.length === 0 && selectedChannels.length === 0 && !loading && (
        <div className="text-center py-12">
          <svg className="w-24 h-24 mx-auto text-gray-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
          </svg>
          <p className="text-gray-600 text-lg">No video streams available</p>
          <p className="text-gray-500 text-sm mt-2">Select a device and channel to start streaming</p>
        </div>
      )}
    </div>
  );
};

export default LiveVideo;
