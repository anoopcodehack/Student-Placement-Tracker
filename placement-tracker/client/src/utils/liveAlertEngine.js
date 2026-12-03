/**
 * Plays a synthesized dual-tone notification bell chime using the Web Audio API.
 * Safe in headless/test environments and respects browser audio policies cleanly.
 */
export function playAlertChime(mode = 'shortlist') {
  try {
    const AudioCtx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AudioCtx) return false;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playNote = (freq, startOffset, duration, gainPeak) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = mode === 'shortlist' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(gainPeak, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    if (mode === 'shortlist') {
      // Uplifting 3-note triumph chime (C5 -> E5 -> G5)
      playNote(523.25, 0, 0.18, 0.14);
      playNote(659.25, 0.12, 0.2, 0.16);
      playNote(783.99, 0.24, 0.35, 0.18);
    } else {
      // Subtle soft pop for live ticker count update
      playNote(660, 0, 0.1, 0.05);
    }

    setTimeout(() => {
      try { ctx.close(); } catch { /* ignore */ }
    }, 900);
    return true;
  } catch {
    return false;
  }
}

export function getPushPermissionStatus() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return window.Notification.permission;
}

export async function requestBrowserPushPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (window.Notification.permission === 'granted') {
    return 'granted';
  }
  try {
    return await window.Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

/**
 * Triggers a native desktop or mobile browser push notification when granted.
 */
export async function showBrowserPushNotification({ title, body, tag = 'placetrack-alert' }) {
  try {
    if (typeof window === 'undefined' || !('Notification' in window)) return false;
    if (window.Notification.permission !== 'granted') return false;

    const options = {
      body,
      icon: '/Sayhadri-Logo-02.jpg',
      badge: '/Sayhadri-Logo-02.jpg',
      tag,
      renotify: true,
    };

    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      const reg = await navigator.serviceWorker.ready;
      if (reg?.showNotification) {
        await reg.showNotification(title, options);
        return true;
      }
    }

    new window.Notification(title, options);
    return true;
  } catch {
    return false;
  }
}
