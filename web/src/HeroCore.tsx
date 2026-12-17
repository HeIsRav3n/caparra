import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

/**
 * The glass escrow core. Lazy loaded with the hero only, so Three.js never
 * sits in the path of a financial action. Two curved metallic forms circle a
 * luminous core inside a translucent glass shell, lit cobalt and ice.
 *
 * Fallbacks are first class: reduced motion, missing WebGL, or any setup
 * failure renders the still SVG core instead. Pixel ratio is capped, the
 * scene pauses off screen, and everything disposes on unmount.
 */

function StaticCore() {
  return (
    <svg viewBox="0 0 320 320" aria-hidden="true">
      <circle className="core-shell" cx="160" cy="160" r="118" />
      <path className="core-form-a" d="M197 104 A80 80 0 1 0 197 216" fill="none" strokeWidth="30" strokeLinecap="round" />
      <path className="core-form-b" d="M123 216 A80 80 0 1 0 123 104" fill="none" strokeWidth="30" strokeLinecap="round" />
      <circle className="core-glow" cx="160" cy="160" r="34" />
      <circle className="core-centre" cx="160" cy="160" r="15" />
    </svg>
  );
}

function webglAvailable(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl2") || canvas.getContext("webgl")),
    );
  } catch {
    return false;
  }
}

export default function HeroCore() {
  const hostRef = useRef<HTMLDivElement>(null);
  const [still, setStill] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !webglAvailable()) {
      setStill(true);
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setStill(true);
      return;
    }

    const light = () => document.documentElement.getAttribute("data-theme") === "light";
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 50);
    camera.position.set(0, 0.4, 7.4);
    camera.lookAt(0, 0, 0);

    const group = new THREE.Group();
    scene.add(group);

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    // Translucent glass shell.
    const shellMaterial = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x9fd4ee,
        transparent: true,
        opacity: light() ? 0.1 : 0.16,
        roughness: 0.06,
        metalness: 0,
        clearcoat: 1,
        clearcoatRoughness: 0.12,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const shell = new THREE.Mesh(track(new THREE.IcosahedronGeometry(2.08, 5)), shellMaterial);
    group.add(shell);

    const edgeMaterial = track(
      new THREE.LineBasicMaterial({ color: 0x83d7f2, transparent: true, opacity: 0.08 }),
    );
    const edges = new THREE.LineSegments(
      track(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(2.1, 2))),
      edgeMaterial,
    );
    group.add(edges);

    // Two curved metallic forms, the two parties around the passage.
    const arcGeometry = track(new THREE.TorusGeometry(1.42, 0.27, 36, 140, Math.PI * 1.08));
    const cobaltMaterial = track(
      new THREE.MeshStandardMaterial({ color: 0x668bff, metalness: 0.88, roughness: 0.24 }),
    );
    const iceMaterial = track(
      new THREE.MeshStandardMaterial({ color: 0x83d7f2, metalness: 0.88, roughness: 0.2 }),
    );
    const formA = new THREE.Mesh(arcGeometry, cobaltMaterial);
    formA.rotation.z = Math.PI * 0.96;
    formA.position.x = -0.34;
    const formB = new THREE.Mesh(arcGeometry, iceMaterial);
    formB.rotation.z = Math.PI * 1.96;
    formB.position.x = 0.34;
    const forms = new THREE.Group();
    forms.add(formA, formB);
    forms.rotation.x = 0.42;
    forms.rotation.y = -0.18;
    group.add(forms);

    // Luminous core.
    const coreMaterial = track(
      new THREE.MeshStandardMaterial({
        color: 0x55c99a,
        emissive: 0x2fae7f,
        emissiveIntensity: 1.15,
        roughness: 0.3,
        metalness: 0.1,
      }),
    );
    const core = new THREE.Mesh(track(new THREE.SphereGeometry(0.34, 48, 48)), coreMaterial);
    group.add(core);

    const haloMaterial = track(
      new THREE.MeshBasicMaterial({ color: 0x55c99a, transparent: true, opacity: 0.14, depthWrite: false }),
    );
    const halo = new THREE.Mesh(track(new THREE.SphereGeometry(0.58, 32, 32)), haloMaterial);
    group.add(halo);

    const ambient = new THREE.AmbientLight(0xbfd2ff, light() ? 1.15 : 0.55);
    scene.add(ambient);
    const cobaltLight = new THREE.PointLight(0x668bff, 60, 30);
    cobaltLight.position.set(-4.5, 3.2, 4.5);
    scene.add(cobaltLight);
    const iceLight = new THREE.PointLight(0x83d7f2, 46, 30);
    iceLight.position.set(4.5, -2.6, 4);
    scene.add(iceLight);
    const coreLight = new THREE.PointLight(0x55c99a, 16, 9);
    scene.add(coreLight);

    renderer.setClearColor(0x000000, 0);
    host.appendChild(renderer.domElement);
    renderer.domElement.setAttribute("aria-hidden", "true");

    const resize = () => {
      const size = Math.max(200, Math.min(host.clientWidth, host.clientHeight || host.clientWidth));
      const cap = window.innerWidth < 640 ? 1.5 : 1.75;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
      renderer.setSize(size, size, false);
      camera.aspect = 1;
      camera.updateProjectionMatrix();
    };
    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);

    let pointerX = 0;
    let pointerY = 0;
    const onPointer = (event: PointerEvent) => {
      const rect = host.getBoundingClientRect();
      pointerX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
      pointerY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
    };
    const finePointer = window.matchMedia("(pointer: fine)").matches;
    if (finePointer) host.addEventListener("pointermove", onPointer);

    const themeObserver = new MutationObserver(() => {
      shellMaterial.opacity = light() ? 0.1 : 0.16;
      ambient.intensity = light() ? 1.15 : 0.55;
    });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    let running = true;
    let raf = 0;
    const clock = new THREE.Clock();
    const render = () => {
      if (!running) return;
      raf = window.requestAnimationFrame(render);
      const t = clock.getElapsedTime();
      group.rotation.y = Math.sin(t * 0.24) * 0.42 + pointerX * 0.18;
      group.rotation.x = Math.sin(t * 0.18) * 0.1 - pointerY * 0.1;
      forms.rotation.z = t * 0.07;
      shell.rotation.y = -t * 0.045;
      edges.rotation.y = -t * 0.045;
      const pulse = 1 + Math.sin(t * 1.7) * 0.05;
      core.scale.setScalar(pulse);
      halo.scale.setScalar(1 + Math.sin(t * 1.7) * 0.1);
      coreLight.intensity = 15 + Math.sin(t * 1.7) * 3.5;
      renderer.render(scene, camera);
    };
    render();

    const intersection = new IntersectionObserver(
      (entries) => {
        const visible = entries[0]?.isIntersecting ?? true;
        if (visible && !running) {
          running = true;
          clock.start();
          render();
        } else if (!visible && running) {
          running = false;
          window.cancelAnimationFrame(raf);
        }
      },
      { threshold: 0.02 },
    );
    intersection.observe(host);

    const onVisibility = () => {
      if (document.hidden && running) {
        running = false;
        window.cancelAnimationFrame(raf);
      } else if (!document.hidden && !running) {
        running = true;
        clock.start();
        render();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      running = false;
      window.cancelAnimationFrame(raf);
      intersection.disconnect();
      resizeObserver.disconnect();
      themeObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      if (finePointer) host.removeEventListener("pointermove", onPointer);
      for (const item of disposables) item.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return (
    <div
      ref={hostRef}
      className="hero-core"
      role="img"
      aria-label="Glass escrow core. Two curved metallic forms circle a luminous centre inside a translucent shell."
    >
      {still ? <StaticCore /> : null}
    </div>
  );
}
