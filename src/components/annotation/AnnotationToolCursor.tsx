import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAnnotationToolState } from './AnnotationContext';
import { isDarkThemeActive, resolveDisplayStrokeColor } from './strokeEngine';
import type { AnnotationTool, EraserMode, LassoMode } from './types';

type CursorImageSetMode = 'standard' | 'webkit' | 'url';

interface HardwareCursorAsset {
  cssValue: string;
  previewSrc: string;
  logicalW: number;
  logicalH: number;
  hotspotX: number;
  hotspotY: number;
  ready: boolean;
  waiters: Set<() => void>;
}

let cachedImageSetMode: CursorImageSetMode | null = null;
let cachedImageSetScales: readonly number[] | null = null;
const cursorAssetCache = new Map<string, HardwareCursorAsset>();
const MAX_CURSOR_CACHE_ENTRIES = 64;
const FRACTIONAL_CURSOR_SCALES = [1, 1.25, 1.5, 1.75, 2] as const;
const INTEGER_CURSOR_SCALES = [1, 2] as const;

function getCursorImageSetConfig(): { mode: CursorImageSetMode; scales: readonly number[] } {
  if (cachedImageSetMode && cachedImageSetScales) {
    return { mode: cachedImageSetMode, scales: cachedImageSetScales };
  }
  if (typeof CSS === 'undefined' || typeof CSS.supports !== 'function') {
    cachedImageSetMode = 'url';
    cachedImageSetScales = INTEGER_CURSOR_SCALES;
    return { mode: cachedImageSetMode, scales: cachedImageSetScales };
  }

  const probe =
    'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

  if (
    CSS.supports(
      'cursor',
      `image-set(url("${probe}") 1x, url("${probe}") 1.5x, url("${probe}") 2x) 9 45, default`
    )
  ) {
    cachedImageSetMode = 'standard';
    cachedImageSetScales = FRACTIONAL_CURSOR_SCALES;
  } else if (
    CSS.supports(
      'cursor',
      `image-set(url("${probe}") 1x, url("${probe}") 2x) 9 45, default`
    )
  ) {
    cachedImageSetMode = 'standard';
    cachedImageSetScales = INTEGER_CURSOR_SCALES;
  } else if (
    CSS.supports(
      'cursor',
      `-webkit-image-set(url("${probe}") 1x, url("${probe}") 1.5x, url("${probe}") 2x) 9 45, default`
    )
  ) {
    cachedImageSetMode = 'webkit';
    cachedImageSetScales = FRACTIONAL_CURSOR_SCALES;
  } else if (
    CSS.supports(
      'cursor',
      `-webkit-image-set(url("${probe}") 1x, url("${probe}") 2x) 9 45, default`
    )
  ) {
    cachedImageSetMode = 'webkit';
    cachedImageSetScales = INTEGER_CURSOR_SCALES;
  } else {
    cachedImageSetMode = 'url';
    cachedImageSetScales = INTEGER_CURSOR_SCALES;
  }

  return { mode: cachedImageSetMode, scales: cachedImageSetScales };
}

function addRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function createOffscreenCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

function downsampleCanvas(
  src: HTMLCanvasElement,
  targetW: number,
  targetH: number
): HTMLCanvasElement {
  const dst = document.createElement('canvas');
  dst.width = targetW;
  dst.height = targetH;
  const ctx = dst.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, 0, 0, targetW, targetH);
  }
  return dst;
}

/**
 * Renders a tool cursor at 4x supersampled resolution with a baked soft studio
 * drop shadow, step-downsamples cleanly to 1x..2x fractional/Retina PNGs,
 * pre-decodes the edge sprite bitmap, and returns a cached OS-Hardware `cursor` CSS string.
 */
function renderSupersampledHardwareCursor(
  cacheKey: string,
  logicalW: number,
  logicalH: number,
  hotspotX: number,
  hotspotY: number,
  fallback: string,
  drawTool: (ctx: CanvasRenderingContext2D, scale: number) => void
): HardwareCursorAsset {
  const hit = cursorAssetCache.get(cacheKey);
  if (hit) return hit;

  const ssScale = 4;
  const ssCanvas = createOffscreenCanvas(logicalW * ssScale, logicalH * ssScale);
  const ssCtx = ssCanvas?.getContext('2d');

  if (!ssCanvas || !ssCtx) {
    return {
      cssValue: fallback,
      previewSrc: '',
      logicalW,
      logicalH,
      hotspotX,
      hotspotY,
      ready: false,
      waiters: new Set(),
    };
  }

  ssCtx.save();
  ssCtx.scale(ssScale, ssScale);
  drawTool(ssCtx, ssScale);
  ssCtx.restore();

  // Step-downsample 4x -> 2x -> 1x with high-quality bicubic filtering
  // for velvety 45-degree diagonal anti-aliasing without pixel stair-stepping.
  const canvas2x = downsampleCanvas(ssCanvas, logicalW * 2, logicalH * 2);
  const canvas1x = downsampleCanvas(canvas2x, logicalW, logicalH);

  const png1x = canvas1x.toDataURL('image/png');
  const png2x = canvas2x.toDataURL('image/png');
  const { mode, scales } = getCursorImageSetConfig();

  const imageSetParts: string[] = [];
  for (const scaleFactor of scales) {
    const pxW = Math.round(logicalW * scaleFactor);
    const pxH = Math.round(logicalH * scaleFactor);
    // Keep cursor bitmaps <= 128px so Chromium never rejects oversized cursors
    if (scaleFactor > 1 && (pxW > 128 || pxH > 128)) continue;
    let dataUrl: string;
    if (scaleFactor === 1) {
      dataUrl = png1x;
    } else if (scaleFactor === 2) {
      dataUrl = png2x;
    } else {
      const sourceCanvas = scaleFactor < 1.5 ? canvas2x : ssCanvas;
      dataUrl = downsampleCanvas(sourceCanvas, pxW, pxH).toDataURL('image/png');
    }
    imageSetParts.push(`url("${dataUrl}") ${scaleFactor}x`);
  }

  let cssValue: string;
  if (mode === 'standard') {
    cssValue = `image-set(${imageSetParts.join(', ')}) ${hotspotX} ${hotspotY}, ${fallback}`;
  } else if (mode === 'webkit') {
    cssValue = `-webkit-image-set(${imageSetParts.join(', ')}) ${hotspotX} ${hotspotY}, ${fallback}`;
  } else {
    cssValue = `url("${png1x}") ${hotspotX} ${hotspotY}, ${fallback}`;
  }

  const asset: HardwareCursorAsset = {
    cssValue,
    previewSrc: png2x,
    logicalW,
    logicalH,
    hotspotX,
    hotspotY,
    ready: false,
    waiters: new Set(),
  };

  if (typeof Image !== 'undefined' && png2x) {
    const preload = new Image();
    const markReady = () => {
      if (asset.ready) return;
      asset.ready = true;
      if (asset.waiters.size > 0) {
        const callbacks = Array.from(asset.waiters);
        asset.waiters.clear();
        callbacks.forEach((cb) => cb());
      }
    };
    preload.onload = markReady;
    preload.src = png2x;
    if (preload.complete && preload.naturalWidth > 0) {
      asset.ready = true;
    } else if (typeof preload.decode === 'function') {
      preload.decode().then(markReady).catch(() => {});
    }
  }

  if (cursorAssetCache.size >= MAX_CURSOR_CACHE_ENTRIES) {
    cursorAssetCache.clear();
  }
  cursorAssetCache.set(cacheKey, asset);
  return asset;
}

function applyBakedShadow(
  ctx: CanvasRenderingContext2D,
  scale: number,
  blurLogical = 3.1,
  offsetXLogical = 0.5,
  offsetYLogical = 1.65,
  alpha = 0.25
): void {
  ctx.shadowColor = `rgba(15, 23, 42, ${alpha})`;
  ctx.shadowBlur = blurLogical * scale;
  ctx.shadowOffsetX = offsetXLogical * scale;
  ctx.shadowOffsetY = offsetYLogical * scale;
}

function clearBakedShadow(ctx: CanvasRenderingContext2D): void {
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
}

function drawCylindricalWrapOverlay(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const wrap = ctx.createLinearGradient(x, y, x + w, y);
  wrap.addColorStop(0, 'rgba(15, 23, 42, 0.22)');
  wrap.addColorStop(0.28, 'rgba(255, 255, 255, 0.36)');
  wrap.addColorStop(0.62, 'rgba(255, 255, 255, 0)');
  wrap.addColorStop(0.9, 'rgba(15, 23, 42, 0.22)');
  wrap.addColorStop(1, 'rgba(255, 255, 255, 0.12)');
  ctx.fillStyle = wrap;
  ctx.fillRect(x, y, w, h);
}

/**
 * 54x54 Studio Ballpoint/Gel Pen Cursor (hotspot: 9, 45).
 */
function buildPenHardwareCursor(
  color: string,
  isDark: boolean = isDarkThemeActive()
): HardwareCursorAsset {
  const inkColor = resolveDisplayStrokeColor(color, isDark, 'pen');
  return renderSupersampledHardwareCursor(
    `pen:${inkColor}:${isDark ? 'd' : 'l'}`,
    54,
    54,
    9,
    45,
    'default',
    (ctx, scale) => {
      ctx.translate(9, 45);
      ctx.rotate(Math.PI / 4);

      const traceOuter = () => {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-4.45, -14.2);
        ctx.lineTo(-4.6, -14.2);
        ctx.lineTo(-4.6, -40.8);
        ctx.quadraticCurveTo(-4.6, -44.2, -1.2, -44.2);
        ctx.lineTo(1.2, -44.2);
        ctx.quadraticCurveTo(4.6, -44.2, 4.6, -40.8);
        ctx.lineTo(4.6, -14.2);
        ctx.lineTo(4.45, -14.2);
        ctx.closePath();
      };

      // Pass 1: Baked soft studio drop shadow + porcelain contrast cushion
      ctx.save();
      applyBakedShadow(ctx, scale);
      traceOuter();
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      clearBakedShadow(ctx);
      ctx.lineWidth = 1.65;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.stroke();
      ctx.restore();

      // Pure saturated colored ink nib
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(1.85, -5.8);
      ctx.quadraticCurveTo(0, -6.3, -1.85, -5.8);
      ctx.closePath();
      ctx.fillStyle = inkColor;
      ctx.fill();

      // Sculpted porcelain cone
      ctx.beginPath();
      ctx.moveTo(-1.85, -5.8);
      ctx.quadraticCurveTo(0, -6.3, 1.85, -5.8);
      ctx.lineTo(4.45, -14.2);
      ctx.lineTo(-4.45, -14.2);
      ctx.closePath();
      const coneGrad = ctx.createLinearGradient(-4.45, -10, 4.45, -10);
      coneGrad.addColorStop(0, '#D4DEE9');
      coneGrad.addColorStop(0.28, '#FFFFFF');
      coneGrad.addColorStop(0.64, '#F4F7FA');
      coneGrad.addColorStop(0.9, '#C3CFDD');
      coneGrad.addColorStop(1, '#DCE4EE');
      ctx.fillStyle = coneGrad;
      ctx.fill();
      ctx.lineWidth = 0.65;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.stroke();

      // Specular cone rib
      ctx.beginPath();
      ctx.moveTo(-1.55, -6.2);
      ctx.lineTo(-3.6, -13.8);
      ctx.lineTo(-2.3, -13.8);
      ctx.lineTo(-0.85, -6.2);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.fill();

      // Brushed satin aluminum collar
      const collarGrad = ctx.createLinearGradient(-4.6, -15.5, 4.6, -15.5);
      collarGrad.addColorStop(0, '#B0BDCB');
      collarGrad.addColorStop(0.32, '#F8FAFC');
      collarGrad.addColorStop(0.68, '#DCE3EC');
      collarGrad.addColorStop(1, '#96A5B5');
      ctx.fillStyle = collarGrad;
      ctx.fillRect(-4.6, -16.8, 9.2, 2.6);
      ctx.lineWidth = 0.6;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.strokeRect(-4.6, -16.8, 9.2, 2.6);

      // Rim-lit matte ceramic barrel
      ctx.beginPath();
      ctx.moveTo(-4.55, -16.8);
      ctx.lineTo(4.55, -16.8);
      ctx.lineTo(4.55, -40.8);
      ctx.quadraticCurveTo(4.55, -44.1, 1.25, -44.1);
      ctx.lineTo(-1.25, -44.1);
      ctx.quadraticCurveTo(-4.55, -44.1, -4.55, -40.8);
      ctx.closePath();
      const bodyGrad = ctx.createLinearGradient(-4.55, -30, 4.55, -30);
      bodyGrad.addColorStop(0, '#DAE3ED');
      bodyGrad.addColorStop(0.28, '#FFFFFF');
      bodyGrad.addColorStop(0.64, '#F8FAFC');
      bodyGrad.addColorStop(0.9, '#CBD6E3');
      bodyGrad.addColorStop(1, '#E1E8F0');
      ctx.fillStyle = bodyGrad;
      ctx.fill();
      ctx.lineWidth = 0.68;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.stroke();

      // Live-color ink band + cylindrical wrap shading
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = inkColor;
      ctx.fillRect(-4.5, -24.2, 9.0, 4.6);
      ctx.globalAlpha = 1;
      drawCylindricalWrapOverlay(ctx, -4.5, -24.2, 9.0, 4.6);

      // Vertical studio highlight strip
      addRoundedRectPath(ctx, -2.75, -41.9, 1.4, 24.1, 0.7);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
      ctx.fill();
    }
  );
}

/**
 * 54x54 Luxury Studio Fountain Pen Cursor (hotspot: 9, 45).
 * Displays a crisp micro calligraphic chisel bevel at (9, 45) synced with `nibAngleDeg`.
 */
function buildFountainHardwareCursor(
  color: string,
  nibAngleDeg = -38,
  isDark: boolean = isDarkThemeActive()
): HardwareCursorAsset {
  const clampedAngle = Math.max(-75, Math.min(75, Math.round(nibAngleDeg)));
  const inkColor = resolveDisplayStrokeColor(color, isDark, 'fountain');
  return renderSupersampledHardwareCursor(
    `fountain:${inkColor}:${clampedAngle}:${isDark ? 'd' : 'l'}`,
    54,
    54,
    9,
    45,
    'default',
    (ctx, scale) => {
      // Micro calligraphic chisel angle indicator centered on the exact nib hotspot (9, 45)
      ctx.save();
      ctx.translate(9, 45);
      ctx.rotate((clampedAngle * Math.PI) / 180);
      addRoundedRectPath(ctx, -4.4, -1.05, 8.8, 2.1, 1.0);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.fill();
      ctx.lineWidth = 0.7;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
      ctx.stroke();
      addRoundedRectPath(ctx, -3.6, -0.55, 7.2, 1.1, 0.55);
      ctx.fillStyle = inkColor;
      ctx.fill();
      ctx.restore();

      ctx.translate(9, 45);
      ctx.rotate(Math.PI / 4);

      const traceOuter = () => {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(-3.45, -5.6, -3.35, -8.8);
        ctx.lineTo(-2.2, -14.0);
        ctx.lineTo(-3.65, -14.0);
        ctx.lineTo(-4.55, -17.2);
        ctx.lineTo(-4.55, -40.8);
        ctx.quadraticCurveTo(-4.55, -44.2, -1.2, -44.2);
        ctx.lineTo(1.2, -44.2);
        ctx.quadraticCurveTo(4.55, -44.2, 4.55, -40.8);
        ctx.lineTo(4.55, -17.2);
        ctx.lineTo(3.65, -14.0);
        ctx.lineTo(2.2, -14.0);
        ctx.lineTo(3.35, -8.8);
        ctx.quadraticCurveTo(3.45, -5.6, 0, 0);
        ctx.closePath();
      };

      // Pass 1: Baked soft studio drop shadow + cushion halo
      ctx.save();
      applyBakedShadow(ctx, scale);
      traceOuter();
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      clearBakedShadow(ctx);
      ctx.lineWidth = 1.65;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.stroke();
      ctx.restore();

      // Slender champagne-gold calligraphy nib
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(3.45, -5.6, 3.35, -8.8);
      ctx.lineTo(2.2, -14.0);
      ctx.lineTo(-2.2, -14.0);
      ctx.lineTo(-3.35, -8.8);
      ctx.quadraticCurveTo(-3.45, -5.6, 0, 0);
      ctx.closePath();
      const goldGrad = ctx.createLinearGradient(-3.35, -7, 3.35, -7);
      goldGrad.addColorStop(0, '#C29747');
      goldGrad.addColorStop(0.3, '#FFF3D3');
      goldGrad.addColorStop(0.66, '#DFBA70');
      goldGrad.addColorStop(0.9, '#976E26');
      goldGrad.addColorStop(1, '#CFA75B');
      ctx.fillStyle = goldGrad;
      ctx.fill();
      ctx.lineWidth = 0.65;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(112, 74, 18, 0.48)';
      ctx.stroke();

      // Left-wing gold specular facet
      ctx.beginPath();
      ctx.moveTo(-0.5, -2.5);
      ctx.lineTo(-2.5, -8.5);
      ctx.lineTo(-1.45, -8.7);
      ctx.lineTo(-0.15, -2.65);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.56)';
      ctx.fill();

      // Crisp ink slit + live-color breather dot
      ctx.beginPath();
      ctx.moveTo(0, -1.0);
      ctx.lineTo(0, -8.55);
      ctx.lineWidth = 0.72;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.68)';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, -8.95, 1.08, 0, Math.PI * 2);
      ctx.fillStyle = inkColor;
      ctx.fill();
      ctx.lineWidth = 0.38;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.3)';
      ctx.stroke();

      // Tapered brushed-metal grip section collar
      ctx.beginPath();
      ctx.moveTo(-3.6, -14.0);
      ctx.lineTo(3.6, -14.0);
      ctx.lineTo(4.55, -17.2);
      ctx.lineTo(-4.55, -17.2);
      ctx.closePath();
      const collarGrad = ctx.createLinearGradient(-4.55, -15.6, 4.55, -15.6);
      collarGrad.addColorStop(0, '#B0BDCB');
      collarGrad.addColorStop(0.32, '#FFFFFF');
      collarGrad.addColorStop(0.7, '#D6DFE9');
      collarGrad.addColorStop(1, '#909FB0');
      ctx.fillStyle = collarGrad;
      ctx.fill();
      ctx.lineWidth = 0.62;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.stroke();

      // Satin porcelain lacquer barrel
      ctx.beginPath();
      ctx.moveTo(-4.55, -17.2);
      ctx.lineTo(4.55, -17.2);
      ctx.lineTo(4.55, -40.8);
      ctx.quadraticCurveTo(4.55, -44.1, 1.25, -44.1);
      ctx.lineTo(-1.25, -44.1);
      ctx.quadraticCurveTo(-4.55, -44.1, -4.55, -40.8);
      ctx.closePath();
      const bodyGrad = ctx.createLinearGradient(-4.55, -30, 4.55, -30);
      bodyGrad.addColorStop(0, '#D5DEE9');
      bodyGrad.addColorStop(0.28, '#FFFFFF');
      bodyGrad.addColorStop(0.66, '#F1F5F9');
      bodyGrad.addColorStop(0.9, '#C0CCDA');
      bodyGrad.addColorStop(1, '#DCE4EE');
      ctx.fillStyle = bodyGrad;
      ctx.fill();
      ctx.lineWidth = 0.68;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.stroke();

      // Live-color ink band + cylindrical wrap shading
      ctx.globalAlpha = 0.94;
      ctx.fillStyle = inkColor;
      ctx.fillRect(-4.5, -24.0, 9.0, 4.3);
      ctx.globalAlpha = 1;
      drawCylindricalWrapOverlay(ctx, -4.5, -24.0, 9.0, 4.3);

      // Brushed champagne-gold trim ring
      ctx.fillStyle = goldGrad;
      ctx.fillRect(-4.6, -26.8, 9.2, 1.65);
      ctx.lineWidth = 0.35;
      ctx.strokeStyle = 'rgba(112, 74, 18, 0.3)';
      ctx.strokeRect(-4.6, -26.8, 9.2, 1.65);

      // Vertical studio highlight strip
      addRoundedRectPath(ctx, -2.7, -41.8, 1.38, 13.8, 0.69);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.66)';
      ctx.fill();
    }
  );
}

/**
 * 54x54 Studio Cedar Pencil Cursor (hotspot: 9, 45).
 */
function buildPencilHardwareCursor(
  color: string,
  isDark: boolean = isDarkThemeActive()
): HardwareCursorAsset {
  const inkColor = resolveDisplayStrokeColor(color, isDark, 'pencil');
  return renderSupersampledHardwareCursor(
    `pencil:${inkColor}:${isDark ? 'd' : 'l'}`,
    54,
    54,
    9,
    45,
    'default',
    (ctx, scale) => {
      ctx.translate(9, 45);
      ctx.rotate(Math.PI / 4);

      const traceOuter = () => {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-4.45, -14.4);
        ctx.lineTo(-4.45, -41.5);
        ctx.quadraticCurveTo(-4.45, -44.2, -1.75, -44.2);
        ctx.lineTo(1.75, -44.2);
        ctx.quadraticCurveTo(4.45, -44.2, 4.45, -41.5);
        ctx.lineTo(4.45, -14.4);
        ctx.closePath();
      };

      // Pass 1: Baked soft shadow + cushion halo
      ctx.save();
      applyBakedShadow(ctx, scale);
      traceOuter();
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      clearBakedShadow(ctx);
      ctx.lineWidth = 1.65;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.stroke();
      ctx.restore();

      // Pure saturated graphite lead tip
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(1.75, -5.65);
      ctx.quadraticCurveTo(0, -6.1, -1.75, -5.65);
      ctx.closePath();
      ctx.fillStyle = inkColor;
      ctx.fill();

      // Warm carved cedar wood cone
      ctx.beginPath();
      ctx.moveTo(-1.75, -5.65);
      ctx.quadraticCurveTo(0, -6.1, 1.75, -5.65);
      ctx.lineTo(4.45, -14.4);
      ctx.lineTo(-4.45, -14.4);
      ctx.closePath();
      const woodGrad = ctx.createLinearGradient(-4.45, -10, 4.45, -10);
      woodGrad.addColorStop(0, '#CCA178');
      woodGrad.addColorStop(0.32, '#F6E0C6');
      woodGrad.addColorStop(0.68, '#DFBA95');
      woodGrad.addColorStop(0.9, '#B6875C');
      woodGrad.addColorStop(1, '#CFA47C');
      ctx.fillStyle = woodGrad;
      ctx.fill();
      ctx.lineWidth = 0.62;
      ctx.strokeStyle = 'rgba(115, 68, 32, 0.34)';
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-1.45, -6.1);
      ctx.lineTo(-3.6, -14.0);
      ctx.lineTo(-2.35, -14.0);
      ctx.lineTo(-0.75, -6.1);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.46)';
      ctx.fill();

      // Hexagonal zigzag-collared body
      ctx.beginPath();
      ctx.moveTo(-4.45, -14.4);
      ctx.lineTo(-2.15, -15.6);
      ctx.lineTo(0, -14.4);
      ctx.lineTo(2.15, -15.6);
      ctx.lineTo(4.45, -14.4);
      ctx.lineTo(4.45, -38.1);
      ctx.lineTo(-4.45, -38.1);
      ctx.closePath();
      const bodyGrad = ctx.createLinearGradient(-4.45, -26, 4.45, -26);
      bodyGrad.addColorStop(0, '#DAE2EC');
      bodyGrad.addColorStop(0.28, '#FFFFFF');
      bodyGrad.addColorStop(0.65, '#F4F6FA');
      bodyGrad.addColorStop(0.9, '#C7D1DE');
      bodyGrad.addColorStop(1, '#DEE5EE');
      ctx.fillStyle = bodyGrad;
      ctx.fill();
      ctx.lineWidth = 0.65;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.stroke();

      // Colored sleeve with cylindrical wrap shading
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = inkColor;
      ctx.fillRect(-4.4, -23.6, 8.8, 4.5);
      ctx.globalAlpha = 1;
      drawCylindricalWrapOverlay(ctx, -4.4, -23.6, 8.8, 4.5);

      // Brushed aluminum ferrule
      const ferruleGrad = ctx.createLinearGradient(-4.5, -39.7, 4.5, -39.7);
      ferruleGrad.addColorStop(0, '#BCC7D4');
      ferruleGrad.addColorStop(0.32, '#F8FAFC');
      ferruleGrad.addColorStop(0.7, '#DCE3EC');
      ferruleGrad.addColorStop(1, '#9CAAB9');
      ctx.fillStyle = ferruleGrad;
      ctx.fillRect(-4.5, -41.3, 9.0, 3.2);
      ctx.lineWidth = 0.58;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.strokeRect(-4.5, -41.3, 9.0, 3.2);

      // Pastel rose rounded eraser cap
      ctx.beginPath();
      ctx.moveTo(-4.2, -41.3);
      ctx.lineTo(4.2, -41.3);
      ctx.lineTo(4.2, -42.4);
      ctx.quadraticCurveTo(4.2, -44.1, 2.2, -44.1);
      ctx.lineTo(-2.2, -44.1);
      ctx.quadraticCurveTo(-4.2, -44.1, -4.2, -42.4);
      ctx.closePath();
      const capGrad = ctx.createLinearGradient(-4.2, -42.7, 4.2, -42.7);
      capGrad.addColorStop(0, '#F2B8CE');
      capGrad.addColorStop(0.32, '#FFF5F9');
      capGrad.addColorStop(0.7, '#F9A8D4');
      capGrad.addColorStop(1, '#E397B4');
      ctx.fillStyle = capGrad;
      ctx.fill();
      ctx.lineWidth = 0.58;
      ctx.strokeStyle = 'rgba(190, 24, 93, 0.3)';
      ctx.stroke();

      // Vertical sheen
      addRoundedRectPath(ctx, -3.35, -37.1, 1.05, 20.8, 0.52);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
      ctx.fill();
    }
  );
}

/**
 * 54x54 Studio Chisel Highlighter Cursor (hotspot: 9, 45).
 * Chisel bottom-left corner sits precisely at (9, 45).
 */
function buildHighlighterHardwareCursor(color: string): HardwareCursorAsset {
  return renderSupersampledHardwareCursor(
    `hl:${color}`,
    54,
    54,
    9,
    45,
    'default',
    (ctx, scale) => {
      ctx.translate(9, 45);
      ctx.rotate(Math.PI / 4);

      const traceOuter = () => {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(5.8, -2.8);
        ctx.lineTo(6.4, -9.4);
        ctx.lineTo(8.3, -14.4);
        ctx.lineTo(8.3, -38.8);
        ctx.quadraticCurveTo(8.3, -43.0, 4.1, -43.0);
        ctx.lineTo(1.7, -43.0);
        ctx.quadraticCurveTo(-2.5, -43.0, -2.5, -38.8);
        ctx.lineTo(-2.5, -14.4);
        ctx.lineTo(-0.6, -9.4);
        ctx.closePath();
      };

      // Pass 1: Baked soft studio drop shadow + cushion halo
      ctx.save();
      applyBakedShadow(ctx, scale);
      traceOuter();
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      clearBakedShadow(ctx);
      ctx.lineWidth = 1.65;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.stroke();
      ctx.restore();

      // Beveled chisel felt tip
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(5.8, -2.8);
      ctx.lineTo(6.35, -9.4);
      ctx.lineTo(-0.55, -9.4);
      ctx.closePath();
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = color;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.lineWidth = 0.62;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.3)';
      ctx.stroke();

      // Chisel bevel specular gleam
      ctx.beginPath();
      ctx.moveTo(0.6, -1.35);
      ctx.lineTo(5.2, -3.55);
      ctx.lineTo(5.35, -5.85);
      ctx.lineTo(0.5, -3.65);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.46)';
      ctx.fill();

      // Sculpted ergonomic porcelain shoulder
      ctx.beginPath();
      ctx.moveTo(-0.9, -9.4);
      ctx.lineTo(6.7, -9.4);
      ctx.lineTo(8.3, -14.4);
      ctx.lineTo(-2.5, -14.4);
      ctx.closePath();
      const shoulderGrad = ctx.createLinearGradient(-2.5, -11.9, 8.3, -11.9);
      shoulderGrad.addColorStop(0, '#D7E0EB');
      shoulderGrad.addColorStop(0.3, '#FFFFFF');
      shoulderGrad.addColorStop(0.66, '#F5F7FA');
      shoulderGrad.addColorStop(0.9, '#C4D0DD');
      shoulderGrad.addColorStop(1, '#DCE4EE');
      ctx.fillStyle = shoulderGrad;
      ctx.fill();
      ctx.lineWidth = 0.6;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.26)';
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-0.3, -9.7);
      ctx.lineTo(-1.7, -14.1);
      ctx.lineTo(-0.2, -14.1);
      ctx.lineTo(0.8, -9.7);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
      ctx.fill();

      // Satin neck collar
      const ringGrad = ctx.createLinearGradient(-2.6, -15.3, 8.4, -15.3);
      ringGrad.addColorStop(0, '#BAC6D2');
      ringGrad.addColorStop(0.32, '#F8FAFC');
      ringGrad.addColorStop(0.68, '#DCE3EC');
      ringGrad.addColorStop(1, '#A0AEBC');
      addRoundedRectPath(ctx, -2.6, -16.2, 11.0, 1.8, 0.6);
      ctx.fillStyle = ringGrad;
      ctx.fill();
      ctx.lineWidth = 0.55;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.24)';
      ctx.stroke();

      // Broad marker barrel + translucent colored sleeve
      const traceBarrel = () => {
        ctx.beginPath();
        ctx.moveTo(-2.5, -16.2);
        ctx.lineTo(8.3, -16.2);
        ctx.lineTo(8.3, -38.8);
        ctx.quadraticCurveTo(8.3, -42.9, 4.2, -42.9);
        ctx.lineTo(1.6, -42.9);
        ctx.quadraticCurveTo(-2.5, -42.9, -2.5, -38.8);
        ctx.closePath();
      };
      traceBarrel();
      const bodyGrad = ctx.createLinearGradient(-2.5, -29, 8.3, -29);
      bodyGrad.addColorStop(0, '#DCE4EE');
      bodyGrad.addColorStop(0.28, '#FFFFFF');
      bodyGrad.addColorStop(0.64, '#F8FAFC');
      bodyGrad.addColorStop(0.9, '#CED8E4');
      bodyGrad.addColorStop(1, '#E1E8F0');
      ctx.fillStyle = bodyGrad;
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-2.5, -19.2);
      ctx.lineTo(8.3, -19.2);
      ctx.lineTo(8.3, -38.8);
      ctx.quadraticCurveTo(8.3, -42.9, 4.2, -42.9);
      ctx.lineTo(1.6, -42.9);
      ctx.quadraticCurveTo(-2.5, -42.9, -2.5, -38.8);
      ctx.closePath();
      ctx.clip();

      ctx.globalAlpha = 0.86;
      ctx.fillStyle = color;
      ctx.fillRect(-2.5, -43.0, 10.8, 24.0);
      ctx.globalAlpha = 1;
      drawCylindricalWrapOverlay(ctx, -2.5, -43.0, 10.8, 24.0);
      ctx.restore();

      traceBarrel();
      ctx.lineWidth = 0.65;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.stroke();

      // Longitudinal barrel gloss
      addRoundedRectPath(ctx, -0.7, -40.7, 1.65, 23.2, 0.82);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
      ctx.fill();
    }
  );
}

/**
 * 44x44 Masking Tape Crosshair & Serrated-Edge Ribbon Cursor (hotspot: 11, 11).
 */
function buildTapeHardwareCursor(color: string): HardwareCursorAsset {
  return renderSupersampledHardwareCursor(
    `tape:${color}`,
    44,
    44,
    11,
    11,
    'default',
    (ctx, scale) => {
      // Crosshair
      ctx.save();
      applyBakedShadow(ctx, scale, 2.2, 0.4, 1.2, 0.22);
      ctx.beginPath();
      ctx.moveTo(11, 4);
      ctx.lineTo(11, 18);
      ctx.moveTo(4, 11);
      ctx.lineTo(18, 11);
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.stroke();
      ctx.restore();

      ctx.beginPath();
      ctx.moveTo(11, 4.5);
      ctx.lineTo(11, 17.5);
      ctx.moveTo(4.5, 11);
      ctx.lineTo(17.5, 11);
      ctx.lineWidth = 1.2;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.8)';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(11, 11, 1.6, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();

      // Clean masking-tape strip
      ctx.save();
      ctx.translate(27.5, 26.5);
      ctx.rotate((-20 * Math.PI) / 180);

      applyBakedShadow(ctx, scale, 2.6, 0.4, 1.4, 0.24);
      addRoundedRectPath(ctx, -10, -4.8, 20, 9.6, 1.7);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      clearBakedShadow(ctx);
      ctx.lineWidth = 1.65;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.stroke();

      addRoundedRectPath(ctx, -10, -4.8, 20, 9.6, 1.7);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = 0.82;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.42)';
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.fillRect(-9.0, -4.2, 18.0, 1.65);

      ctx.beginPath();
      ctx.moveTo(-4.6, 3.6);
      ctx.lineTo(-0.6, -3.6);
      ctx.moveTo(2.4, 3.6);
      ctx.lineTo(6.4, -3.6);
      ctx.lineWidth = 1.55;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.stroke();
      ctx.restore();
    }
  );
}

/**
 * Studio Architectural Eraser Cursor with live-sized footprint ring + 45° Studio Stylus.
 * Hotspot sits precisely at the center of the footprint ring.
 */
function buildEraserHardwareCursor(
  sizePx: number,
  mode: EraserMode,
  highlighterOnly: boolean
): HardwareCursorAsset {
  const ringR = Math.round(Math.max(5.5, Math.min(18, sizePx * 0.45)) * 2) / 2;
  const pad = Math.ceil(ringR + 6);
  const logicalW = Math.min(64, Math.max(56, pad + 39));
  const logicalH = Math.min(64, Math.max(56, 39 + pad));
  const hx = Math.round(pad);
  const hy = Math.round(logicalH - pad);
  const accentHex = highlighterOnly ? '#F59E0B' : '#E11D48';

  return renderSupersampledHardwareCursor(
    `eraser:${mode}:${highlighterOnly ? 1 : 0}:${Math.round(ringR * 2)}`,
    logicalW,
    logicalH,
    hx,
    hy,
    'default',
    (ctx, scale) => {
      // 1) Crystal-clear live-sized eraser footprint ring centered at hotspot (hx, hy)
      ctx.save();
      ctx.beginPath();
      ctx.arc(hx, hy, ringR, 0, Math.PI * 2);
      ctx.fillStyle = highlighterOnly
        ? 'rgba(251, 191, 36, 0.1)'
        : mode === 'partial'
        ? 'rgba(244, 114, 182, 0.08)'
        : 'rgba(236, 72, 153, 0.11)';
      ctx.fill();
      ctx.restore();

      // White contrast halo + baked shadow around ring
      ctx.save();
      applyBakedShadow(ctx, scale, 2.0, 0.3, 1.0, 0.18);
      ctx.beginPath();
      ctx.arc(hx, hy, ringR, 0, Math.PI * 2);
      if (mode === 'partial') {
        ctx.setLineDash([3.1, 2.2]);
      }
      ctx.lineWidth = 2.15;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.stroke();
      ctx.restore();

      // Crisp dark slate / rose foreground ring
      ctx.save();
      ctx.beginPath();
      ctx.arc(hx, hy, ringR, 0, Math.PI * 2);
      if (mode === 'partial') {
        ctx.setLineDash([3.1, 2.2]);
      }
      ctx.lineWidth = 1.05;
      ctx.strokeStyle =
        mode === 'partial' ? 'rgba(15, 23, 42, 0.78)' : 'rgba(190, 24, 93, 0.76)';
      ctx.stroke();
      ctx.restore();

      // Center precision pinpoint dot
      ctx.beginPath();
      ctx.arc(hx, hy, 1.6, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(hx, hy, 1.15, 0, Math.PI * 2);
      ctx.fillStyle = accentHex;
      ctx.fill();

      // 2) 45-degree Studio Architectural Eraser Stylus matching AppleEraserNibSvg & pens
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(Math.PI / 4);

      const traceOuter = () => {
        ctx.beginPath();
        ctx.moveTo(-2.6, -2.4);
        ctx.quadraticCurveTo(0, -1.5, 2.6, -2.4);
        ctx.quadraticCurveTo(4.75, -3.2, 4.75, -6.2);
        ctx.lineTo(4.75, -14.2);
        ctx.lineTo(5.15, -14.4);
        ctx.lineTo(5.15, -18.5);
        ctx.lineTo(4.95, -18.7);
        ctx.lineTo(4.95, -39.2);
        ctx.quadraticCurveTo(4.95, -42.4, 1.8, -42.4);
        ctx.lineTo(-1.8, -42.4);
        ctx.quadraticCurveTo(-4.95, -42.4, -4.95, -39.2);
        ctx.lineTo(-4.95, -18.7);
        ctx.lineTo(-5.15, -18.5);
        ctx.lineTo(-5.15, -14.4);
        ctx.lineTo(-4.75, -14.2);
        ctx.lineTo(-4.75, -6.2);
        ctx.quadraticCurveTo(-4.75, -3.2, -2.6, -2.4);
        ctx.closePath();
      };

      // Pass 1: Baked studio drop shadow + porcelain cushion halo
      ctx.save();
      applyBakedShadow(ctx, scale);
      traceOuter();
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      clearBakedShadow(ctx);
      ctx.lineWidth = 1.6;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.stroke();
      ctx.restore();

      // Pastel-rose sculpted rubber eraser head
      ctx.beginPath();
      ctx.moveTo(-2.6, -2.4);
      ctx.quadraticCurveTo(0, -1.5, 2.6, -2.4);
      ctx.quadraticCurveTo(4.75, -3.2, 4.75, -6.2);
      ctx.lineTo(4.75, -14.3);
      ctx.lineTo(-4.75, -14.3);
      ctx.lineTo(-4.75, -6.2);
      ctx.quadraticCurveTo(-4.75, -3.2, -2.6, -2.4);
      ctx.closePath();
      const rubberGrad = ctx.createLinearGradient(-4.75, -8.5, 4.75, -8.5);
      rubberGrad.addColorStop(0, '#F2B8CE');
      rubberGrad.addColorStop(0.28, '#FFF7FA');
      rubberGrad.addColorStop(0.64, '#FCDCE8');
      rubberGrad.addColorStop(0.9, '#E397B4');
      rubberGrad.addColorStop(1, '#EEB4CA');
      ctx.fillStyle = rubberGrad;
      ctx.fill();
      ctx.lineWidth = 0.62;
      ctx.strokeStyle = 'rgba(190, 24, 93, 0.34)';
      ctx.stroke();

      // Satin crown highlight on rubber head
      ctx.beginPath();
      ctx.moveTo(-3.1, -3.6);
      ctx.quadraticCurveTo(0, -2.85, 3.0, -3.55);
      ctx.quadraticCurveTo(3.6, -4.45, 2.65, -4.8);
      ctx.quadraticCurveTo(0, -4.2, -2.65, -4.8);
      ctx.quadraticCurveTo(-3.6, -4.45, -3.1, -3.6);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.fill();

      // Vertical highlight on rubber head
      addRoundedRectPath(ctx, -3.1, -13.4, 1.25, 8.1, 0.62);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.44)';
      ctx.fill();

      // Brushed satin-aluminum ferrule band with twin grooves
      const ferruleGrad = ctx.createLinearGradient(-5.15, -16.4, 5.15, -16.4);
      ferruleGrad.addColorStop(0, '#B5C1CE');
      ferruleGrad.addColorStop(0.32, '#F8FAFC');
      ferruleGrad.addColorStop(0.68, '#DCE3EC');
      ferruleGrad.addColorStop(1, '#98A7B7');
      addRoundedRectPath(ctx, -5.15, -18.5, 10.3, 4.2, 0.9);
      ctx.fillStyle = ferruleGrad;
      ctx.fill();
      ctx.lineWidth = 0.58;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-4.5, -17.0);
      ctx.lineTo(4.5, -17.0);
      ctx.moveTo(-4.5, -15.7);
      ctx.lineTo(4.5, -15.7);
      ctx.lineWidth = 0.45;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.16)';
      ctx.stroke();

      // Matte-porcelain architectural sleeve
      ctx.beginPath();
      ctx.moveTo(-4.9, -18.5);
      ctx.lineTo(4.9, -18.5);
      ctx.lineTo(4.9, -39.2);
      ctx.quadraticCurveTo(4.9, -42.3, 1.8, -42.3);
      ctx.lineTo(-1.8, -42.3);
      ctx.quadraticCurveTo(-4.9, -42.3, -4.9, -39.2);
      ctx.closePath();
      const bodyGrad = ctx.createLinearGradient(-4.9, -30, 4.9, -30);
      bodyGrad.addColorStop(0, '#DCE4EE');
      bodyGrad.addColorStop(0.28, '#FFFFFF');
      bodyGrad.addColorStop(0.64, '#F8FAFC');
      bodyGrad.addColorStop(0.9, '#CED8E4');
      bodyGrad.addColorStop(1, '#E1E8F0');
      ctx.fillStyle = bodyGrad;
      ctx.fill();
      ctx.lineWidth = 0.65;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.stroke();

      // Live blush / highlighter-only gauge band + cylindrical wrap shading
      ctx.globalAlpha = 0.88;
      ctx.fillStyle = accentHex;
      ctx.fillRect(-4.85, -24.4, 9.7, 3.6);
      ctx.globalAlpha = 1;
      drawCylindricalWrapOverlay(ctx, -4.85, -24.4, 9.7, 3.6);

      // Longitudinal porcelain studio highlight strip
      addRoundedRectPath(ctx, -3.0, -40.4, 1.4, 20.6, 0.7);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.64)';
      ctx.fill();

      ctx.restore();
    }
  );
}

/**
 * 44x44 Coiled Blue Lasso / Dashed Marquee Selection Cursor (hotspot: 10, 11).
 */
function buildLassoHardwareCursor(mode: LassoMode): HardwareCursorAsset {
  return renderSupersampledHardwareCursor(
    `lasso:${mode}`,
    44,
    44,
    10,
    11,
    'default',
    (ctx, scale) => {
      const traceLoop = () => {
        ctx.beginPath();
        ctx.moveTo(10.6, 11.7);
        ctx.bezierCurveTo(10.8, 20.0, 16.5, 27.6, 25.0, 27.6);
        ctx.bezierCurveTo(32.0, 27.6, 35.6, 23.0, 34.0, 18.0);
        ctx.bezierCurveTo(32.5, 13.0, 25.6, 12.8, 21.4, 17.0);
        ctx.bezierCurveTo(17.6, 20.8, 20.4, 28.4, 26.8, 32.4);
        ctx.lineTo(29.8, 35.4);
      };

      // Crosshair + marquee/loop white halo + baked shadow
      ctx.save();
      applyBakedShadow(ctx, scale, 2.4, 0.4, 1.3, 0.22);
      ctx.beginPath();
      ctx.moveTo(10, 4);
      ctx.lineTo(10, 18);
      ctx.moveTo(3, 11);
      ctx.lineTo(17, 11);
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.stroke();

      if (mode === 'rect') {
        addRoundedRectPath(ctx, 16.5, 17.5, 17.5, 14.5, 2);
        ctx.lineWidth = 2.75;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
        ctx.stroke();
      } else {
        traceLoop();
        ctx.lineWidth = 2.85;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
        ctx.stroke();
      }
      ctx.restore();

      // Crosshair foreground
      ctx.beginPath();
      ctx.moveTo(10, 4.5);
      ctx.lineTo(10, 17.5);
      ctx.moveTo(3.5, 11);
      ctx.lineTo(16.5, 11);
      ctx.lineWidth = 1.45;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#007AFF';
      ctx.stroke();

      if (mode === 'rect') {
        addRoundedRectPath(ctx, 16.5, 17.5, 17.5, 14.5, 2);
        ctx.fillStyle = 'rgba(0, 122, 255, 0.1)';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.36)';
        ctx.stroke();

        ctx.save();
        addRoundedRectPath(ctx, 16.5, 17.5, 17.5, 14.5, 2);
        ctx.setLineDash([3.3, 2.3]);
        ctx.lineWidth = 1.55;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#007AFF';
        ctx.stroke();
        ctx.restore();

        // Crisp mini selection corner beads
        const corners = [
          [16.5, 17.5],
          [34.0, 17.5],
          [34.0, 32.0],
          [16.5, 32.0],
        ];
        for (let i = 0; i < corners.length; i++) {
          ctx.beginPath();
          ctx.arc(corners[i][0], corners[i][1], 1.45, 0, Math.PI * 2);
          ctx.fillStyle = '#FFFFFF';
          ctx.fill();
          ctx.lineWidth = 0.85;
          ctx.strokeStyle = '#007AFF';
          ctx.stroke();
        }
      } else {
        // Subtle slate under-stroke for contrast on light backgrounds
        traceLoop();
        ctx.lineWidth = 1.55;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.4)';
        ctx.stroke();

        // Dashed blue lasso cord
        ctx.save();
        traceLoop();
        ctx.setLineDash([3.3, 2.4]);
        ctx.lineWidth = 1.55;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#007AFF';
        ctx.stroke();
        ctx.restore();
      }
    }
  );
}

/**
 * 36x36 Sleek Optical Laser Dot OS-Hardware Cursor (hotspot: 18, 18).
 * Dynamically scales jewel bead & luminous aura with `laserSettings.size`.
 */
function buildLaserHardwareCursor(color: string, sizePx: number): HardwareCursorAsset {
  const parseRgb = (hex: string): [number, number, number] => {
    const clean = hex.replace('#', '').trim();
    if (clean.length === 3) {
      return [
        parseInt(clean[0] + clean[0], 16) || 239,
        parseInt(clean[1] + clean[1], 16) || 68,
        parseInt(clean[2] + clean[2], 16) || 68,
      ];
    }
    if (clean.length >= 6) {
      return [
        parseInt(clean.slice(0, 2), 16) || 239,
        parseInt(clean.slice(2, 4), 16) || 68,
        parseInt(clean.slice(4, 6), 16) || 68,
      ];
    }
    return [239, 68, 68];
  };

  const t = Math.max(0, Math.min(1, (sizePx - 2.4) / 7.0));
  const beadR = Math.round((3.8 + t * 2.9) * 10) / 10;
  const auraR = Math.round((10.5 + t * 5.0) * 10) / 10;
  const coreR = Math.max(1.4, beadR * 0.37);

  return renderSupersampledHardwareCursor(
    `laser:${color}:${Math.round(beadR * 10)}`,
    36,
    36,
    18,
    18,
    'default',
    (ctx, scale) => {
      const [r, g, b] = parseRgb(color);

      // Soft translucent optical halo scaled to beam size
      const aura = ctx.createRadialGradient(18, 18, beadR * 0.45, 18, 18, auraR);
      aura.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.56)`);
      aura.addColorStop(0.42, `rgba(${r}, ${g}, ${b}, 0.24)`);
      aura.addColorStop(0.76, `rgba(${r}, ${g}, ${b}, 0.06)`);
      aura.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(18, 18, auraR, 0, Math.PI * 2);
      ctx.fill();

      // Subtle white contrast cushion + saturated laser jewel
      ctx.save();
      applyBakedShadow(ctx, scale, 1.8, 0, 0.9, 0.22);
      ctx.beginPath();
      ctx.arc(18, 18, beadR, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      clearBakedShadow(ctx);
      ctx.lineWidth = 1.25;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.stroke();
      ctx.restore();

      // Crisp incandescent pinpoint core
      ctx.beginPath();
      ctx.arc(18, 18, coreR, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
    }
  );
}

/**
 * Pure Native OS-Hardware Tool Cursor Controller with Seamless Edge Preservation.
 *
 * Uses 4x-supersampled HiDPI PNG cursors with baked soft studio drop shadows
 * and zero DOM overlays across the main canvas for 0.00ms Google Meet lag.
 * Only inside the outer viewport rim—where Chromium clips oversized (>32px)
 * custom hardware cursors and falls back—it seamlessly mirrors the exact same
 * PNG sprite so the pen never turns into a crosshair/arrow near screen edges.
 */
export const AnnotationToolCursor: React.FC = () => {
  const {
    activeTool,
    penSettings,
    fountainSettings,
    pencilSettings,
    highlighterSettings,
    tapeSettings,
    laserSettings,
    eraserSettings,
    lassoSettings,
  } = useAnnotationToolState();
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => isDarkThemeActive());

  const assetsRef = useRef<Partial<Record<AnnotationTool, HardwareCursorAsset>>>({});
  const edgeImgRef = useRef<HTMLImageElement | null>(null);
  const edgeVisibleRef = useRef(false);
  const lastPointerRef = useRef<{
    x: number;
    y: number;
    target: EventTarget | null;
    pointerType: string;
    hasSample: boolean;
  }>({ x: 0, y: 0, target: null, pointerType: 'mouse', hasSample: false });
  const activeToolRef = useRef<AnnotationTool>(activeTool);
  activeToolRef.current = activeTool;

  const syncEdgeOverlayRef = useRef<() => void>(() => {});

  const hideEdgeOverlay = () => {
    if (edgeVisibleRef.current) {
      edgeVisibleRef.current = false;
      document.body.classList.remove('is-annotation-edge-cursor');
    } else if (document.body.classList.contains('is-annotation-edge-cursor')) {
      document.body.classList.remove('is-annotation-edge-cursor');
    }
    if (edgeImgRef.current && edgeImgRef.current.style.display !== 'none') {
      edgeImgRef.current.style.display = 'none';
    }
  };

  const syncEdgeOverlay = (
    clientX: number,
    clientY: number,
    target: EventTarget | null,
    pointerType: string
  ) => {
    const tool = activeToolRef.current;
    if (tool === 'cursor' || pointerType === 'touch') {
      hideEdgeOverlay();
      return;
    }

    const asset = assetsRef.current[tool];
    if (!asset || !asset.previewSrc) {
      hideEdgeOverlay();
      return;
    }

    const vw = document.documentElement.clientWidth || window.innerWidth;
    const vh = document.documentElement.clientHeight || window.innerHeight;
    if (vw <= 0 || vh <= 0 || clientX < -2 || clientY < -2 || clientX > vw + 2 || clientY > vh + 2) {
      hideEdgeOverlay();
      return;
    }

    const vv = window.visualViewport;
    const vvScale = vv && Number.isFinite(vv.scale) && vv.scale > 0 ? vv.scale : 1;
    const vvLeft = vv ? vv.offsetLeft : 0;
    const vvTop = vv ? vv.offsetTop : 0;
    const vvW = vv && vv.width > 0 ? vv.width : vw;
    const vvH = vv && vv.height > 0 ? vv.height : vh;

    const dpr = typeof window.devicePixelRatio === 'number' && window.devicePixelRatio > 0
      ? window.devicePixelRatio
      : 1;
    const effScale = Math.max(0.5, Math.min(4, vvScale * Math.min(1, dpr)));

    const leftPad = Math.ceil(Math.max(asset.hotspotX + 24, 44) / effScale);
    const topPad = Math.ceil(Math.max(asset.hotspotY + 24, 44) / effScale);
    const rightPad = Math.ceil(Math.max(asset.logicalW - asset.hotspotX + 24, 44) / effScale);
    const bottomPad = Math.ceil(Math.max(asset.logicalH - asset.hotspotY + 24, 44) / effScale);

    const minX = Math.max(0, vvLeft);
    const minY = Math.max(0, vvTop);
    const maxX = Math.min(vw, vvLeft + vvW);
    const maxY = Math.min(vh, vvTop + vvH);

    const isNearEdge =
      clientX < minX + leftPad ||
      clientY < minY + topPad ||
      clientX > maxX - rightPad ||
      clientY > maxY - bottomPad;

    if (!isNearEdge) {
      hideEdgeOverlay();
      return;
    }

    let el = target instanceof Element && target.isConnected ? target : null;
    if (!el && typeof document.elementFromPoint === 'function') {
      el = document.elementFromPoint(clientX, clientY);
    }
    if (!el) {
      hideEdgeOverlay();
      return;
    }

    if (
      !document.body.classList.contains('is-annotation-drawing') &&
      el.closest('.apple-palette-anchor, .apple-launcher-anchor, .apple-selected-stroke-anchor')
    ) {
      hideEdgeOverlay();
      return;
    }

    const isInkTarget =
      tool === 'laser'
        ? !document.body.classList.contains('is-laser-over-ui')
        : (el.classList.contains('annotation-canvas') && el.classList.contains('is-ink-layer')) ||
          (el.classList.contains('global-annotation-stage') &&
            el.classList.contains('is-capturing') &&
            !el.classList.contains('is-reading-ui-pass-through'));

    if (!isInkTarget || (el instanceof HTMLElement && el.style.cursor !== '')) {
      hideEdgeOverlay();
      return;
    }

    const img = edgeImgRef.current;
    if (!img) return;

    if (img.getAttribute('src') !== asset.previewSrc) {
      img.src = asset.previewSrc;
    }
    img.style.width = `${asset.logicalW}px`;
    img.style.height = `${asset.logicalH}px`;

    if (Math.abs(vvScale - 1) <= 0.002) {
      const xPos = Math.round((clientX - asset.hotspotX) * 2) / 2;
      const yPos = Math.round((clientY - asset.hotspotY) * 2) / 2;
      img.style.transform = `translate3d(${xPos}px, ${yPos}px, 0)`;
    } else {
      const invScale = 1 / vvScale;
      const xTip = Math.round(clientX * vvScale * 2) / (2 * vvScale);
      const yTip = Math.round(clientY * vvScale * 2) / (2 * vvScale);
      img.style.transform = `translate3d(${xTip}px, ${yTip}px, 0) scale(${invScale}) translate3d(${-asset.hotspotX}px, ${-asset.hotspotY}px, 0)`;
    }

    const isImgDecoded =
      (asset.ready || (img.complete && img.naturalWidth > 0)) &&
      img.getAttribute('src') === asset.previewSrc;

    if (!isImgDecoded) {
      // Never hide the OS hardware cursor before the edge sprite bitmap is decoded
      hideEdgeOverlay();
      const resyncWhenReady = () => {
        if (activeToolRef.current === tool && lastPointerRef.current.hasSample) {
          syncEdgeOverlayRef.current();
        }
      };
      if (!asset.ready) {
        asset.waiters.add(resyncWhenReady);
      }
      if (typeof img.decode === 'function') {
        img.decode().then(() => {
          asset.ready = true;
          resyncWhenReady();
        }).catch(() => {});
      } else {
        img.onload = resyncWhenReady;
      }
      return;
    }

    if (!edgeVisibleRef.current) {
      img.style.display = 'block';
      document.body.classList.add('is-annotation-edge-cursor');
      edgeVisibleRef.current = true;
    }
  };

  syncEdgeOverlayRef.current = () => {
    const sample = lastPointerRef.current;
    if (!sample.hasSample) return;
    syncEdgeOverlay(sample.x, sample.y, sample.target, sample.pointerType);
  };

  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const sync = () => setIsDarkMode(isDarkThemeActive());
    const mo = new MutationObserver(sync);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => mo.disconnect();
  }, []);

  useEffect(() => {
    const isDrawingTool = activeTool !== 'cursor';
    document.body.classList.toggle('is-annotation-tool-active', isDrawingTool);
    if (!isDrawingTool) {
      hideEdgeOverlay();
      lastPointerRef.current.hasSample = false;
      return () => {
        document.body.classList.remove('is-annotation-tool-active', 'is-annotation-edge-cursor');
      };
    }

    if (lastPointerRef.current.hasSample) {
      syncEdgeOverlay(
        lastPointerRef.current.x,
        lastPointerRef.current.y,
        lastPointerRef.current.target,
        lastPointerRef.current.pointerType
      );
    }

    let syncRafId = 0;
    const scheduleSync = () => {
      if (syncRafId || !lastPointerRef.current.hasSample) return;
      syncRafId = requestAnimationFrame(() => {
        syncRafId = 0;
        const sample = lastPointerRef.current;
        if (!sample.hasSample) return;
        const freshTarget =
          typeof document.elementFromPoint === 'function'
            ? document.elementFromPoint(sample.x, sample.y) || sample.target
            : sample.target;
        sample.target = freshTarget;
        syncEdgeOverlay(sample.x, sample.y, freshTarget, sample.pointerType);
      });
    };

    const handlePointerEvent = (e: PointerEvent) => {
      lastPointerRef.current = {
        x: e.clientX,
        y: e.clientY,
        target: e.target,
        pointerType: e.pointerType,
        hasSample: true,
      };
      syncEdgeOverlay(e.clientX, e.clientY, e.target, e.pointerType);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        hideEdgeOverlay();
      }
    };

    const handleReadingPassThrough = (ev: Event) => {
      const detail = (ev as CustomEvent<boolean>).detail;
      if (detail) {
        hideEdgeOverlay();
      } else {
        scheduleSync();
      }
    };

    let lastLaserOverUi = document.body.classList.contains('is-laser-over-ui');
    const bodyObserver =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(() => {
            const nextLaserOverUi = document.body.classList.contains('is-laser-over-ui');
            if (nextLaserOverUi !== lastLaserOverUi) {
              lastLaserOverUi = nextLaserOverUi;
              if (lastPointerRef.current.hasSample) {
                syncEdgeOverlay(
                  lastPointerRef.current.x,
                  lastPointerRef.current.y,
                  lastPointerRef.current.target,
                  lastPointerRef.current.pointerType
                );
              }
            }
          })
        : null;
    bodyObserver?.observe(document.body, { attributes: true, attributeFilter: ['class'] });

    window.addEventListener('pointermove', handlePointerEvent, { capture: true, passive: true });
    window.addEventListener('pointerdown', handlePointerEvent, { capture: true, passive: true });
    window.addEventListener('pointerup', handlePointerEvent, { capture: true, passive: true });
    window.addEventListener('pointercancel', handlePointerEvent, { capture: true, passive: true });
    window.addEventListener('scroll', scheduleSync, { capture: true, passive: true });
    window.addEventListener('resize', scheduleSync, { passive: true });
    window.visualViewport?.addEventListener('resize', scheduleSync, { passive: true });
    window.visualViewport?.addEventListener('scroll', scheduleSync, { passive: true });
    window.addEventListener('safara:reading-pass-through', handleReadingPassThrough);
    document.addEventListener('mouseleave', hideEdgeOverlay);
    window.addEventListener('blur', hideEdgeOverlay);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      if (syncRafId) {
        cancelAnimationFrame(syncRafId);
      }
      bodyObserver?.disconnect();
      hideEdgeOverlay();
      document.body.classList.remove('is-annotation-tool-active', 'is-annotation-edge-cursor');
      window.removeEventListener('pointermove', handlePointerEvent, { capture: true });
      window.removeEventListener('pointerdown', handlePointerEvent, { capture: true });
      window.removeEventListener('pointerup', handlePointerEvent, { capture: true });
      window.removeEventListener('pointercancel', handlePointerEvent, { capture: true });
      window.removeEventListener('scroll', scheduleSync, { capture: true });
      window.removeEventListener('resize', scheduleSync);
      window.visualViewport?.removeEventListener('resize', scheduleSync);
      window.visualViewport?.removeEventListener('scroll', scheduleSync);
      window.removeEventListener('safara:reading-pass-through', handleReadingPassThrough);
      document.removeEventListener('mouseleave', hideEdgeOverlay);
      window.removeEventListener('blur', hideEdgeOverlay);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [activeTool]);

  useEffect(() => {
    const asset = buildPenHardwareCursor(penSettings.color, isDarkMode);
    assetsRef.current.pen = asset;
    document.documentElement.style.setProperty('--annotation-pen-cursor', asset.cssValue);
    if (edgeVisibleRef.current && activeToolRef.current === 'pen' && lastPointerRef.current.hasSample) {
      syncEdgeOverlay(
        lastPointerRef.current.x,
        lastPointerRef.current.y,
        lastPointerRef.current.target,
        lastPointerRef.current.pointerType
      );
    }
  }, [penSettings.color, isDarkMode]);

  useEffect(() => {
    const asset = buildFountainHardwareCursor(
      fountainSettings.color,
      fountainSettings.nibAngleDeg,
      isDarkMode
    );
    assetsRef.current.fountain = asset;
    document.documentElement.style.setProperty('--annotation-fountain-cursor', asset.cssValue);
    if (
      edgeVisibleRef.current &&
      activeToolRef.current === 'fountain' &&
      lastPointerRef.current.hasSample
    ) {
      syncEdgeOverlay(
        lastPointerRef.current.x,
        lastPointerRef.current.y,
        lastPointerRef.current.target,
        lastPointerRef.current.pointerType
      );
    }
  }, [fountainSettings.color, fountainSettings.nibAngleDeg, isDarkMode]);

  useEffect(() => {
    const asset = buildPencilHardwareCursor(pencilSettings.color, isDarkMode);
    assetsRef.current.pencil = asset;
    document.documentElement.style.setProperty('--annotation-pencil-cursor', asset.cssValue);
    if (
      edgeVisibleRef.current &&
      activeToolRef.current === 'pencil' &&
      lastPointerRef.current.hasSample
    ) {
      syncEdgeOverlay(
        lastPointerRef.current.x,
        lastPointerRef.current.y,
        lastPointerRef.current.target,
        lastPointerRef.current.pointerType
      );
    }
  }, [pencilSettings.color, isDarkMode]);

  useEffect(() => {
    const asset = buildHighlighterHardwareCursor(highlighterSettings.color);
    assetsRef.current.highlighter = asset;
    document.documentElement.style.setProperty('--annotation-hl-cursor', asset.cssValue);
    if (
      edgeVisibleRef.current &&
      activeToolRef.current === 'highlighter' &&
      lastPointerRef.current.hasSample
    ) {
      syncEdgeOverlay(
        lastPointerRef.current.x,
        lastPointerRef.current.y,
        lastPointerRef.current.target,
        lastPointerRef.current.pointerType
      );
    }
  }, [highlighterSettings.color]);

  useEffect(() => {
    const asset = buildTapeHardwareCursor(tapeSettings.color);
    assetsRef.current.tape = asset;
    document.documentElement.style.setProperty('--annotation-tape-cursor', asset.cssValue);
    if (edgeVisibleRef.current && activeToolRef.current === 'tape' && lastPointerRef.current.hasSample) {
      syncEdgeOverlay(
        lastPointerRef.current.x,
        lastPointerRef.current.y,
        lastPointerRef.current.target,
        lastPointerRef.current.pointerType
      );
    }
  }, [tapeSettings.color]);

  useEffect(() => {
    const asset = buildLaserHardwareCursor(laserSettings.color, laserSettings.size);
    assetsRef.current.laser = asset;
    document.documentElement.style.setProperty('--annotation-laser-cursor', asset.cssValue);
    if (edgeVisibleRef.current && activeToolRef.current === 'laser' && lastPointerRef.current.hasSample) {
      syncEdgeOverlay(
        lastPointerRef.current.x,
        lastPointerRef.current.y,
        lastPointerRef.current.target,
        lastPointerRef.current.pointerType
      );
    }
  }, [laserSettings.color, laserSettings.size]);

  useEffect(() => {
    const asset = buildEraserHardwareCursor(
      eraserSettings.size,
      eraserSettings.mode,
      Boolean(eraserSettings.highlighterOnly)
    );
    assetsRef.current.eraser = asset;
    document.documentElement.style.setProperty('--annotation-eraser-cursor', asset.cssValue);
    if (
      edgeVisibleRef.current &&
      activeToolRef.current === 'eraser' &&
      lastPointerRef.current.hasSample
    ) {
      syncEdgeOverlay(
        lastPointerRef.current.x,
        lastPointerRef.current.y,
        lastPointerRef.current.target,
        lastPointerRef.current.pointerType
      );
    }
  }, [eraserSettings.size, eraserSettings.mode, eraserSettings.highlighterOnly]);

  useEffect(() => {
    const asset = buildLassoHardwareCursor(lassoSettings.mode);
    assetsRef.current.lasso = asset;
    document.documentElement.style.setProperty('--annotation-lasso-cursor', asset.cssValue);
    if (edgeVisibleRef.current && activeToolRef.current === 'lasso' && lastPointerRef.current.hasSample) {
      syncEdgeOverlay(
        lastPointerRef.current.x,
        lastPointerRef.current.y,
        lastPointerRef.current.target,
        lastPointerRef.current.pointerType
      );
    }
  }, [lassoSettings.mode]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <img
      ref={edgeImgRef}
      className="annotation-edge-cursor-sprite"
      alt=""
      aria-hidden="true"
      draggable={false}
    />,
    document.body
  );
};
