import type { Quality } from '../world/materials';

export interface GpuInfo {
  webgl2: boolean;
  renderer: string;
  /** Suggested starting quality. Never 'high' — users opt into that. */
  suggested: Quality;
}

/**
 * Probes WebGL2 support and the GPU name once, before the real renderer exists.
 * Integrated / software / mobile GPUs and low-memory devices start on Low.
 */
export function detectGpu(): GpuInfo {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false });
  if (!gl) return { webgl2: false, renderer: 'none', suggested: 'low' };

  let renderer = '';
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  if (dbg) renderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? '');
  if (!renderer) renderer = String(gl.getParameter(gl.RENDERER) ?? '');
  gl.getExtension('WEBGL_lose_context')?.loseContext();

  const r = renderer.toLowerCase();
  const software = /swiftshader|llvmpipe|softpipe|software|microsoft basic render/.test(r);
  const integrated = /intel|uhd|iris|hd graphics|radeon\(tm\) graphics|radeon graphics|vega \d+ graphics|mali|adreno|powervr|apple gpu|videocore/.test(r);
  const nav = navigator as Navigator & { deviceMemory?: number };
  const lowMemory = (nav.deviceMemory ?? 8) <= 4;
  const fewCores = (navigator.hardwareConcurrency ?? 8) <= 4;
  const touch = window.matchMedia('(pointer: coarse)').matches;

  const suggested: Quality = software || integrated || lowMemory || fewCores || touch ? 'low' : 'medium';
  return { webgl2: true, renderer, suggested };
}
