import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { LiveWorkspaceThreeState, ThreeScenePartSpec } from '../../src/types';
import { safeFetchWithUrlGuard } from '../security/urlGuard';

interface StoredTempImage {
  filePath: string;
  mimeType: string;
  createdAt: number;
}

const tempImageRegistry = new Map<string, StoredTempImage>();

function pruneTempImages(): void {
  const cutoff = Date.now() - 30 * 60_000;
  for (const [key, item] of tempImageRegistry.entries()) {
    if (item.createdAt < cutoff) {
      try {
        fs.rmSync(path.dirname(item.filePath), { recursive: true, force: true });
      } catch {}
      tempImageRegistry.delete(key);
    }
  }
}

export function getRunTempImage(runId: string, fileId: string): StoredTempImage | null {
  pruneTempImages();
  const key = `${runId}:${fileId}`;
  const entry = tempImageRegistry.get(key);
  if (!entry) return null;
  if (!fs.existsSync(entry.filePath)) {
    tempImageRegistry.delete(key);
    return null;
  }
  return entry;
}

export function cleanupRunTempImages(runId: string): void {
  const prefix = `${runId}:`;
  for (const [key, entry] of tempImageRegistry.entries()) {
    if (key.startsWith(prefix)) {
      try {
        fs.rmSync(path.dirname(entry.filePath), { recursive: true, force: true });
      } catch {}
      tempImageRegistry.delete(key);
    }
  }
}

function detectImageSignature(buf: Buffer): { ok: boolean; mimeType: string; ext: string; width?: number; height?: number } {
  if (buf.length < 16) return { ok: false, mimeType: '', ext: '' };
  // PNG: 89 50 4E 47 0D 0A 1A 0A, IHDR width/height at offsets 16..23
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    const width = buf.length >= 24 ? buf.readUInt32BE(16) : undefined;
    const height = buf.length >= 24 ? buf.readUInt32BE(20) : undefined;
    return { ok: true, mimeType: 'image/png', ext: 'png', width, height };
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ok: true, mimeType: 'image/jpeg', ext: 'jpg' };
  }
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ok: true, mimeType: 'image/webp', ext: 'webp' };
  }
  return { ok: false, mimeType: '', ext: '' };
}

function buildTikTokStyleEmblemParts(): ThreeScenePartSpec[] {
  const parts: ThreeScenePartSpec[] = [
    // Glossy obsidian rounded-feeling backing plinth
    {
      id: 'backing_slab',
      label: 'Obsidian Emblem Backing',
      geometry: 'box',
      args: [2.75, 2.75, 0.28],
      position: [0, 1.52, -0.22],
      material: { color: '#09090d', metalness: 0.72, roughness: 0.22, clearcoat: 0.9 },
    },
    {
      id: 'backing_rim_top',
      label: 'Backing Bevel Top',
      geometry: 'box',
      args: [2.85, 0.08, 0.34],
      position: [0, 2.9, -0.22],
      material: { color: '#27272f', metalness: 0.85, roughness: 0.25 },
    },
    {
      id: 'backing_rim_bottom',
      label: 'Backing Bevel Bottom',
      geometry: 'box',
      args: [2.85, 0.08, 0.34],
      position: [0, 0.14, -0.22],
      material: { color: '#27272f', metalness: 0.85, roughness: 0.25 },
    },
    {
      id: 'stage_pedestal',
      label: 'Stage Pedestal',
      geometry: 'cylinder',
      args: [1.65, 1.85, 0.14, 48],
      position: [0, 0.07, -0.15],
      material: { color: '#14151a', metalness: 0.6, roughness: 0.38 },
    },
  ];

  // Layered chromatic offset musical note (cyan back-left, magenta-red back-right, crisp white front)
  const layers: Array<{
    prefix: string;
    color: string;
    emissive: string;
    dx: number;
    dy: number;
    dz: number;
    depth: number;
    emissiveIntensity: number;
  }> = [
    { prefix: 'cyan', color: '#25f4ee', emissive: '#0891b2', dx: -0.09, dy: 0.07, dz: -0.02, depth: 0.16, emissiveIntensity: 0.38 },
    { prefix: 'pink', color: '#fe2c55', emissive: '#be123c', dx: 0.09, dy: -0.06, dz: 0.04, depth: 0.16, emissiveIntensity: 0.38 },
    { prefix: 'white', color: '#f8fafc', emissive: '#e2e8f0', dx: 0, dy: 0, dz: 0.12, depth: 0.18, emissiveIntensity: 0.12 },
  ];

  for (const layer of layers) {
    const mat = {
      color: layer.color,
      metalness: 0.25,
      roughness: 0.18,
      clearcoat: 0.85,
      emissive: layer.emissive,
      emissiveIntensity: layer.emissiveIntensity,
    };
    // Vertical stem
    parts.push({
      id: `${layer.prefix}_stem`,
      label: `${layer.prefix} Note Stem`,
      geometry: 'box',
      args: [0.3, 1.68, layer.depth],
      position: [0.18 + layer.dx, 1.66 + layer.dy, layer.dz],
      material: mat,
    });
    // Lower curved bowl (hollow ring arc effect via torus)
    parts.push({
      id: `${layer.prefix}_bowl`,
      label: `${layer.prefix} Note Bowl`,
      geometry: 'torus',
      args: [0.46, 0.15, 20, 48],
      position: [-0.28 + layer.dx, 0.96 + layer.dy, layer.dz],
      material: mat,
    });
    // Upper flag sweep (tilted rounded bar)
    parts.push({
      id: `${layer.prefix}_flag`,
      label: `${layer.prefix} Note Flag`,
      geometry: 'box',
      args: [0.74, 0.26, layer.depth],
      position: [0.5 + layer.dx, 2.28 + layer.dy, layer.dz],
      rotation: [0, 0, -0.46],
      material: mat,
    });
  }

  return parts;
}

function buildSculpturalStudioPedestalParts(aspect: number, accentA = '#38bdf8', accentB = '#a78bfa'): ThreeScenePartSpec[] {
  const w = Math.min(2.4, Math.max(1.3, 1.6 * aspect));
  const h = Math.min(2.0, Math.max(1.2, 1.6 / Math.sqrt(Math.max(0.6, aspect))));
  return [
    {
      id: 'studio_base',
      label: 'Studio Base Plinth',
      geometry: 'cylinder',
      args: [1.55, 1.72, 0.14, 48],
      position: [0, 0.07, 0],
      material: { color: '#17191f', metalness: 0.45, roughness: 0.5 },
    },
    {
      id: 'support_riser',
      label: 'Support Riser',
      geometry: 'box',
      args: [w * 0.65, 0.14, 0.58],
      position: [0, 0.21, 0],
      material: { color: '#272a33', metalness: 0.65, roughness: 0.35 },
    },
    {
      id: 'outer_frame_back',
      label: 'Aspect-Matched Frame Backing',
      geometry: 'box',
      args: [w + 0.16, h + 0.16, 0.16],
      position: [0, h / 2 + 0.28, -0.1],
      material: { color: '#121318', metalness: 0.7, roughness: 0.28, clearcoat: 0.6 },
    },
    {
      id: 'accent_layer_left',
      label: 'Procedural Depth Layer A',
      geometry: 'box',
      args: [w * 0.46, h * 0.68, 0.24],
      position: [-w * 0.18, h * 0.48 + 0.28, 0.04],
      material: { color: accentA, metalness: 0.35, roughness: 0.32, emissive: accentA, emissiveIntensity: 0.14 },
    },
    {
      id: 'accent_layer_right',
      label: 'Procedural Depth Layer B',
      geometry: 'cylinder',
      args: [Math.min(w, h) * 0.26, Math.min(w, h) * 0.3, 0.32, 36],
      position: [w * 0.16, h * 0.5 + 0.28, 0.12],
      rotation: [Math.PI / 2, 0, 0],
      material: { color: accentB, metalness: 0.45, roughness: 0.26, clearcoat: 0.75 },
    },
    {
      id: 'top_trim_bar',
      label: 'Frame Crown Trim',
      geometry: 'box',
      args: [w + 0.22, 0.07, 0.22],
      position: [0, h + 0.37, -0.08],
      material: { color: '#64748b', metalness: 0.85, roughness: 0.24 },
    },
  ];
}

function buildLorphBrandLogoParts(): ThreeScenePartSpec[] {
  const letterMat = {
    color: '#f8fafc',
    metalness: 0.35,
    roughness: 0.18,
    clearcoat: 0.9,
    emissive: '#10b981',
    emissiveIntensity: 0.12,
  };
  const accentMat = {
    color: '#10b981',
    metalness: 0.55,
    roughness: 0.2,
    clearcoat: 0.85,
    emissive: '#059669',
    emissiveIntensity: 0.42,
  };
  const cyanMat = {
    color: '#22d3ee',
    metalness: 0.45,
    roughness: 0.2,
    clearcoat: 0.85,
    emissive: '#0891b2',
    emissiveIntensity: 0.35,
  };

  return [
    // Obsidian studio base plinth + emerald glowing accent strip
    {
      id: 'lorph_base_plinth',
      label: 'Obsidian Base Plinth',
      geometry: 'box',
      args: [6.4, 0.22, 1.8],
      position: [0, 0.11, 0],
      material: { color: '#0b0f14', metalness: 0.72, roughness: 0.26, clearcoat: 0.85 },
    },
    {
      id: 'lorph_base_trim',
      label: 'Emerald Front Accent Bar',
      geometry: 'box',
      args: [6.44, 0.05, 0.06],
      position: [0, 0.22, 0.91],
      material: accentMat,
    },
    {
      id: 'lorph_backdrop_bar',
      label: 'Backdrop Architectural Frame',
      geometry: 'box',
      args: [6.1, 1.95, 0.16],
      position: [0, 1.25, -0.34],
      material: { color: '#11161d', metalness: 0.65, roughness: 0.32, clearcoat: 0.6 },
    },
    // Letter L
    { id: 'L_vert', label: 'L Vertical', geometry: 'box', args: [0.24, 1.22, 0.32], position: [-2.4, 1.24, 0.06], material: letterMat },
    { id: 'L_base', label: 'L Base', geometry: 'box', args: [0.76, 0.24, 0.32], position: [-2.14, 0.75, 0.06], material: accentMat },
    // Letter O (beveled emerald/cyan ring)
    { id: 'O_ring', label: 'O Emblem Ring', geometry: 'torus', args: [0.49, 0.14, 22, 56], position: [-1.06, 1.24, 0.08], material: accentMat },
    { id: 'O_inner_halo', label: 'O Cyan Halo', geometry: 'torus', args: [0.33, 0.035, 12, 48], position: [-1.06, 1.24, 0.18], material: cyanMat },
    // Letter R
    { id: 'R_stem', label: 'R Stem', geometry: 'box', args: [0.24, 1.22, 0.32], position: [-0.08, 1.24, 0.06], material: letterMat },
    { id: 'R_top', label: 'R Top Bar', geometry: 'box', args: [0.68, 0.22, 0.32], position: [0.16, 1.74, 0.06], material: letterMat },
    { id: 'R_mid', label: 'R Mid Bar', geometry: 'box', args: [0.68, 0.2, 0.32], position: [0.16, 1.26, 0.06], material: letterMat },
    { id: 'R_right', label: 'R Upper Right', geometry: 'box', args: [0.22, 0.62, 0.32], position: [0.44, 1.5, 0.06], material: letterMat },
    { id: 'R_leg', label: 'R Diagonal Leg', geometry: 'box', args: [0.22, 0.7, 0.32], position: [0.32, 0.92, 0.06], rotation: [0, 0, -0.52], material: cyanMat },
    // Letter P
    { id: 'P_stem', label: 'P Stem', geometry: 'box', args: [0.24, 1.22, 0.32], position: [1.02, 1.24, 0.06], material: letterMat },
    { id: 'P_top', label: 'P Top Bar', geometry: 'box', args: [0.68, 0.22, 0.32], position: [1.26, 1.74, 0.06], material: letterMat },
    { id: 'P_mid', label: 'P Mid Bar', geometry: 'box', args: [0.68, 0.2, 0.32], position: [1.26, 1.26, 0.06], material: letterMat },
    { id: 'P_right', label: 'P Loop Right', geometry: 'box', args: [0.22, 0.62, 0.32], position: [1.54, 1.5, 0.06], material: accentMat },
    // Letter H
    { id: 'H_left', label: 'H Left Stem', geometry: 'box', args: [0.24, 1.22, 0.32], position: [2.06, 1.24, 0.06], material: letterMat },
    { id: 'H_right', label: 'H Right Stem', geometry: 'box', args: [0.24, 1.22, 0.32], position: [2.62, 1.24, 0.06], material: letterMat },
    { id: 'H_cross', label: 'H Crossbar', geometry: 'box', args: [0.68, 0.22, 0.32], position: [2.34, 1.24, 0.06], material: accentMat },
    // Signature top light bar
    { id: 'lorph_crown_rail', label: 'Cyan Crown Rail', geometry: 'box', args: [6.14, 0.05, 0.2], position: [0, 2.25, -0.34], material: cyanMat },
  ];
}

function buildInstagramEmblemParts(): ThreeScenePartSpec[] {
  const whiteMat = {
    color: '#f8fafc',
    metalness: 0.25,
    roughness: 0.16,
    clearcoat: 0.92,
    emissive: '#ffffff',
    emissiveIntensity: 0.14,
  };
  return [
    // Obsidian studio pedestal base
    {
      id: 'insta_stage_pedestal',
      label: 'Studio Base Plinth',
      geometry: 'cylinder',
      args: [1.9, 2.1, 0.16, 48],
      position: [0, 0.08, -0.05],
      material: { color: '#111218', metalness: 0.65, roughness: 0.34, clearcoat: 0.6 },
    },
    {
      id: 'insta_stage_glow',
      label: 'Accent Base Ring',
      geometry: 'torus',
      args: [1.92, 0.04, 14, 56],
      position: [0, 0.17, -0.05],
      rotation: [Math.PI / 2, 0, 0],
      material: { color: '#e1306c', metalness: 0.6, roughness: 0.22, emissive: '#e1306c', emissiveIntensity: 0.42 },
    },
    // Layered gradient camera housing (violet top -> magenta mid -> coral/orange bottom -> amber glint)
    {
      id: 'insta_body_core',
      label: 'Camera Housing Backing',
      geometry: 'box',
      args: [2.76, 2.76, 0.46],
      position: [0, 1.72, -0.08],
      material: { color: '#833ab4', metalness: 0.32, roughness: 0.2, clearcoat: 0.9, emissive: '#5851db', emissiveIntensity: 0.18 },
    },
    {
      id: 'insta_grad_top',
      label: 'Violet Upper Gradient Band',
      geometry: 'box',
      args: [2.66, 0.92, 0.49],
      position: [0, 2.58, -0.06],
      material: { color: '#5851db', metalness: 0.28, roughness: 0.22, clearcoat: 0.9, emissive: '#405de6', emissiveIntensity: 0.2 },
    },
    {
      id: 'insta_grad_mid',
      label: 'Magenta Center Gradient Band',
      geometry: 'box',
      args: [2.66, 0.96, 0.49],
      position: [0, 1.72, -0.06],
      material: { color: '#e1306c', metalness: 0.28, roughness: 0.2, clearcoat: 0.92, emissive: '#c13584', emissiveIntensity: 0.24 },
    },
    {
      id: 'insta_grad_bottom',
      label: 'Coral Lower Gradient Band',
      geometry: 'box',
      args: [2.66, 0.92, 0.49],
      position: [0, 0.86, -0.06],
      material: { color: '#f77737', metalness: 0.26, roughness: 0.22, clearcoat: 0.9, emissive: '#fd1d1d', emissiveIntensity: 0.2 },
    },
    {
      id: 'insta_grad_amber',
      label: 'Warm Amber Corner Accent',
      geometry: 'sphere',
      args: [0.62, 28, 28],
      position: [-0.72, 0.82, 0.02],
      scale: [1.1, 0.8, 0.35],
      material: { color: '#fcaf45', metalness: 0.18, roughness: 0.22, emissive: '#ffdc80', emissiveIntensity: 0.28 },
    },
    // Raised crisp white inner rounded-style camera frame
    { id: 'insta_frame_top', label: 'White Frame Top', geometry: 'box', args: [1.82, 0.16, 0.14], position: [0, 2.55, 0.24], material: whiteMat },
    { id: 'insta_frame_bottom', label: 'White Frame Bottom', geometry: 'box', args: [1.82, 0.16, 0.14], position: [0, 0.89, 0.24], material: whiteMat },
    { id: 'insta_frame_left', label: 'White Frame Left', geometry: 'box', args: [0.16, 1.82, 0.14], position: [-0.83, 1.72, 0.24], material: whiteMat },
    { id: 'insta_frame_right', label: 'White Frame Right', geometry: 'box', args: [0.16, 1.82, 0.14], position: [0.83, 1.72, 0.24], material: whiteMat },
    // Center camera lens ring + dark glass aperture + specular glint
    {
      id: 'insta_lens_ring',
      label: 'Camera Lens Outer Ring',
      geometry: 'torus',
      args: [0.46, 0.1, 20, 48],
      position: [0, 1.72, 0.27],
      material: whiteMat,
    },
    {
      id: 'insta_lens_glass',
      label: 'Dark Glass Aperture',
      geometry: 'cylinder',
      args: [0.37, 0.37, 0.14, 40],
      position: [0, 1.72, 0.2],
      rotation: [Math.PI / 2, 0, 0],
      material: { color: '#0b0d14', metalness: 0.88, roughness: 0.12, clearcoat: 1 },
    },
    {
      id: 'insta_lens_core',
      label: 'Inner Optic Reflection',
      geometry: 'sphere',
      args: [0.14, 20, 20],
      position: [0.11, 1.83, 0.29],
      material: { color: '#93c5fd', metalness: 0.4, roughness: 0.1, emissive: '#38bdf8', emissiveIntensity: 0.48 },
    },
    // Top-right flash dot
    {
      id: 'insta_flash_dot',
      label: 'Camera Flash Dot',
      geometry: 'sphere',
      args: [0.11, 20, 20],
      position: [0.54, 2.24, 0.26],
      material: whiteMat,
    },
    // Glossy rear trim plate
    {
      id: 'insta_rear_plate',
      label: 'Brushed Rear Plate',
      geometry: 'box',
      args: [2.8, 2.8, 0.08],
      position: [0, 1.72, -0.34],
      material: { color: '#1b1d26', metalness: 0.8, roughness: 0.26 },
    },
  ];
}

function isLorphBrandPrompt(text: string): boolean {
  return /\blorph\b|(?:لورف)/i.test(text);
}

function isTikTokOrMusicNotePrompt(text: string): boolean {
  return /\b(?:tiktok|tik\s*tok|music\s*note|musical\s*note)\b|(?:تيك\s*توك|شعار\s*تيك|نوتة\s*موسيقية)/i.test(text);
}

function isInstagramPrompt(text: string): boolean {
  return /\b(?:instagram|insta|ig\s+logo)\b|(?:انستجرام|انستغرام|إنستغرام|إنستجرام)/i.test(text);
}

function hasExplicitInstagramParts(parts: ThreeScenePartSpec[]): boolean {
  if (parts.some((p) => String(p.geometry || '').toLowerCase() === 'extrude')) return true;
  const combined = parts.map((p) => `${p.id || ''} ${p.label || ''}`).join(' ').toLowerCase();
  const hasLens = /\b(?:lens|aperture|ring)\b/.test(combined);
  const hasFlash = /\b(?:flash|dot|indicator)\b/.test(combined);
  const hasBody = /\b(?:body|housing|frame|camera|rounded)\b/.test(combined);
  return hasLens && hasFlash && hasBody;
}

function hasExplicitLorphLetterParts(parts: ThreeScenePartSpec[]): boolean {
  if (parts.some((p) => String(p.geometry || '').toLowerCase() === 'extrude')) return true;
  const letterHits = new Set<string>();
  for (const p of parts) {
    const idAndLabel = `${p.id || ''} ${p.label || ''}`.trim();
    const m = idAndLabel.match(/^(?:letter[_\s-]*)?([lorph])(?:[_\s-]|$)/i);
    if (m) letterHits.add(m[1].toUpperCase());
  }
  return letterHits.size >= 4;
}

function hasExplicitTikTokNoteParts(parts: ThreeScenePartSpec[]): boolean {
  if (parts.some((p) => String(p.geometry || '').toLowerCase() === 'extrude')) return true;
  const combined = parts.map((p) => `${p.id || ''} ${p.label || ''}`).join(' ').toLowerCase();
  const hasStem = /\b(?:stem|bar|vertical)\b/.test(combined);
  const hasBowl = /\b(?:bowl|ring|loop|torus)\b/.test(combined);
  const hasFlag = /\b(?:flag|hook|sweep|curve)\b/.test(combined);
  return hasStem && hasBowl && hasFlag;
}

export function buildTextToThreeScene(input: {
  title: string;
  summary?: string;
  background?: string;
  ambientLightIntensity?: number;
  keyLightIntensity?: number;
  cameraPosition?: [number, number, number];
  parts: ThreeScenePartSpec[];
}): LiveWorkspaceThreeState {
  const combinedText = `${input.title || ''} ${input.summary || ''}`;
  let safeParts = (Array.isArray(input.parts) ? input.parts : []).slice(0, 24).map((p, idx) => ({
    ...p,
    id: p.id || `part_${idx + 1}`,
    geometry: p.geometry || 'box',
  }));

  // Upgrade lazy single-cube outputs or random non-letterform blobs for recognizable brand emblems
  const isLazySinglePrimitive =
    safeParts.length === 0 ||
    (safeParts.length === 1 && ['box', 'cube'].includes(String(safeParts[0].geometry || '').toLowerCase()));

  if (isLorphBrandPrompt(combinedText) && (isLazySinglePrimitive || !hasExplicitLorphLetterParts(safeParts))) {
    safeParts = buildLorphBrandLogoParts();
  } else if (isInstagramPrompt(combinedText) && (isLazySinglePrimitive || !hasExplicitInstagramParts(safeParts))) {
    safeParts = buildInstagramEmblemParts();
  } else if (isTikTokOrMusicNotePrompt(combinedText) && (isLazySinglePrimitive || !hasExplicitTikTokNoteParts(safeParts))) {
    safeParts = buildTikTokStyleEmblemParts();
  } else if (safeParts.length === 0) {
    safeParts = buildSculpturalStudioPedestalParts(1.2, '#10b981', '#38bdf8');
  } else if (isLazySinglePrimitive) {
    const primaryColor = safeParts[0].material?.color || '#10b981';
    safeParts = [
      {
        id: 'stage_pedestal',
        label: 'Stage Pedestal',
        geometry: 'cylinder',
        args: [1.35, 1.5, 0.14, 40],
        position: [0, 0.07, 0],
        material: { color: '#181a20', metalness: 0.55, roughness: 0.42 },
      },
      {
        ...safeParts[0],
        position: safeParts[0].position || [0, 0.9, 0],
      },
      {
        id: 'accent_ring',
        label: 'Structural Accent Ring',
        geometry: 'torus',
        args: [0.95, 0.045, 16, 48],
        position: [0, 0.18, 0],
        rotation: [Math.PI / 2, 0, 0],
        material: { color: primaryColor, metalness: 0.8, roughness: 0.22, emissive: primaryColor, emissiveIntensity: 0.22 },
      },
    ];
  }

  return {
    mode: 'text_to_threejs',
    title: String(input.title || 'Three.js Composite Scene').slice(0, 120),
    summary: String(input.summary || 'Interactive WebGL Three.js scene generated from prompt specification.').slice(0, 500),
    background: input.background || '#0a0a0a',
    ambientLightIntensity: input.ambientLightIntensity ?? 0.55,
    keyLightIntensity: input.keyLightIntensity ?? 2.35,
    cameraPosition: input.cameraPosition,
    parts: safeParts,
    updatedAt: Date.now(),
  };
}

export async function reconstructImg2ThreeProcedural(input: {
  runId: string;
  imageUrl: string;
  objectDescription: string;
  sourceLicenseStatus?: string;
  parts?: ThreeScenePartSpec[];
  mcmt?: {
    mass?: string;
    contour?: string;
    materials?: string[];
    transitions?: string;
  };
}): Promise<{
  ok: boolean;
  three?: LiveWorkspaceThreeState;
  error?: string;
}> {
  const rawUrl = String(input.imageUrl || '').trim();
  if (!rawUrl) {
    return { ok: false, error: 'Image URL is required for img2threejs procedural-generic reconstruction.' };
  }

  let buf: Buffer;
  let contentType = '';
  try {
    const { response } = await safeFetchWithUrlGuard(rawUrl, {
      policy: 'public_only',
      timeoutMs: 15_000,
    });
    if (!response.ok) {
      return { ok: false, error: `HTTP ${response.status} fetching source image "${rawUrl}".` };
    }
    contentType = String(response.headers.get('content-type') || '').toLowerCase().split(';')[0].trim();
    if (contentType && !['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(contentType)) {
      return {
        ok: false,
        error: `INVALID_IMAGE_MIME: Unsupported Content-Type "${contentType}". Only PNG, JPEG, and WebP are permitted (no SVG).`,
      };
    }
    const lenHeader = Number(response.headers.get('content-length') || 0);
    if (lenHeader > 8 * 1024 * 1024) {
      return { ok: false, error: 'IMAGE_TOO_LARGE: Remote image exceeds 8 MB safety cap.' };
    }
    buf = Buffer.from(await response.arrayBuffer());
    if (buf.length > 8 * 1024 * 1024) {
      return { ok: false, error: 'IMAGE_TOO_LARGE: Downloaded image exceeds 8 MB safety cap.' };
    }
  } catch (err: any) {
    return { ok: false, error: `IMAGE_FETCH_BLOCKED: ${err?.message || 'Failed to download source image securely.'}` };
  }

  const sig = detectImageSignature(buf);
  if (!sig.ok) {
    return {
      ok: false,
      error: 'INVALID_IMAGE_SIGNATURE: Magic bytes did not match PNG, JPEG, or WebP.',
    };
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), `lorph-img2three-${input.runId.slice(-8)}-`));
  const fileId = `img_${randomUUID().slice(0, 10)}.${sig.ext}`;
  const filePath = path.join(tmpDir, fileId);
  fs.writeFileSync(filePath, buf);
  tempImageRegistry.set(`${input.runId}:${fileId}`, {
    filePath,
    mimeType: sig.mimeType,
    createdAt: Date.now(),
  });

  const aspect = sig.width && sig.height && sig.height > 0 ? Math.min(2.2, Math.max(0.5, sig.width / sig.height)) : 1.33;
  const safeDesc = String(input.objectDescription || 'Reference Object').trim();
  const isEmblemMatch = isTikTokOrMusicNotePrompt(safeDesc);
  const isLorphMatch = isLorphBrandPrompt(safeDesc);
  const isThumbnailOrPortrait = /(?:ytimg\.com|thumbnail|anime|portrait|character|person|face|photo|webp|youtube)/i.test(
    `${rawUrl} ${safeDesc}`
  );

  // Use explicit multi-part M.C.M.T. decomposition supplied by caller, or pick an honest geometric template (never a random pottery vase)
  const proceduralParts: ThreeScenePartSpec[] =
    Array.isArray(input.parts) && input.parts.length >= 2
      ? input.parts.slice(0, 24)
      : isLorphMatch
      ? buildLorphBrandLogoParts()
      : isEmblemMatch
      ? buildTikTokStyleEmblemParts()
      : buildSculpturalStudioPedestalParts(aspect, '#38bdf8', '#f472b6');

  const occlusionNote = isThumbnailOrPortrait && !Array.isArray(input.parts)
    ? 'Single-image procedural-generic mode (no Blender/bpy/Tripo neural mesh API): 2D text/logos can be extruded from front contours without 360° photos, whereas organic photos, video thumbnails, or characters require multi-angle views or a neural mesh model for exact sculpting. Shown below is an aspect-matched geometric proxy.'
    : 'Single-image procedural-generic reconstruction (no Blender/bpy/Tripo): 2D emblems/text can be extruded directly from frontal silhouette; rear/occluded faces and organic depth require multi-angle references or a neural mesh generator.';

  const three: LiveWorkspaceThreeState = {
    mode: 'img2threejs',
    reconstructionMode: 'procedural-generic',
    title: `Img2threejs (Procedural-Generic): ${safeDesc.slice(0, 72)}`,
    summary: `${safeDesc} — reconstructed in procedural-generic M.C.M.T. mode without external mesh generation APIs.`,
    background: '#0b0c0e',
    ambientLightIntensity: 0.55,
    keyLightIntensity: 2.35,
    parts: proceduralParts,
    sourceImageUrl: rawUrl,
    tempImagePath: `/api/agent/runs/${encodeURIComponent(input.runId)}/temp-image/${encodeURIComponent(fileId)}`,
    sourceLicenseStatus:
      input.sourceLicenseStatus?.trim() ||
      'Remote image fetched transiently into OS /tmp for procedural analysis only; verify upstream image copyright/license before redistribution.',
    occlusionLimitationNote: occlusionNote,
    mcmtBreakdown: {
      mass: input.mcmt?.mass || `Aspect-matched procedural mass (${sig.width || '?'}x${sig.height || '?'}px, ratio ${aspect.toFixed(2)}) mounted on studio plinth`,
      contour:
        input.mcmt?.contour ||
        (isEmblemMatch
          ? 'Multi-layer chromatic offset emblem geometry (backing slab + stem + bowl + flag)'
          : 'Structured studio relief frame and layered geometric proxy (not a pottery lathe or neural mesh)'),
      materials: input.mcmt?.materials || ['Anodized dark frame', 'Clearcoated accent geometry', 'Satin metallic pedestal'],
      transitions: input.mcmt?.transitions || 'Stepped pedestal base contact + layered depth offsets',
    },
    updatedAt: Date.now(),
  };

  return { ok: true, three };
}
