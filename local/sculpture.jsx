import React, { useEffect, useRef, useState } from "react";
import * as T from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RotateCw, Pause, Play } from "lucide-react";
const PI = Math.PI;
const V = (x, y, z) => new T.Vector3(x, y, z);
export function Sculpture({ ar, chapter }) {
  const mount = useRef(),
    stage = useRef(chapter),
    spin = useRef(true),
    turn = useRef(0);
  const [moving, run] = useState(
      () => !matchMedia("(prefers-reduced-motion: reduce)").matches,
    ),
    [failed, fail] = useState(false);
  stage.current = chapter;
  spin.current = moving;
  useEffect(() => {
    const node = mount.current;
    let renderer;
    try {
      renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
    } catch {
      fail(true);
      return;
    }
    const canvas = renderer.domElement;
    node.appendChild(canvas);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    const scene = new T.Scene(),
      camera = new T.OrthographicCamera(-3, 3, 3, -3, 0.1, 60);
    const room = new RoomEnvironment(),
      pm = new T.PMREMGenerator(renderer),
      env = pm.fromScene(room, 0.03);
    scene.environment = env.texture;
    scene.environmentIntensity = 0.66;
    room.dispose();
    pm.dispose();
    function group(parent, x = 0, y = 0, z = 0) {
      const g = new T.Group();
      parent.add(g);
      g.position.set(x, y, z);
      return g;
    }
    const subject = group(scene),
      field = group(subject, 0, -1.17),
      plant = group(subject, 0, -0.89),
      sat = group(subject, -0.57, 1.92, -0.27);
    function light(c, x, y, z, p) {
      const l = new T.DirectionalLight(c, p);
      l.position.set(x, y, z);
      scene.add(l);
    }
    light(0xcaff6d, -6, 1, -3, 4.8);
    light(0xbaffff, 5, 3, -2, 5.9);
    light(0xfff3ce, -4, 6, 2, 2);
    const mat = (color, metalness = 0.55, roughness = 0.32, opt = {}) =>
      new T.MeshStandardMaterial({ color, metalness, roughness, ...opt });
    const metal = mat(0xbdccc9, 0.95, 0.24),
      ink = mat(0x11201e, 0.84, 0.28),
      ivory = mat(0xf0fcf7, 0.35, 0.26),
      gold = mat(0xc19542, 0.79, 0.26),
      solar = mat(0x10234a, 0.7, 0.25),
      mint = mat(0xaeff53, 0.1, 0.28, {
        emissive: 0x89fc29,
        emissiveIntensity: 1.3,
      });
    function mesh(p, geo, m, x = 0, y = 0, z = 0) {
      const o = new T.Mesh(geo, m);
      o.position.set(x, y, z);
      p.add(o);
      return o;
    }
    const box = (p, w, h, d, m, x = 0, y = 0, z = 0, r = 0) =>
      mesh(
        p,
        r ? new RoundedBoxGeometry(w, h, d, 3, r) : new T.BoxGeometry(w, h, d),
        m,
        x,
        y,
        z,
      );
    const disk = (p, r, h, m, y) =>
      mesh(p, new T.CylinderGeometry(r, r, h, 96), m, 0, y);
    function ring(p, r, y, m, t = 0.012) {
      const a = mesh(p, new T.TorusGeometry(r, t, 8, 128), m, 0, y);
      a.rotation.x = PI / 2;
      return a;
    }
    function tube(p, points, m, r = 0.012) {
      return mesh(
        p,
        new T.TubeGeometry(new T.CatmullRomCurve3(points), 20, r, 6, false),
        m,
      );
    }
    const image = new T.TextureLoader().load("/media/21.webp", () => {
      dirty = true;
    });
    image.colorSpace = T.SRGBColorSpace;
    image.anisotropy = 4;
    disk(field, 1.87, 0.26, ink, -0.23);
    disk(field, 1.8, 0.18, metal, -0.08);
    ring(field, 1.87, -0.18, metal, 0.025);
    ring(field, 1.8, -0.055, mint, 0.014);
    disk(field, 1.76, 0.17, ink, 0.08);
    const face = mesh(
      field,
      new T.CircleGeometry(1.71, 120),
      mat(0xffffff, 0, 0.74, { map: image }),
      0,
      0.17,
    );
    face.rotation.x = -PI / 2;
    ring(field, 1.735, 0.17, gold, 0.018);
    for (let i = 0; i < 60; i++) {
      let a = (2 * PI * i) / 60;
      const o = box(
        field,
        0.036,
        0.07,
        0.015,
        i % 5 ? metal : mint,
        1.87 * Math.cos(a),
        -0.26,
        1.87 * Math.sin(a),
      );
      o.rotation.y = PI / 2 - a;
    }
    const chip = group(plant);
    box(chip, 1.1, 0.17, 1.1, ink, 0, 0, 0, 0.055);
    box(chip, 0.89, 0.11, 0.89, metal, 0, 0.09, 0, 0.04);
    box(chip, 0.8, 0.04, 0.8, ink, 0, 0.15, 0, 0.02);
    for (let k = 0; k < 4; k++) {
      const pins = group(chip);
      pins.rotation.y = (k * PI) / 2;
      for (let j = -4; j <= 4; j++) {
        box(pins, 0.049, 0.045, 0.18, gold, 0.103 * j, 0.005, 0.56);
        if (j % 2 === 0) {
          const a = 0.103 * j,
            b = 0.188 * j,
            d = 1.25 - 0.04 * Math.abs(j);
          tube(
            pins,
            [V(a, 0, 0.63), V(a, 0, 0.79), V(b, 0, 0.98), V(b, 0, d)],
            j === 0 ? mint : gold,
            0.01,
          );
          mesh(pins, new T.SphereGeometry(0.033, 10, 8), mint, b, 0, d);
        }
      }
    }
    // Curved leaf blades, raised midribs and paired secondary veins.
    const vein = mat(0xa5d657, 0.08, 0.4, { side: T.DoubleSide }),
      stem = mat(0x458320, 0.1, 0.55);
    tube(
      plant,
      [V(0, 0.16, 0), V(0.04, 0.55, 0), V(-0.07, 1.05, 0), V(0.06, 1.43, 0.01)],
      stem,
      0.042,
    );
    function leaf(angle, start, length, width, up, bow, tint) {
      const g = group(plant, 0, start);
      g.rotation.y = angle;
      const surface = (t, u) => {
        const shape = Math.sin(PI * t) ** 0.86;
        return V(
          t * length,
          up * t + shape * (bow + u * u * 0.095) + 0.04 * u * Math.sin(t * 4),
          u * width * shape,
        );
      };
      const geo = new T.BufferGeometry(),
        pos = [],
        indices = [],
        cols = [];
      for (let i = 0; i <= 40; i++)
        for (let j = 0; j <= 16; j++) {
          const t = i / 40,
            u = j / 8 - 1,
            v = surface(t, u);
          pos.push(...v.toArray());
          const strength =
            0.48 +
            0.44 * t +
            0.13 * Math.abs(u) +
            0.065 * Math.cos((t - Math.abs(u) * 0.11) * PI * 18);
          cols.push(...new T.Color(tint).multiplyScalar(strength).toArray());
          let a = i * 17 + j;
          if (i < 40 && j < 16)
            indices.push(a, a + 1, a + 17, a + 17, a + 1, a + 18);
        }
      geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute("color", new T.Float32BufferAttribute(cols, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      mesh(
        g,
        geo,
        mat(0xffffff, 0.08, 0.37, {
          vertexColors: true,
          side: T.DoubleSide,
          emissive: 0x0a2703,
        }),
      );
      const line = (t, u) => surface(t, u).add(V(0, 0.011, 0));
      tube(
        g,
        Array.from({ length: 16 }, (_, i) => line(i / 15, 0)),
        vein,
        0.011,
      );
      for (let i = 1; i < 9; i++)
        for (const s of [-1, 1])
          tube(
            g,
            [
              line(i / 11, 0),
              line(i / 11 + 0.035, 0.38 * s),
              line(i / 11 + 0.127, 0.96 * s),
            ],
            vein,
            0.0034,
          );
    }
    leaf(0.25, 0.35, 1.32, 0.38, 0.19, 0.38, 0x74bf31);
    leaf(3.56, 0.43, 1.19, 0.39, 0.29, 0.34, 0x419a23);
    leaf(-1.72, 0.54, 1.16, 0.32, 0.31, 0.38, 0x96d641);
    leaf(2.15, 0.62, 1, 0.29, 0.27, 0.35, 0x459c30);
    leaf(-0.44, 0.93, 0.9, 0.34, 0.55, 0.24, 0x91cf24);
    leaf(3.18, 1.06, 0.88, 0.25, 0.38, 0.22, 0x66c32c);
    leaf(-1.1, 1.28, 0.37, 0.225, 0.55, 0.084, 0xc5f145);
    sat.rotation.set(0.21, -0.31, 0.28);
    box(sat, 0.85, 0.67, 0.71, ivory, 0, 0, 0, 0.1);
    box(sat, 0.89, 0.095, 0.75, gold, 0, 0.19, 0, 0.022);
    box(sat, 3.94, 0.078, 0.083, metal);
    for (const dir of [-1, 1]) {
      const wing = group(sat, dir * 1.32, 0);
      wing.rotation.x = -0.18;
      box(wing, 1.36, 0.62, 0.06, gold);
      box(wing, 1.33, 0.586, 0.07, solar);
      for (let k = -5; k <= 5; k++)
        box(wing, k % 3 ? 0.006 : 0.015, 0.588, 0.078, metal, k * 0.11);
      for (let k = -2; k <= 2; k++)
        box(wing, 1.33, 0.006, 0.076, metal, 0, k * 0.099);
    }
    disk(sat, 0.25, 0.26, ink, -0.388);
    disk(sat, 0.26, 0.058, metal, -0.48);
    disk(sat, 0.18, 0.05, mint, -0.52);
    disk(sat, 0.21, 0.12, metal, 0.39);
    const lens = group(sat, 0, -0.075, 0.35);
    lens.rotation.x = PI / 2;
    disk(lens, 0.214, 0.11, metal, 0);
    disk(lens, 0.17, 0.1, ink, 0.063);
    disk(lens, 0.089, 0.04, solar, 0.123);
    ring(lens, 0.12, 0.124, mint, 0.007);
    const scan = mesh(
      subject,
      new T.CylinderGeometry(0.085, 0.64, 1.29, 48, 1, true),
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
        vertexShader:
          "varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
        fragmentShader:
          "varying vec2 v;void main(){gl_FragColor=vec4(.43,1.,.39,.035+.19*pow(v.y,3.));}",
      }),
      -0.18,
      0.83,
      -0.27,
    );
    scan.rotation.z = 0.32;
    const loop = ring(
      subject,
      2.28,
      -0.93,
      new T.MeshBasicMaterial({
        color: 0x80bf75,
        transparent: true,
        opacity: 0.4,
      }),
      0.005,
    );
    const glows = [];
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = 128;
    const ctx = sprite.getContext("2d"),
      grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, "#f5ffdf");
    grad.addColorStop(0.13, "#adff4d99");
    grad.addColorStop(1, "#aaff0000");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const glowTex = new T.CanvasTexture(sprite);
    function glow(parent, x, y, z, r) {
      const o = new T.Sprite(
        new T.SpriteMaterial({
          map: glowTex,
          transparent: true,
          depthWrite: false,
          blending: T.AdditiveBlending,
        }),
      );
      o.position.set(x, y, z);
      o.scale.setScalar(r);
      parent.add(o);
      return o;
    }
    glow(sat, 0, -0.56, 0.02, 0.83);
    glow(plant, 0, 0.17, 0, 0.84);
    for (let k = 0; k < 3; k++) glows.push(glow(subject, 0, 0, 0, 0.29));
    let raf,
      dirty = true,
      shown = true,
      last = 0,
      time = 0,
      yaw = 0,
      tilt = 0.39,
      drag,
      offset = 0;
    const observer = new ResizeObserver(() => {
      const w = node.clientWidth,
        h = node.clientHeight;
      if (!w || !h) return;
      const unit = 3.05 * Math.max(1, h / w);
      camera.top = unit;
      camera.bottom = -unit;
      camera.left = (-unit * w) / h;
      camera.right = -camera.left;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      dirty = true;
    });
    observer.observe(node);
    const visibility = new IntersectionObserver(([e]) => {
      shown = e.isIntersecting;
      dirty = true;
    });
    visibility.observe(node);
    canvas.onpointerdown = (e) => {
      canvas.setPointerCapture(e.pointerId);
      drag = e;
    };
    canvas.onpointermove = (e) => {
      if (drag) {
        turn.current += (e.clientX - drag.clientX) * 0.011;
        tilt = Math.min(
          0.9,
          Math.max(0.05, tilt + (e.clientY - drag.clientY) * 0.005),
        );
        drag = e;
        dirty = true;
      }
    };
    canvas.onlostpointercapture = () => (drag = null);
    function render(now) {
      raf = requestAnimationFrame(render);
      if (!shown || now - last < 33) return;
      const delta = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (
        !dirty &&
        !spin.current &&
        yaw === turn.current &&
        offset === stage.current
      )
        return;
      dirty = false;
      yaw = turn.current;
      offset = stage.current;
      if (spin.current) time += delta;
      const a = yaw + 0.17 * Math.sin(time * 0.53) - 0.12;
      camera.position.set(
        Math.sin(a) * 12 * Math.cos(tilt),
        Math.sin(tilt) * 12,
        Math.cos(a) * 12 * Math.cos(tilt),
      );
      camera.lookAt(0, 0.04, 0);
      sat.position.y = 1.92 + 0.055 * Math.sin(time * 1.15);
      plant.position.y = offset === 3 ? -0.57 : -0.89;
      field.position.y = offset === 1 ? -1.49 : -1.17;
      scan.visible = offset !== 2;
      glows.forEach((g, i) =>
        g.position.set(
          Math.cos(time * 0.44 + i * 2.094) * 2.28,
          loop.position.y,
          Math.sin(time * 0.44 + i * 2.094) * 2.28,
        ),
      );
      renderer.render(scene, camera);
    }
    raf = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      visibility.disconnect();
      scene.traverse((o) => {
        o.geometry?.dispose();
        o.material?.dispose();
      });
      image.dispose();
      glowTex.dispose();
      env.dispose();
      renderer.dispose();
      canvas.remove();
    };
  }, []);
  return (
    <div className="sculpture">
      <div
        className="world"
        ref={mount}
        aria-label={
          ar
            ? "مجسّم توضيحي تفاعلي، اسحب للتدوير"
            : "Interactive illustration. Drag to orbit."
        }
      />
      {failed ? (
        <p>
          {ar
            ? "العرض المجسّم يتطلّب WebGL 2."
            : "The interactive model requires WebGL 2."}
        </p>
      ) : (
        <div className="orbitTools">
          <button
            aria-label={ar ? "دوران" : "Rotate"}
            onClick={() => (turn.current += 0.48)}
          >
            <RotateCw />
          </button>
          <button onClick={() => run(!moving)}>
            {moving ? <Pause /> : <Play />}
            {moving
              ? ar
                ? "إيقاف الحركة"
                : "Pause"
              : ar
                ? "تشغيل الحركة"
                : "Play"}
          </button>
        </div>
      )}
    </div>
  );
}
