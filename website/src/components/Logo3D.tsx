"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { LOGO_URL, LOGO_MARK_URL } from "@/lib/spoonful-data";


const SLICES = 24;
const DEPTH = 0.45;

type BitmapLike = HTMLImageElement | ImageBitmap;

function imageSize(image: BitmapLike) {
  if (
    typeof HTMLImageElement !== "undefined" &&
    image instanceof HTMLImageElement
  ) {
    return { width: image.naturalWidth, height: image.naturalHeight };
  }
  return { width: image.width, height: image.height };
}

function removeBackground(img: BitmapLike): HTMLCanvasElement | null {
  const { width, height } = imageSize(img);
  if (!width || !height) return null;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(img, 0, 0);
  const px = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = px.data;

  const bR = d[0],
    bG = d[1],
    bB = d[2];

  for (let i = 0; i < d.length; i += 4) {
    const dist = Math.hypot(d[i] - bR, d[i + 1] - bG, d[i + 2] - bB);
    const a = Math.min(1, Math.max(0, (dist - 18) / 34));
    d[i + 3] = Math.round(a * 255);
  }
  ctx.putImageData(px, 0, 0);
  return canvas;
}

export function Logo3D({ className = "h-full w-full" }: { className?: string }) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [fallback, setFallback] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const mount = mountRef.current;
    if (!mount) return;

    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    let width = mount.clientWidth || 1;
    let height = mount.clientHeight || 1;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(0, 0, 6.2);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      console.warn("[Logo3D] static logo fallback: webgl renderer unavailable");
      setFallback(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    const canvas = renderer.domElement;
    canvas.style.touchAction = "pan-y";
    canvas.style.cursor = "grab";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.display = "block";
    mount.appendChild(canvas);

    scene.add(new THREE.AmbientLight(0xffffff, 1.0));

    const group = new THREE.Group();
    group.rotation.y = -0.45;
    group.rotation.x = 0;
    scene.add(group);

    const disposeQueue: (THREE.Texture | THREE.Material | THREE.BufferGeometry)[] = [];
    const geoQueue: THREE.BufferGeometry[] = [];

    let raf = 0;
    const fail = (reason: string) => {
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      console.warn("[Logo3D] static logo fallback:", reason);
      setFallback(true);
    };

    const loader = new THREE.TextureLoader();
    loader.crossOrigin = "anonymous";
    loader.load(
      LOGO_URL,
      (tex) => {
        try {
          const image = tex.image as BitmapLike | null;
          const processed = image ? removeBackground(image) : null;
          if (!image || !processed) {
            fail("logo bitmap could not be prepared");
            return;
          }

          const map = new THREE.CanvasTexture(processed);
          map.colorSpace = THREE.SRGBColorSpace;
          map.anisotropy = renderer.capabilities.getMaxAnisotropy();
          disposeQueue.push(map);

          const { width: bitmapWidth, height: bitmapHeight } = imageSize(image);
          const aspect = bitmapHeight > 0 ? bitmapWidth / bitmapHeight : 1;
          const h = 3.1;
          const w = h * aspect;
          const geo = new THREE.PlaneGeometry(w, h);
          geoQueue.push(geo);

          for (let i = 0; i < SLICES; i++) {
            const t = i / (SLICES - 1);
            const shade = 1 - Math.sin(t * Math.PI) * 0.22;
            const mat = new THREE.MeshBasicMaterial({
              map,
              side: THREE.DoubleSide,
              alphaTest: 0.4,
              color: new THREE.Color(shade, shade, shade),
            });
            disposeQueue.push(mat);
            const mesh = new THREE.Mesh(geo, mat);
            mesh.position.z = (t - 0.5) * DEPTH;
            group.add(mesh);
          }
        } catch (error) {
          fail("building the 3D slices failed: " + String(error));
        }
      },
      undefined,
      () => fail("logo image could not be loaded"),
    );

    let dragging = false;
    let lastX = 0;
    let rotY = group.rotation.y;
    let velY = 0;

    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      velY = 0;
      canvas.style.cursor = "grabbing";
    };

    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      rotY += dx * 0.009;
      velY = dx * 0.009;
    };

    const onUp = () => {
      dragging = false;
      canvas.style.cursor = "grab";
    };

    canvas.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);

    const onResize = () => {
      if (!mount) return;
      width = mount.clientWidth || 1;
      height = mount.clientHeight || 1;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    };
    window.addEventListener("resize", onResize);

    const onContextLost = (event: Event) => {
      event.preventDefault();
      fail("webgl context lost");
    };
    canvas.addEventListener("webglcontextlost", onContextLost);

    const animate = () => {
      if (!dragging) {
        rotY += velY;
        rotY += 0.0003;
        velY *= 0.95;
      }
      group.rotation.y = rotY;
      group.rotation.x = 0;
      renderer.render(scene, camera);
      raf = requestAnimationFrame(animate);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("resize", onResize);
      geoQueue.forEach((g) => g.dispose());
      disposeQueue.forEach((obj) => obj.dispose());
      renderer.dispose();
      if (canvas.parentNode === mount) {
        mount.removeChild(canvas);
      }
    };
  }, []);

  return (
    <div className={className}>
      <div
        ref={mountRef}
        className={fallback ? "hidden h-full w-full" : "h-full w-full"}
      />
      {fallback && (
        <img
          src={LOGO_MARK_URL}
          alt="Spoonful Logo"
          className="h-full w-full object-contain p-6"
        />
      )}
    </div>
  );
}

export function BrandMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <span
      className={`inline-grid place-items-center overflow-hidden rounded-xl border border-line bg-surface ${className}`}
    >
      <img
        src={LOGO_MARK_URL}
        alt="Spoonful Logo"
        className="h-[78%] w-[78%] object-contain"
      />
    </span>
  );
}

export default Logo3D;
