export interface CaptureScaleLimits {
  desired: number;
  maxDim: number;
  maxPixels: number;
}

export const DESKTOP_CAPTURE_LIMITS: CaptureScaleLimits = {
  desired: 2.5,
  maxDim: 10500,
  maxPixels: 28_000_000,
};

export const CONSTRAINED_WEBKIT_CAPTURE_LIMITS: CaptureScaleLimits = {
  desired: 2,
  maxDim: 4096,
  maxPixels: 16_000_000,
};

/**
 * Detects iOS / iPadOS / Safari-WebKit browsers whose hardware canvas surface
 * caps out around 4096x4096 / ~16.7M pixels before silently returning a blank canvas.
 */
export function isConstrainedCanvasBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIosDevice = /iPhone|iPad|iPod/i.test(ua);
  const isIpadDesktopMode =
    navigator.platform === 'MacIntel' &&
    typeof navigator.maxTouchPoints === 'number' &&
    navigator.maxTouchPoints > 1;
  const isSafariWebKit =
    /Safari/i.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|Edg|OPR|Android/i.test(ua);
  return isIosDevice || isIpadDesktopMode || isSafariWebKit;
}

export function resolveCaptureScale(
  width: number,
  height: number,
  forceConstrainedLimits?: boolean
): number {
  const constrained = forceConstrainedLimits ?? isConstrainedCanvasBrowser();
  const { desired, maxDim, maxPixels } = constrained
    ? CONSTRAINED_WEBKIT_CAPTURE_LIMITS
    : DESKTOP_CAPTURE_LIMITS;

  const safeW = Math.max(1, Number.isFinite(width) ? width : 1);
  const safeH = Math.max(1, Number.isFinite(height) ? height : 1);

  let scale = desired;
  if (safeW * scale > maxDim) {
    scale = Math.min(scale, maxDim / safeW);
  }
  if (safeH * scale > maxDim) {
    scale = Math.min(scale, maxDim / safeH);
  }
  if (safeW * safeH * scale * scale > maxPixels) {
    scale = Math.min(scale, Math.sqrt(maxPixels / (safeW * safeH)));
  }

  // On constrained WebKit browsers we must honor maxDim / maxPixels strictly (floor 0.25)
  // so exports never trip Safari's silent blank-canvas threshold on tall surfaces.
  const minFloor = constrained ? 0.25 : 1;
  return Math.max(minFloor, Math.min(desired, scale));
}
