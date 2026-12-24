import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Box, Check, Code2, Copy, Eye, Info, Play, RotateCcw, AlertTriangle } from 'lucide-react';
import type { LiveWorkspaceThreeState, ThreeScenePartSpec } from '../types';
import { useLanguage } from '../i18n/LanguageContext';

interface ThreeViewportProps {
  scene: LiveWorkspaceThreeState;
}

function buildGeometry(part: ThreeScenePartSpec): THREE.BufferGeometry {
  const args = Array.isArray(part.args) ? part.args : [];
  switch (part.geometry) {
    case 'sphere':
      return new THREE.SphereGeometry(args[0] ?? 0.65, args[1] ?? 32, args[2] ?? 24);
    case 'cylinder':
      return new THREE.CylinderGeometry(
        args[0] ?? 0.5,
        args[1] ?? 0.5,
        args[2] ?? 1.2,
        args[3] ?? 32
      );
    case 'cone':
      return new THREE.ConeGeometry(args[0] ?? 0.6, args[1] ?? 1.2, args[2] ?? 32);
    case 'torus':
      return new THREE.TorusGeometry(
        args[0] ?? 0.6,
        args[1] ?? 0.14,
        args[2] ?? 16,
        args[3] ?? 48
      );
    case 'capsule':
      return new THREE.CapsuleGeometry(args[0] ?? 0.4, args[1] ?? 0.8, args[2] ?? 8, args[3] ?? 24);
    case 'plane':
      return new THREE.PlaneGeometry(args[0] ?? 4, args[1] ?? 4);
    case 'lathe': {
      const pts = (part.points && part.points.length >= 2
        ? part.points
        : [
            [0.01, 0],
            [0.6, 0.2],
            [0.45, 1.0],
            [0.01, 1.2],
          ]
      ).map(([x, y]) => new THREE.Vector2(Math.max(0.001, Number(x) || 0.01), Number(y) || 0));
      return new THREE.LatheGeometry(pts, 40);
    }
    case 'extrude': {
      const shape = new THREE.Shape();
      const pts = part.points && part.points.length >= 3
        ? part.points
        : [
            [-0.5, -0.5],
            [0.5, -0.5],
            [0.5, 0.5],
            [-0.5, 0.5],
          ];
      shape.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) {
        shape.lineTo(pts[i][0], pts[i][1]);
      }
      shape.closePath();
      return new THREE.ExtrudeGeometry(shape, {
        depth: args[0] ?? 0.35,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.04,
        bevelSegments: 2,
      });
    }
    case 'box':
    default:
      return new THREE.BoxGeometry(args[0] ?? 1, args[1] ?? 1, args[2] ?? 1);
  }
}

function disposeObjectTree(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      for (const m of mat) m.dispose();
    } else if (mat) {
      mat.dispose();
    }
  });
}

function buildStandaloneReactCode(scene: LiveWorkspaceThreeState): string {
  const partsJson = JSON.stringify(scene.parts || [], null, 2);
  return `import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const SCENE_PARTS = ${partsJson};

export function GeneratedLorph3DComponent() {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const width = el.clientWidth || 640;
    const height = el.clientHeight || 400;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('${scene.background || '#0b0c0e'}');

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    el.innerHTML = '';
    el.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;

    scene.add(new THREE.AmbientLight('#ffffff', ${scene.ambientLightIntensity ?? 0.55}));
    const key = new THREE.DirectionalLight('#fff8ed', ${scene.keyLightIntensity ?? 2.35});
    key.position.set(5, 8, 5);
    scene.add(key);
    const fill = new THREE.DirectionalLight('#22d3ee', 0.65);
    fill.position.set(-4, 3, -3);
    scene.add(fill);

    const group = new THREE.Group();
    for (const part of SCENE_PARTS) {
      const a = part.args || [];
      let geom: THREE.BufferGeometry;
      if (part.geometry === 'torus') geom = new THREE.TorusGeometry(a[0] ?? 0.5, a[1] ?? 0.14, a[2] ?? 16, a[3] ?? 48);
      else if (part.geometry === 'cylinder') geom = new THREE.CylinderGeometry(a[0] ?? 0.5, a[1] ?? 0.5, a[2] ?? 1, a[3] ?? 32);
      else if (part.geometry === 'sphere') geom = new THREE.SphereGeometry(a[0] ?? 0.5, a[1] ?? 32, a[2] ?? 24);
      else if (part.geometry === 'cone') geom = new THREE.ConeGeometry(a[0] ?? 0.5, a[1] ?? 1, a[2] ?? 32);
      else geom = new THREE.BoxGeometry(a[0] ?? 1, a[1] ?? 1, a[2] ?? 1);

      const m = part.material || {};
      const mat = new THREE.MeshPhysicalMaterial({
        color: m.color || '#10b981',
        metalness: m.metalness ?? 0.35,
        roughness: m.roughness ?? 0.25,
        clearcoat: m.clearcoat ?? 0.5,
        emissive: m.emissive || '#000000',
        emissiveIntensity: m.emissiveIntensity ?? 0,
      });
      const mesh = new THREE.Mesh(geom, mat);
      if (part.position) mesh.position.set(part.position[0], part.position[1], part.position[2]);
      if (part.rotation) mesh.rotation.set(part.rotation[0], part.rotation[1], part.rotation[2]);
      if (part.scale) mesh.scale.set(part.scale[0], part.scale[1], part.scale[2]);
      group.add(mesh);
    }
    scene.add(group);

    const box = new THREE.Box3().setFromObject(group);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const dist = Math.max(size.x, size.y, size.z, 1) * 2.0;
    camera.position.set(center.x + dist * 0.45, center.y + dist * 0.25, center.z + dist * 0.95);
    controls.target.copy(center);
    controls.update();

    let raf = 0;
    const loop = () => { raf = requestAnimationFrame(loop); controls.update(); renderer.render(scene, camera); };
    loop();

    return () => {
      cancelAnimationFrame(raf);
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  return <div ref={ref} className="w-full h-[420px] rounded-xl overflow-hidden bg-[#0b0c0e]" />;
}
`;
}

export const ThreeViewport: React.FC<ThreeViewportProps> = ({ scene }) => {
  const { t, isRtl } = useLanguage();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const [wireframe, setWireframe] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'preview' | 'code'>('preview');
  const [codeTab, setCodeTab] = useState<'react' | 'json'>('react');
  const [activeScene, setActiveScene] = useState<LiveWorkspaceThreeState>(scene);
  const [editableJson, setEditableJson] = useState<string>(() => JSON.stringify(scene.parts || [], null, 2));
  const [jsonError, setJsonError] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setActiveScene(scene);
    setEditableJson(JSON.stringify(scene.parts || [], null, 2));
    setJsonError('');
  }, [scene]);

  const reactCode = useMemo(() => buildStandaloneReactCode(activeScene), [activeScene]);

  useEffect(() => {
    if (viewMode !== 'preview') return;
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    let pmremGen: THREE.PMREMGenerator | null = null;
    let envRT: THREE.WebGLRenderTarget | null = null;
    let rafId = 0;

    const threeScene = new THREE.Scene();
    threeScene.background = new THREE.Color(activeScene.background || '#0b0c0e');

    try {
      const probeCanvas = document.createElement('canvas');
      const probeGl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
      if (!probeGl) {
        setWebglError('WebGL context unavailable in this browser.');
        return;
      }
      const dbg = probeGl.getExtension('WEBGL_debug_renderer_info');
      const rendererName = dbg ? String(probeGl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
      const isSoftwareGl = /SwiftShader|llvmpipe|Software|Mesa/i.test(rendererName);

      const width = Math.max(container.clientWidth, 320);
      const height = Math.max(container.clientHeight, 260);

      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: isSoftwareGl ? 'default' : 'high-performance',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1.5 : 2));
      renderer.setSize(width, height);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
      const camPos = activeScene.cameraPosition || [4.2, 2.8, 4.8];
      camera.position.set(camPos[0], camPos[1], camPos[2]);
      cameraRef.current = camera;

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.06;
      controls.target.set(0, 0.75, 0);
      controls.update();
      controlsRef.current = controls;

      pmremGen = new THREE.PMREMGenerator(renderer);
      const env = new RoomEnvironment();
      envRT = pmremGen.fromScene(env, 0.04);
      threeScene.environment = envRT.texture;
      env.dispose();

      const ambient = new THREE.AmbientLight('#ffffff', activeScene.ambientLightIntensity ?? 0.55);
      threeScene.add(ambient);

      const keyLight = new THREE.DirectionalLight('#fff8ed', activeScene.keyLightIntensity ?? 2.35);
      keyLight.position.set(5, 8, 5);
      keyLight.castShadow = !isSoftwareGl;
      threeScene.add(keyLight);

      const fillLight = new THREE.DirectionalLight('#22d3ee', 0.65);
      fillLight.position.set(-4, 3, -3);
      threeScene.add(fillLight);

      const grid = new THREE.GridHelper(12, 24, '#27272a', '#18181b');
      threeScene.add(grid);

      const group = new THREE.Group();
      for (const part of activeScene.parts || []) {
        const geom = buildGeometry(part);
        const matCfg = part.material || { color: '#10b981', metalness: 0.3, roughness: 0.45 };
        const mat = new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(matCfg.color || '#10b981'),
          metalness: matCfg.metalness ?? 0.3,
          roughness: matCfg.roughness ?? 0.45,
          emissive: matCfg.emissive ? new THREE.Color(matCfg.emissive) : new THREE.Color('#000000'),
          emissiveIntensity: matCfg.emissiveIntensity ?? 0,
          transparent: Boolean(matCfg.transparent),
          opacity: matCfg.opacity ?? 1,
          clearcoat: matCfg.clearcoat ?? 0,
          wireframe: wireframe || Boolean(matCfg.wireframe),
        });
        const mesh = new THREE.Mesh(geom, mat);
        mesh.name = part.id;
        if (part.position) mesh.position.set(part.position[0], part.position[1], part.position[2]);
        if (part.rotation) mesh.rotation.set(part.rotation[0], part.rotation[1], part.rotation[2]);
        if (part.scale) mesh.scale.set(part.scale[0], part.scale[1], part.scale[2]);
        mesh.castShadow = !isSoftwareGl;
        mesh.receiveShadow = !isSoftwareGl;
        group.add(mesh);
      }
      threeScene.add(group);

      // Auto-frame camera nicely around composite geometry so small/large logos & scenes fill viewport cleanly
      const box = new THREE.Box3().setFromObject(group);
      if (!box.isEmpty()) {
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z, 1.0);
        controls.target.copy(center);
        if (!activeScene.cameraPosition) {
          const rawDist = Math.max(maxDim * 1.45, 2.8);
          camera.position.set(center.x + rawDist * 0.42, center.y + rawDist * 0.24, center.z + rawDist * 0.92);
        }
        controls.update();
      }

      setWebglError(null);

      const ro = new ResizeObserver(() => {
        if (!container || !renderer) return;
        const w = Math.max(container.clientWidth, 280);
        const h = Math.max(container.clientHeight, 240);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      });
      ro.observe(container);

      const animate = () => {
        rafId = requestAnimationFrame(animate);
        controls.update();
        renderer?.render(threeScene, camera);
      };
      animate();

      return () => {
        ro.disconnect();
        cancelAnimationFrame(rafId);
        controls.dispose();
        disposeObjectTree(threeScene);
        envRT?.dispose();
        pmremGen?.dispose();
        renderer?.dispose();
      };
    } catch (err: any) {
      setWebglError(err?.message || 'Failed to initialize Three.js WebGL viewport.');
      return () => {
        cancelAnimationFrame(rafId);
        disposeObjectTree(threeScene);
        envRT?.dispose();
        pmremGen?.dispose();
        renderer?.dispose();
      };
    }
  }, [activeScene, wireframe, viewMode]);

  const handleResetCamera = () => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const camPos = activeScene.cameraPosition || [4.2, 2.8, 4.8];
    cam.position.set(camPos[0], camPos[1], camPos[2]);
    ctrl.target.set(0, 0.9, 0);
    ctrl.update();
  };

  const handleCopyCode = async () => {
    const textToCopy = codeTab === 'react' ? reactCode : editableJson;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  const handleApplyJson = () => {
    try {
      const parsed = JSON.parse(editableJson);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        setJsonError(isRtl ? 'يجب أن يكون الكود مصفوفة JSON تحتوي على عنصر واحد على الأقل.' : 'Must be a non-empty JSON array of scene parts.');
        return;
      }
      setJsonError('');
      setActiveScene((prev) => ({ ...prev, parts: parsed as ThreeScenePartSpec[], updatedAt: Date.now() }));
      setViewMode('preview');
    } catch (e: any) {
      setJsonError(e?.message || (isRtl ? 'صيغة JSON غير صالحة.' : 'Invalid JSON syntax.'));
    }
  };

  return (
    <div className="flex flex-col flex-1 min-h-[380px] bg-[#0b0c0e]">
      <div className="px-3 py-2 border-b border-border/60 bg-[#141414] flex items-center justify-between gap-2 flex-wrap shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Box size={14} className={activeScene.mode === 'img2threejs' ? 'text-amber-400 shrink-0' : 'text-emerald-400 shrink-0'} />
          <span className="text-xs font-medium text-foreground truncate">{activeScene.title}</span>
          <span
            className={`text-[10px] font-mono px-1.5 py-0.5 border shrink-0 ${
              activeScene.mode === 'img2threejs'
                ? 'border-amber-500/40 text-amber-300 bg-amber-500/10'
                : 'border-emerald-500/40 text-emerald-300 bg-emerald-500/10'
            }`}
          >
            {activeScene.mode === 'img2threejs' ? t.agent.threeModeImg2three : t.agent.threeModeText}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
          <div className="inline-flex items-center rounded-md border border-border/70 p-0.5 bg-[#0e0f12]">
            <button
              type="button"
              onClick={() => setViewMode('preview')}
              className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] rounded cursor-pointer transition-colors ${
                viewMode === 'preview' ? 'bg-emerald-500/20 text-emerald-300 font-medium' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Eye size={11} />
              <span>{isRtl ? 'المعاينة' : 'Preview'}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('code')}
              className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] rounded cursor-pointer transition-colors ${
                viewMode === 'code' ? 'bg-emerald-500/20 text-emerald-300 font-medium' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Code2 size={11} />
              <span>{isRtl ? 'الكود' : 'Code'}</span>
            </button>
          </div>

          <span className="text-[10px] font-mono text-muted-foreground">
            {(activeScene.parts || []).length} parts
          </span>

          {viewMode === 'preview' && (
            <>
              <button
                type="button"
                onClick={() => setWireframe((w) => !w)}
                className={`px-2 py-1 text-[11px] border rounded-md cursor-pointer transition-colors ${
                  wireframe
                    ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300'
                    : 'border-border/70 text-muted-foreground hover:text-foreground'
                }`}
              >
                Wireframe
              </button>
              <button
                type="button"
                onClick={handleResetCamera}
                className="px-2 py-1 text-[11px] border border-border/70 rounded-md text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
                title={isRtl ? 'إعادة ضبط الكاميرا' : 'Reset Camera'}
              >
                <RotateCcw size={11} />
              </button>
            </>
          )}
        </div>
      </div>

      {viewMode === 'code' ? (
        <div className="flex flex-col flex-1 min-h-[310px] bg-[#0b0d10]">
          <div className="px-3 py-1.5 border-b border-border/50 bg-[#101216] flex items-center justify-between gap-2 flex-wrap shrink-0">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCodeTab('react')}
                className={`px-2 py-0.5 text-[11px] rounded border cursor-pointer ${
                  codeTab === 'react'
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                    : 'border-border/60 text-muted-foreground hover:text-foreground'
                }`}
              >
                React / Three.js
              </button>
              <button
                type="button"
                onClick={() => setCodeTab('json')}
                className={`px-2 py-0.5 text-[11px] rounded border cursor-pointer ${
                  codeTab === 'json'
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                    : 'border-border/60 text-muted-foreground hover:text-foreground'
                }`}
              >
                {isRtl ? 'تحرير المشهد (JSON)' : 'Edit Scene (JSON)'}
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              {codeTab === 'json' && (
                <button
                  type="button"
                  onClick={handleApplyJson}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] rounded-md border border-emerald-500/50 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
                >
                  <Play size={11} />
                  <span>{isRtl ? 'تطبيق على المعاينة' : 'Apply'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] rounded-md border border-border/70 text-foreground/90 hover:bg-white/[0.06] cursor-pointer"
              >
                {copied ? <Check size={11} className="text-emerald-400" /> : <Copy size={11} />}
                <span>{copied ? (isRtl ? 'تم النسخ' : 'Copied') : (isRtl ? 'نسخ الكود' : 'Copy Code')}</span>
              </button>
            </div>
          </div>

          {jsonError && (
            <div className="px-3 py-1.5 bg-rose-500/10 border-b border-rose-500/30 text-[11px] text-rose-300 shrink-0">
              {jsonError}
            </div>
          )}

          {codeTab === 'react' ? (
            <pre
              dir="ltr"
              className="flex-1 overflow-auto p-3 text-[11px] leading-relaxed font-mono text-emerald-100/90 custom-scrollbar whitespace-pre"
            >
              {reactCode}
            </pre>
          ) : (
            <textarea
              dir="ltr"
              value={editableJson}
              onChange={(e) => setEditableJson(e.target.value)}
              spellCheck={false}
              className="flex-1 w-full min-h-[260px] p-3 bg-[#0b0d10] text-[11px] leading-relaxed font-mono text-sky-100/95 focus:outline-none resize-none custom-scrollbar"
            />
          )}
        </div>
      ) : (
        <div className="relative flex-1 min-h-[310px] h-[310px]">
          {webglError ? (
            <div className="p-4 text-xs text-amber-300 space-y-2 overflow-auto h-full">
              <div className="flex items-center gap-2 font-medium">
                <AlertTriangle size={14} />
                <span>{webglError}</span>
              </div>
              <pre dir="ltr" className="text-[11px] font-mono text-muted-foreground whitespace-pre-wrap">
                {JSON.stringify(activeScene.parts, null, 2)}
              </pre>
            </div>
          ) : (
            <div ref={containerRef} className="w-full h-full" />
          )}

          {activeScene.mode === 'img2threejs' && activeScene.tempImagePath && (
            <div className="absolute top-3 end-3 w-24 border border-border/80 bg-[#141414] rounded-lg overflow-hidden shadow-lg">
              <img
                src={activeScene.tempImagePath}
                alt={activeScene.title}
                className="w-full h-20 object-cover block"
              />
              <div className="px-1.5 py-0.5 text-[9px] font-mono text-muted-foreground truncate">
                procedural-generic
              </div>
            </div>
          )}
        </div>
      )}

      {activeScene.mode === 'img2threejs' && (
        <div className="shrink-0 border-t border-border/60 bg-[#141414] px-3 py-2.5 text-[11px] space-y-1.5 text-muted-foreground">
          {activeScene.sourceImageUrl && (
            <div className="flex items-baseline gap-1.5 min-w-0 flex-wrap">
              <span className="font-medium text-foreground/90 shrink-0">{t.agent.img2threeSourceLabel}</span>
              <a
                href={activeScene.sourceImageUrl}
                target="_blank"
                rel="noreferrer"
                dir="ltr"
                className="text-sky-400 hover:underline break-all font-mono text-[10px]"
              >
                {activeScene.sourceImageUrl}
              </a>
            </div>
          )}
          {activeScene.sourceLicenseStatus && (
            <div className="flex items-baseline gap-1.5 flex-wrap leading-relaxed">
              <span className="font-medium text-foreground/90 shrink-0">{t.agent.img2threeLicenseLabel}</span>
              <span className="whitespace-normal break-words">{activeScene.sourceLicenseStatus}</span>
            </div>
          )}
          {activeScene.occlusionLimitationNote && (
            <div className="flex items-start gap-1.5 text-amber-300/95 leading-relaxed">
              <Info size={12} className="shrink-0 mt-0.5" />
              <span className="whitespace-normal break-words">
                <strong className="font-medium">{t.agent.img2threeOcclusionLabel}</strong> {activeScene.occlusionLimitationNote}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
