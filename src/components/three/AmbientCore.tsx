import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { ThemeMode } from '../../types/chat';
import { DogAiMark } from '../brand/DogAiMark';
import { buildDogAiSculpture, detectSoftwareWebGL } from './DogAiSculpture';

interface AmbientCoreProps {
  theme: ThemeMode;
  isActive?: boolean;
  className?: string;
}

const AmbientCore: React.FC<AmbientCoreProps> = ({
  theme,
  isActive = false,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const activeRef = useRef(isActive);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    activeRef.current = isActive;
  }, [isActive]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isDark = theme === 'dark';
    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setFallback(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = isDark ? 1.15 : 1.0;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);

    const width = Math.max(container.clientWidth, 160);
    const height = Math.max(container.clientHeight, 160);
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 40);
    camera.position.set(0, 0, 7.6);

    const keyLight = new THREE.DirectionalLight(0xffffff, isDark ? 2.4 : 2.1);
    keyLight.position.set(4, 5, 6);
    scene.add(keyLight);

    const fillLight = new THREE.HemisphereLight(0xe5e7eb, 0x18181b, isDark ? 0.9 : 1.2);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xd4d4d8, isDark ? 1.5 : 0.9);
    rimLight.position.set(-5, -2, -4);
    scene.add(rimLight);

    const rig = buildDogAiSculpture(renderer.capabilities.getMaxAnisotropy(), isDark);
    rig.root.scale.setScalar(0.95);
    scene.add(rig.root);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let disposed = false;
    let contextLost = false;
    let frameId = 0;
    const clock = new THREE.Clock();

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      setFallback(true);
    };
    const handleContextRestored = () => {
      contextLost = false;
      setFallback(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const handlePointerMove = (event: PointerEvent) => {
      const nx = (event.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      const ny = (event.clientY / Math.max(window.innerHeight, 1)) * 2 - 1;
      pointerRef.current.x = THREE.MathUtils.clamp(ny, -1, 1);
      pointerRef.current.y = THREE.MathUtils.clamp(nx, -1, 1);
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    const handleResize = () => {
      if (disposed) return;
      const nextW = Math.max(container.clientWidth, 120);
      const nextH = Math.max(container.clientHeight, 120);
      camera.aspect = nextW / nextH;
      camera.updateProjectionMatrix();
      renderer.setSize(nextW, nextH, false);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed || contextLost) return;
      const delta = clock.getDelta();
      const elapsed = clock.getElapsedTime();
      rig.update(elapsed, delta, {
        spread: activeRef.current ? 0.52 : 0.2,
        ringScale: 1,
        energy: activeRef.current ? 0.72 : 0.14,
        introProgress: 1,
        tiltX: pointerRef.current.x,
        tiltY: pointerRef.current.y,
      });
      renderer.render(scene, camera);
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('pointermove', handlePointerMove);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      rig.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [theme]);

  if (fallback) {
    return (
      <div className={`flex items-center justify-center ${className}`}>
        <div className="flex h-28 w-28 items-center justify-center rounded-full border border-border-strong bg-surface">
          <DogAiMark size={52} className="text-ink" />
        </div>
      </div>
    );
  }

  return <div ref={containerRef} className={`pointer-events-none select-none ${className}`} aria-hidden="true" />;
};

export default AmbientCore;
