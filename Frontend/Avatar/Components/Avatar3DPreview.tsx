import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { AvatarAppearance } from '../../../Shared/Models/AvatarModels.js';
import { buildHumanAvatarRig } from '../../../GameClient/Characters/HumanAvatarMeshBuilder.js';

interface Props {
  appearance: AvatarAppearance;
  animationState: 'IDLE' | 'WALKING' | 'RUNNING' | 'JUMPING' | 'VICTORY';
  cameraAngle: 'FRONT' | 'SIDE' | 'BACK';
  zoom: number;
}

export const Avatar3DPreview: React.FC<Props> = ({ appearance, animationState, cameraAngle, zoom }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const yawRef = useRef(0);
  const animRef = useRef(animationState);
  const zoomRef = useRef(zoom);

  animRef.current = animationState;
  zoomRef.current = zoom;

  useEffect(() => {
    if (cameraAngle === 'FRONT') yawRef.current = 0;
    if (cameraAngle === 'SIDE') yawRef.current = Math.PI / 2;
    if (cameraAngle === 'BACK') yawRef.current = Math.PI;
  }, [cameraAngle]);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0c111d');

    const w = el.clientWidth || 420;
    const h = el.clientHeight || 480;
    const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 50);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    el.innerHTML = '';
    el.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight('#c7d2fe', 0.9));
    const keyLight = new THREE.DirectionalLight('#fff2d6', 1.6);
    keyLight.position.set(3, 5, 4);
    keyLight.castShadow = true;
    scene.add(keyLight);

    const rimLight = new THREE.PointLight('#d4a34f', 2.0, 12);
    rimLight.position.set(-2.5, 2.5, -2.5);
    scene.add(rimLight);

    // Ancient stone pedestal
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.15, 0.25, 24),
      new THREE.MeshStandardMaterial({ color: '#2b2620', roughness: 0.85, metalness: 0.2 }),
    );
    pedestal.position.y = -0.125;
    pedestal.receiveShadow = true;
    scene.add(pedestal);

    const rig = buildHumanAvatarRig(appearance);
    scene.add(rig.root);

    let dragging = false;
    let lastX = 0;
    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      yawRef.current += (e.clientX - lastX) * 0.012;
      lastX = e.clientX;
    };
    const onUp = () => {
      dragging = false;
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    const clock = new THREE.Clock();
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const t = clock.getElapsedTime();
      rig.root.rotation.y = yawRef.current;
      rig.animate(t, animRef.current);

      const dist = 4.2 - zoomRef.current * 1.4;
      camera.position.set(0, 1.25, dist);
      camera.lookAt(0, 1.05, 0);
      renderer.render(scene, camera);
    };
    tick();

    return () => {
      cancelAnimationFrame(raf);
      renderer.domElement.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      renderer.dispose();
    };
  }, [appearance]);

  return (
    <div
      ref={mountRef}
      className="w-full h-full min-h-[360px] rounded-xl overflow-hidden cursor-grab active:cursor-grabbing border border-amber-500/30"
      title="Drag to rotate your 3D avatar"
    />
  );
};
