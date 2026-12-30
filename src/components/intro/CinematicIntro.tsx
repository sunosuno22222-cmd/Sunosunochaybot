import gsap from 'gsap';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ACTIVE_MODEL_ID } from '../../config/models';
import { DogAiMark } from '../brand/DogAiMark';
import { buildDogAiSculpture, detectSoftwareWebGL } from '../three/DogAiSculpture';

interface CinematicIntroProps {
  onRevealWorkspace: () => void;
  onComplete: () => void;
}

/**
 * Fast, automatic first-session cinematic introduction (~1.7s) that opens the
 * procedural Three.js aperture around DOG AI and transitions directly into the
 * minimal chat screen without a skip button.
 */
const CinematicIntro: React.FC<CinematicIntroProps> = ({
  onRevealWorkspace,
  onComplete,
}) => {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const wordmarkWrapRef = useRef<HTMLDivElement | null>(null);
  const wordmarkRef = useRef<HTMLHeadingElement | null>(null);
  const modelLineRef = useRef<HTMLDivElement | null>(null);
  const markRef = useRef<HTMLDivElement | null>(null);
  const ruleLeftRef = useRef<HTMLDivElement | null>(null);
  const ruleRightRef = useRef<HTMLDivElement | null>(null);

  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const finishedRef = useRef(false);
  const revealedRef = useRef(false);

  const motionStateRef = useRef({
    spread: 0.08,
    ringScale: 0.62,
    energy: 0.72,
    introProgress: 0.25,
    camZ: 10.6,
    camY: 0.65,
  });

  const triggerReveal = useCallback(() => {
    if (revealedRef.current) return;
    revealedRef.current = true;
    onRevealWorkspace();
  }, [onRevealWorkspace]);

  const finishIntro = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    triggerReveal();
    onComplete();
  }, [onComplete, triggerReveal]);

  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x0b0b0d, 1);

    const width = Math.max(host.clientWidth, window.innerWidth);
    const height = Math.max(host.clientHeight, window.innerHeight);
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0b0d);
    scene.fog = new THREE.FogExp2(0x0b0b0d, 0.052);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 60);
    camera.position.set(0, motionStateRef.current.camY, motionStateRef.current.camZ);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.6);
    keyLight.position.set(5, 6, 7);
    scene.add(keyLight);

    const fillLight = new THREE.HemisphereLight(0xd8dce4, 0x0d0d10, 0.78);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xe4e4e7, 1.85);
    rimLight.position.set(-6, -3, -5);
    scene.add(rimLight);

    const rig = buildDogAiSculpture(renderer.capabilities.getMaxAnisotropy(), true);
    scene.add(rig.root);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let disposed = false;
    let frameId = 0;
    const clock = new THREE.Clock();

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const onResize = () => {
      if (disposed) return;
      const w = Math.max(host.clientWidth, 320);
      const h = Math.max(host.clientHeight, 240);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    window.addEventListener('resize', onResize);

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
      if (disposed) return;
      const delta = clock.getDelta();
      const elapsed = clock.getElapsedTime();
      const ms = motionStateRef.current;

      camera.position.z = THREE.MathUtils.damp(camera.position.z, ms.camZ, 8, Math.min(delta, 0.08));
      camera.position.y = THREE.MathUtils.damp(camera.position.y, ms.camY, 7, Math.min(delta, 0.08));
      camera.lookAt(0, 0, 0);

      rig.update(elapsed, delta, {
        spread: ms.spread,
        ringScale: ms.ringScale,
        energy: ms.energy,
        introProgress: ms.introProgress,
        tiltX: 0,
        tiltY: 0,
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
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      rig.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Crisp fast ~1.72s GSAP sequence that lands straight inside the app
  useEffect(() => {
    const ctx = gsap.context(() => {
      const ms = motionStateRef.current;
      const tl = gsap.timeline({
        defaults: { ease: 'expo.out' },
        onComplete: finishIntro,
      });

      gsap.set(markRef.current, { opacity: 0, scale: 0.7, rotate: -14 });
      gsap.set(wordmarkWrapRef.current, { clipPath: 'inset(0 50% 0 50%)', opacity: 0 });
      gsap.set(wordmarkRef.current, { letterSpacing: '0.32em', scale: 1.08 });
      gsap.set(modelLineRef.current, { opacity: 0, y: 8 });
      gsap.set([ruleLeftRef.current, ruleRightRef.current], { scaleX: 0, opacity: 0 });
      gsap.set(frameRef.current, { scale: 0.92, opacity: 0 });

      tl.to(
        ms,
        {
          camZ: 7.2,
          camY: 0,
          ringScale: 1.0,
          introProgress: 1.0,
          spread: 0.28,
          duration: 0.68,
        },
        0
      )
        .to(frameRef.current, { scale: 1, opacity: 1, duration: 0.42 }, 0.08)
        .to(markRef.current, { opacity: 1, scale: 1, rotate: 0, duration: 0.48 }, 0.14)
        .to([ruleLeftRef.current, ruleRightRef.current], { scaleX: 1, opacity: 1, duration: 0.44 }, 0.22)
        .to(wordmarkWrapRef.current, { clipPath: 'inset(0 0% 0 0%)', opacity: 1, duration: 0.52 }, 0.28)
        .to(wordmarkRef.current, { letterSpacing: '0.14em', scale: 1, duration: 0.56 }, 0.28)
        .to(modelLineRef.current, { opacity: 1, y: 0, duration: 0.36 }, 0.48)
        .to({}, { duration: 0.28 })
        .call(triggerReveal)
        .to(
          ms,
          {
            camZ: 2.1,
            spread: 1.55,
            ringScale: 2.35,
            energy: 1.45,
            duration: 0.58,
            ease: 'power4.inOut',
          },
          '>-0.06'
        )
        .to(
          [wordmarkWrapRef.current, markRef.current, modelLineRef.current, ruleLeftRef.current, ruleRightRef.current],
          { opacity: 0, scale: 1.07, duration: 0.32, ease: 'power3.in' },
          '<'
        )
        .to(
          frameRef.current,
          { scale: 1.18, opacity: 0, duration: 0.38, ease: 'power3.inOut' },
          '<'
        )
        .to(
          overlayRef.current,
          { opacity: 0, duration: 0.38, ease: 'power2.inOut' },
          '>-0.2'
        );
    }, overlayRef);

    return () => {
      ctx.revert();
    };
  }, [finishIntro, triggerReveal]);

  return (
    <div
      ref={overlayRef}
      role="presentation"
      aria-label="Abertura DOG AI"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#0b0b0d] text-[#f4f4f6]"
    >
      <div
        ref={canvasHostRef}
        className="absolute inset-0 h-full w-full"
        aria-hidden="true"
      />

      {webglUnavailable && (
        <div
          className="absolute inset-0 bg-[#0b0b0d]"
          aria-hidden="true"
        />
      )}

      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 50%, rgba(11,11,13,0.06) 0%, rgba(11,11,13,0.65) 72%, rgba(11,11,13,0.94) 100%)',
        }}
        aria-hidden="true"
      />

      <div
        ref={frameRef}
        className="pointer-events-none relative z-10 flex w-[min(90vw,560px)] flex-col items-center justify-center px-6 py-10"
      >
        <div ref={markRef} className="mb-4 text-[#f4f4f6]">
          <DogAiMark size={40} />
        </div>

        <div className="flex w-full items-center justify-center gap-4">
          <div
            ref={ruleLeftRef}
            className="h-px flex-1 origin-right bg-gradient-to-r from-transparent to-white/35"
            aria-hidden="true"
          />
          <div ref={wordmarkWrapRef} className="overflow-hidden">
            <h1
              ref={wordmarkRef}
              className="dog-metallic-text whitespace-nowrap font-display text-[clamp(2.2rem,6vw,4rem)] font-semibold leading-none tracking-[0.14em]"
            >
              DOG AI
            </h1>
          </div>
          <div
            ref={ruleRightRef}
            className="h-px flex-1 origin-left bg-gradient-to-l from-transparent to-white/35"
            aria-hidden="true"
          />
        </div>

        <div
          ref={modelLineRef}
          className="mt-4 flex items-center justify-center font-mono text-[11px] tracking-[0.14em] text-[#9b9fa9]"
        >
          <span>{ACTIVE_MODEL_ID}</span>
        </div>
      </div>
    </div>
  );
};

export default CinematicIntro;
