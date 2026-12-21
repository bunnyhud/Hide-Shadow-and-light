import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { PlayerSkin } from '../shared/types';
import { buildCharacterRig } from '../game/models';
import { createProceduralTextures } from '../game/textures';

interface SkinPreviewProps {
  skin: PlayerSkin;
}

export function SkinPreview({ skin }: SkinPreviewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<THREE.Group | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const texRef = useRef<ReturnType<typeof createProceduralTextures> | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const isSw = (() => {
      try {
        const c = document.createElement('canvas');
        const gl = c.getContext('webgl2') || c.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const w = Math.max(180, el.clientWidth);
    const h = Math.max(220, el.clientHeight);
    const renderer = new THREE.WebGLRenderer({ antialias: !isSw, alpha: true });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.setPixelRatio(isSw ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    sceneRef.current = scene;
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(38, w / h, 0.1, 30);
    camera.position.set(0, 1.45, -3.55);
    camera.lookAt(0, 1.0, 0);

    const hemi = new THREE.HemisphereLight('#8cb2e0', '#18202c', 0.9);
    scene.add(hemi);
    const key = new THREE.DirectionalLight('#ffdfb0', 1.8);
    key.position.set(-2.5, 4, -3);
    scene.add(key);
    const rim = new THREE.DirectionalLight('#7cc4e8', 0.9);
    rim.position.set(3, 2, 2.5);
    scene.add(rim);

    const textures = createProceduralTextures(renderer.capabilities.getMaxAnisotropy());
    texRef.current = textures;

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.08, 0.14, 24),
      new THREE.MeshStandardMaterial({ color: 0x161d2a, roughness: 0.65, metalness: 0.25 }),
    );
    pedestal.position.y = -0.07;
    scene.add(pedestal);
    scene.environmentIntensity = 0.65;

    let frameId = 0;
    let rotY = 0.25;
    let disposed = false;

    const renderNow = () => {
      if (disposed) return;
      renderer.render(scene, camera);
    };

    const tick = () => {
      if (disposed) return;
      rotY += 0.008;
      if (rigRef.current) rigRef.current.rotation.y = rotY;
      renderNow();
      if (!isSw) {
        frameId = requestAnimationFrame(tick);
      }
    };

    requestRenderRef.current = renderNow;

    const rig = buildCharacterRig(skin, textures, false);
    rig.beamMesh.visible = true;
    rig.beamMat.uniforms.uOpacity.value = 0.14;
    rig.root.rotation.y = rotY;
    rigRef.current = rig.root;
    scene.add(rig.root);

    renderNow();
    if (!isSw) frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      textures.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const scene = sceneRef.current;
    const textures = texRef.current;
    if (!scene || !textures) return;
    if (rigRef.current) scene.remove(rigRef.current);
    const rig = buildCharacterRig(skin, textures, false);
    rig.beamMesh.visible = true;
    rig.beamMat.uniforms.uOpacity.value = 0.14;
    rig.root.rotation.y = 0.25;
    rigRef.current = rig.root;
    scene.add(rig.root);
    requestRenderRef.current?.();
  }, [skin]);

  return (
    <div
      ref={mountRef}
      className="w-full h-60 md:h-72 rounded-xl overflow-hidden bg-[#0c1220] border border-white/10"
      aria-label="Предпросмотр персонажа"
    />
  );
}
