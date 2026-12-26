import * as T from "three";
import React, { useEffect, useRef } from "react";
export function Terrain({ surface, field, boost, onFailure }) {
  const host = useRef();
  useEffect(() => {
    const box = host.current;
    let done = false,
      renderer,
      observer,
      frame,
      texture,
      mesh;
    const canvas = document.createElement("canvas");
    async function start() {
      const resp = await fetch("/dem.bin");
      if (!resp.ok) throw Error("DSM");
      const dem = new Float32Array(await resp.arrayBuffer());
      if (done) return;
      renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      box.appendChild(canvas);
      const scene = new T.Scene(),
        camera = new T.PerspectiveCamera(44, 1, 1, 6000);
      const geo = new T.PlaneGeometry(1024, 1024, 255, 255);
      for (let i = 0; i < 65536; i++)
        geo.attributes.position.setZ(i, ((dem[i] - 986) / 10) * boost);
      geo.computeVertexNormals();
      texture = new T.CanvasTexture(surface);
      texture.colorSpace = T.SRGBColorSpace;
      texture.anisotropy = Math.min(
        8,
        renderer.capabilities.getMaxAnisotropy(),
      );
      mesh = new T.Mesh(
        geo,
        new T.MeshBasicMaterial({ map: texture, side: T.DoubleSide }),
      );
      scene.add(mesh);
      let yaw = 0.28,
        angle = 0.86,
        radius = 520,
        last;
      const draw = () => {
        if (done) return;
        const w = box.clientWidth,
          h = box.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        const x = field.x - 512,
          y = 512 - field.y;
        camera.position.set(
          x + radius * Math.sin(yaw) * Math.sin(angle),
          y - radius * Math.cos(yaw) * Math.sin(angle),
          radius * Math.cos(angle),
        );
        camera.up.set(0, 0, 1);
        camera.lookAt(x, y, 0);
        renderer.render(scene, camera);
      };
      observer = new ResizeObserver(draw);
      observer.observe(box);
      canvas.onpointerdown = (e) => {
        canvas.setPointerCapture(e.pointerId);
        last = e;
      };
      canvas.onpointermove = (e) => {
        if (!last) return;
        yaw += (e.clientX - last.clientX) * 0.007;
        angle = Math.max(
          0.06,
          Math.min(1.35, angle + 0.005 * (e.clientY - last.clientY)),
        );
        last = e;
        draw();
      };
      canvas.onlostpointercapture = () => (last = null);
      canvas.onwheel = (e) => {
        e.preventDefault();
        radius = Math.max(125, Math.min(1100, radius + e.deltaY * 0.4));
        draw();
      };
      draw();
    }
    start().catch(() => {
      if (!done) onFailure();
    });
    return () => {
      done = true;
      observer?.disconnect();
      cancelAnimationFrame(frame);
      mesh?.geometry.dispose();
      mesh?.material.dispose();
      texture?.dispose();
      renderer?.dispose();
      canvas.remove();
    };
  }, [surface, field, boost]);
  return <div ref={host} className="terrain" />;
}
