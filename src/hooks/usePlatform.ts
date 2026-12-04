import { useState, useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import type { DeviceInfo, Platform } from '../types';

export function usePlatform() {
  const [deviceInfo, setDeviceInfo] = useState<DeviceInfo | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    invoke<DeviceInfo>('get_device_info')
      .then((info) => {
        if (mounted) setDeviceInfo(info);
      })
      .catch(console.error)
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => { mounted = false; };
  }, []);

  const isMobile = deviceInfo?.platform === 'android' || deviceInfo?.platform === 'ios';
  const isAndroid = deviceInfo?.platform === 'android';
  const isIOS = deviceInfo?.platform === 'ios';
  const isTablet = deviceInfo?.isTablet ?? false;

  return { deviceInfo, loading, isMobile, isAndroid, isIOS, isTablet };
}

export function usePermissions() {
  const { isMobile, isAndroid } = usePlatform();
  const [states, setStates] = useState<Record<string, { granted: boolean; canRequest: boolean }>>({});

  const check = async (permission: string) => {
    if (!isMobile) return { granted: true, canRequest: false };
    try {
      const state = await invoke<{ granted: boolean; canRequest: boolean }>('check_permission', { permission });
      setStates(prev => ({ ...prev, [permission]: state }));
      return state;
    } catch (e) {
      console.error(`Permission check failed: ${permission}`, e);
      return { granted: false, canRequest: false };
    }
  };

  const request = async (permission: string) => {
    if (!isMobile) return { granted: true, canRequest: false };
    try {
      const state = await invoke<{ granted: boolean; canRequest: boolean }>('request_permission', { permission });
      setStates(prev => ({ ...prev, [permission]: state }));
      return state;
    } catch (e) {
      console.error(`Permission request failed: ${permission}`, e);
      return { granted: false, canRequest: false };
    }
  };

  const ensure = async (permission: string) => {
    const state = await check(permission);
    if (!state.granted && state.canRequest) {
      return request(permission);
    }
    return state;
  };

  return { check, request, ensure, states };
}