import { useEffect, useRef } from "react";
import * as THREE from "three";

export type Scene3DProps = {
  /** hero: floating video frames around a core. ambient: quiet page backdrop. orb: small progress spinner. */
  variant: "hero" | "ambient" | "orb";
  /** Spin multiplier, read every frame (the orb speeds up as a job progresses). */
  speed?: number;
  className?: string;
};

const themeColor = (name: string, fallback: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

function lines(geometry: THREE.BufferGeometry, color: string, opacity: number, edgesOnly = false) {
  const shape = edgesOnly ? new THREE.EdgesGeometry(geometry) : new THREE.WireframeGeometry(geometry);
  geometry.dispose();
  return new THREE.LineSegments(shape, new THREE.LineBasicMaterial({ color, transparent: true, opacity }));
}

function particles(count: number, spread: number, color: string, opacity: number) {
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < positions.length; i++) positions[i] = (Math.random() - 0.5) * spread;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  return new THREE.Points(geometry, new THREE.PointsMaterial({ color, size: 0.04, transparent: true, opacity, depthWrite: false }));
}

/** Decorative WebGL scene. Draws nothing when WebGL is missing, and a single still frame under reduced motion. */
export default function Scene3D({ variant, speed = 1, className }: Scene3DProps) {
  const host = useRef<HTMLDivElement>(null);
  const speedRef = useRef(speed);
  useEffect(() => { speedRef.current = speed; }, [speed]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.domElement.style.cssText = "display:block;width:100%;height:100%";
    el.appendChild(renderer.domElement);

    const action = themeColor("--primary", "#ff7849");
    const progress = themeColor("--color-beam", "#3ee0cf");
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
    camera.position.z = variant === "orb" ? 4.2 : 7;
    const root = new THREE.Group();
    scene.add(root);
    const ticks: ((t: number, k: number) => void)[] = [];
    let core: THREE.Object3D | null = null;

    if (variant === "orb") {
      const shell = lines(new THREE.IcosahedronGeometry(1, 1), action, 0.95);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.03, 8, 64), new THREE.MeshBasicMaterial({ color: progress }));
      root.add(shell, ring);
      ticks.push((t, k) => {
        shell.rotation.set(t * 0.5 * k, t * 0.8 * k, 0);
        ring.rotation.set(Math.PI / 2 + Math.sin(t * 0.9) * 0.5, t * 0.6 * k, 0);
      });
    } else if (variant === "ambient") {
      const dust = particles(450, 18, progress, 0.45);
      const knot = lines(new THREE.TorusKnotGeometry(2.2, 0.5, 90, 10), action, 0.1);
      knot.position.set(4, -0.5, -2);
      root.add(dust, knot);
      ticks.push((t) => {
        dust.rotation.y = t * 0.02;
        knot.rotation.set(t * 0.05, t * 0.08, 0);
      });
    } else {
      const dust = particles(900, 16, progress, 0.7);
      const inner = lines(new THREE.IcosahedronGeometry(1.5, 1), action, 0.5);
      const outer = lines(new THREE.IcosahedronGeometry(2.4, 0), progress, 0.18);
      core = new THREE.Group().add(inner, outer);
      root.add(dust, core);
      ticks.push((t) => {
        dust.rotation.y = t * 0.03;
        inner.rotation.set(t * 0.15, t * 0.2, 0);
        outer.rotation.set(-t * 0.08, -t * 0.1, 0);
      });
      // Floating 9:16 frames: the product is vertical video, so the scene is made of them.
      for (let i = 0; i < 16; i++) {
        const color = i % 3 === 0 ? progress : action;
        const frame = new THREE.Group().add(
          lines(new THREE.PlaneGeometry(0.72, 1.28), color, 0.7, true),
          new THREE.Mesh(new THREE.PlaneGeometry(0.72, 1.28), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.06, side: THREE.DoubleSide, depthWrite: false })),
        );
        const angle = (i / 16) * Math.PI * 2;
        const radius = 3.2 + Math.random() * 3;
        const y = (Math.random() - 0.5) * 5;
        frame.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius - 1);
        frame.rotation.y = Math.random() * Math.PI;
        root.add(frame);
        ticks.push((t) => {
          frame.position.y = y + Math.sin(t * 0.6 + i) * 0.25;
          frame.rotation.y += 0.003 * (i % 2 ? 1 : -1);
        });
      }
    }

    const pointer = { x: 0, y: 0 };
    const onPointer = (e: PointerEvent) => {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const clock = new THREE.Clock();
    let visible = true;
    let frameId = 0;
    const draw = () => {
      const t = clock.getElapsedTime();
      for (const tick of ticks) tick(t, speedRef.current);
      if (variant !== "orb") {
        root.rotation.y += (pointer.x * 0.35 - root.rotation.y) * 0.04;
        root.rotation.x += (pointer.y * 0.2 - root.rotation.x) * 0.04;
      }
      renderer.render(scene, camera);
    };
    const loop = () => {
      frameId = requestAnimationFrame(loop);
      if (visible && !document.hidden) draw();
    };
    const resize = new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = el;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      // On wide heroes the core sits behind the demo reel on the right, clear of the headline.
      if (core) core.position.x = w / h > 1.2 ? 2.8 : 0;
      if (still) draw();
    });
    resize.observe(el);
    const onScreen = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
    onScreen.observe(el);
    if (!still) {
      window.addEventListener("pointermove", onPointer, { passive: true });
      loop();
    }

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("pointermove", onPointer);
      resize.disconnect();
      onScreen.disconnect();
      scene.traverse((node) => {
        const drawable = node as THREE.Mesh;
        drawable.geometry?.dispose();
        (drawable.material as THREE.Material | undefined)?.dispose();
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [variant]);

  return <div ref={host} className={className} aria-hidden />;
}
