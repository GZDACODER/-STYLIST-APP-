"use client";

// The hero's liquid gold: slow folds of gold silk on black, drawn by one
// hand-written WebGL fragment shader (no libraries). A specular highlight
// follows the pointer, and the finger on touch; left alone, the light drifts
// by itself.
//
// Kept cheap on purpose:
// - drawn at reduced resolution (DPR capped at 1.5 on desktop, 1 on phones),
//   and scaled down further if frames start taking too long;
// - one rAF loop, stopped while the hero is off screen, the tab is hidden
//   or the visitor pressed the hero's pause button;
// - with reduced motion, one still frame and no loop;
// - no WebGL at all, or the context lost: the CSS gradient under the canvas
//   is the hero until (if) the context comes back.
import { useEffect, useRef } from "react";
import { reducedMotion } from "./motion";

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

// The surface is a height field made of a few warped sine waves (cheap, and
// smooth enough to read as silk). Its normal comes from two extra samples;
// the light is a point above the surface at the pointer.
const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uLight;   // 0..1, in the canvas
uniform vec2 uFocus;   // where the gold sits in the canvas (0..1)

float field(vec2 p, float t) {
  vec2 q = p;
  q.x += 0.42 * sin(p.y * 1.6 + t * 0.29);
  q.y += 0.34 * sin(p.x * 1.25 - t * 0.23);
  float v = sin(q.x * 1.9 + q.y * 0.7 + t * 0.21);
  v += 0.55 * sin(q.y * 2.7 - q.x * 1.05 - t * 0.31 + sin(q.x * 1.6 + t * 0.17));
  v += 0.2 * sin(q.x * 3.1 + q.y * 3.9 + t * 0.43);
  return v;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / uRes.y;
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0) * 2.4;
  float t = uTime;

  float e = 0.012;
  float c = field(p, t);
  float dx = (field(p + vec2(e, 0.0), t) - c) / e;
  float dy = (field(p + vec2(0.0, e), t) - c) / e;
  vec3 n = normalize(vec3(-dx * 0.32, -dy * 0.32, 1.0));

  // Light: a point above the surface at the pointer, low enough to rake
  // across the folds so they read as fabric, not glare.
  vec2 lp = (uLight - 0.5) * vec2(aspect, 1.0) * 2.4;
  vec3 L = normalize(vec3(lp - p, 0.75));
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
  float diff = max(dot(n, L), 0.0);
  float nh = max(dot(n, H), 0.0);
  float spec = pow(nh, 90.0);
  float rim = pow(1.0 - n.z, 1.4);
  float ridge = smoothstep(-1.5, 1.6, c);

  vec3 shadow = vec3(0.290, 0.216, 0.078);
  vec3 deep = vec3(0.549, 0.416, 0.173);
  vec3 gold = vec3(0.839, 0.698, 0.416);
  vec3 champ = vec3(0.965, 0.906, 0.749);

  // Black in the valleys, through umber and deep gold, to gold on the
  // lit faces; a thin champagne highlight on top.
  vec3 col = mix(vec3(0.008), shadow * 0.8, smoothstep(0.15, 0.6, diff));
  col = mix(col, deep, smoothstep(0.5, 0.85, diff) * (0.5 + 0.5 * ridge));
  col = mix(col, gold, smoothstep(0.82, 0.99, diff) * ridge);
  col += champ * spec * 0.55;
  col += deep * rim * 0.12;

  // The light falls off away from the pointer, and the silk keeps to one
  // area so the headline sits on black.
  float d = length(lp - p);
  col *= 0.42 + 0.75 * exp(-d * d * 0.22);
  vec2 fromFocus = (uv - uFocus) * vec2(1.1, 1.0);
  col *= smoothstep(1.0, 0.1, length(fromFocus));
  gl_FragColor = vec4(col, 1.0);
}
`;

export default function GoldShader() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const hero = canvas?.closest(".cx-hero");
    if (!canvas || !hero) return;

    const gl = canvas.getContext("webgl", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "low-power" });
    if (!gl) {
      hero.dataset.gl = "off";
      return;
    }

    const calm = reducedMotion();

    // ----- Program, buffer and uniforms -----
    // Built once, and again if the GPU drops the context and gives it back
    // (a phone under memory pressure, a driver reset): everything made from
    // the old context is gone by then.
    let uRes, uTime, uLight, uFocus;
    const build = () => {
      const shader = (type, src) => {
        const s = gl.createShader(type);
        if (!s) return null;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
      };
      const vs = shader(gl.VERTEX_SHADER, VERT);
      const fs = shader(gl.FRAGMENT_SHADER, FRAG);
      const prog = gl.createProgram();
      if (!vs || !fs || !prog) return false;
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
      gl.useProgram(prog);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const aPos = gl.getAttribLocation(prog, "aPos");
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
      uRes = gl.getUniformLocation(prog, "uRes");
      uTime = gl.getUniformLocation(prog, "uTime");
      uLight = gl.getUniformLocation(prog, "uLight");
      uFocus = gl.getUniformLocation(prog, "uFocus");
      return true;
    };
    if (!build()) {
      hero.dataset.gl = "off";
      return;
    }

    // ----- Size: capped DPR, times a scale that drops if frames run long -----
    const phone = Math.min(window.innerWidth, window.innerHeight) < 600;
    const dprCap = phone ? 1 : 1.5;
    let scale = phone ? 0.6 : 0.8;
    const MIN_SCALE = 0.32;
    let wide = true;
    let lost = false;
    const resize = () => {
      if (lost) return;
      const r = Math.min(window.devicePixelRatio || 1, dprCap) * scale;
      const w = Math.max(1, Math.round(hero.clientWidth * r));
      const h = Math.max(1, Math.round(hero.clientHeight * r));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      gl.uniform2f(uRes, w, h);
      // On a wide screen the gold sits right of the headline; on a narrow
      // one, low down behind the phone (y is from the bottom).
      wide = hero.clientWidth > 900;
      gl.uniform2f(uFocus, wide ? 0.7 : 0.55, wide ? 0.48 : 0.22);
    };
    resize();

    // ----- Light: follows pointer or finger, drifts when left alone -----
    const light = { x: 0.7, y: 0.6 };
    const target = { x: 0.7, y: 0.6 };
    let lastInput = -1e9;
    const aim = (clientX, clientY) => {
      const box = hero.getBoundingClientRect();
      target.x = (clientX - box.left) / box.width;
      target.y = 1 - (clientY - box.top) / box.height;
      lastInput = performance.now();
    };
    const onPointer = (e) => aim(e.clientX, e.clientY);
    const onTouch = (e) => {
      const t = e.touches[0];
      if (t) aim(t.clientX, t.clientY);
    };
    hero.addEventListener("pointermove", onPointer, { passive: true });
    hero.addEventListener("pointerdown", onPointer, { passive: true });
    // Touch moves keep coming while the page scrolls (pointer events stop).
    hero.addEventListener("touchstart", onTouch, { passive: true });
    hero.addEventListener("touchmove", onTouch, { passive: true });

    const draw = (now) => {
      if (lost) return;
      const t = now / 1000;
      if (now - lastInput > 2500) {
        // A slow figure of eight across the gold.
        target.x = (wide ? 0.68 : 0.55) + 0.22 * Math.sin(t * 0.21);
        target.y = (wide ? 0.55 : 0.28) + 0.18 * Math.sin(t * 0.33 + 1.3);
      }
      light.x += (target.x - light.x) * 0.06;
      light.y += (target.y - light.y) * 0.06;
      gl.uniform1f(uTime, t * 0.9);
      gl.uniform2f(uLight, light.x, light.y);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    // ----- Loop, paused off screen / hidden / by the visitor, with a
    // frame-time governor -----
    let raf = 0;
    let visible = true;
    let held = hero.dataset.paused === "on"; // the hero's pause button
    let prev = 0;
    let slow = 0;
    let sampled = 0;
    let lastNow = 12000;
    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      if (prev) {
        const dt = now - prev;
        // Count frames that ran long (over ~24ms) in a window of 60 frames.
        sampled++;
        if (dt > 24 && dt < 200) slow++;
        if (sampled >= 60) {
          if (slow > 20 && scale > MIN_SCALE) {
            scale = Math.max(MIN_SCALE, scale * 0.8);
            resize();
          }
          sampled = 0;
          slow = 0;
        }
      }
      prev = now;
      lastNow = now;
      draw(now);
    };
    // The loop alone; the headline's light (data-live) follows visibility.
    const halt = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };
    const start = () => {
      if (!calm && !raf && !lost && !held && visible && !document.hidden) {
        prev = 0;
        raf = requestAnimationFrame(loop);
      }
      hero.dataset.live = "on";
    };
    const stop = () => {
      halt();
      hero.dataset.live = "off";
    };
    // Reduced motion, or paused: one still frame, redrawn after a resize.
    const still = () => {
      resize();
      draw(calm ? 12000 : lastNow);
    };

    // ----- Context lost, and given back -----
    // Lost: stop drawing and let the CSS gradient under the canvas be the
    // hero (data-gl="off" hides the canvas), so it never goes blank or white.
    // Restored: rebuild everything the old context held, then carry on.
    const onLost = (e) => {
      e.preventDefault(); // tells the browser we want the context back
      lost = true;
      halt();
      hero.dataset.gl = "off";
    };
    const onRestored = () => {
      lost = false;
      if (!build()) {
        lost = true;
        return;
      }
      // The new program starts with every uniform at zero: set the size
      // (uRes, uFocus, the viewport) and draw one frame (uTime, uLight)
      // straight away, before the loop picks up again.
      canvas.width = 0;
      canvas.height = 0;
      hero.dataset.gl = calm ? "still" : "on";
      still();
      if (!calm && !held) start();
    };
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);

    // The hero's pause button (HeroPhone.js) holds the light where it is.
    const onPause = (e) => {
      held = !!e.detail?.paused;
      if (held) halt();
      else start();
    };
    hero.addEventListener("cx-pause", onPause);

    let resizeRaf = 0;
    const onResize = () => {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => (calm || held ? still() : resize()));
    };
    window.addEventListener("resize", onResize);

    let io = null;
    const onVis = () => (document.hidden ? stop() : start());
    if (calm) {
      draw(12000);
      hero.dataset.gl = "still";
    } else {
      hero.dataset.gl = "on";
      io = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        visible ? start() : stop();
      });
      io.observe(hero);
      document.addEventListener("visibilitychange", onVis);
      if (held) still();
      start();
    }

    return () => {
      stop();
      io?.disconnect();
      cancelAnimationFrame(resizeRaf);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("resize", onResize);
      hero.removeEventListener("pointermove", onPointer);
      hero.removeEventListener("pointerdown", onPointer);
      hero.removeEventListener("touchstart", onTouch);
      hero.removeEventListener("touchmove", onTouch);
      hero.removeEventListener("cx-pause", onPause);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, []);

  return (
    <div className="cx-shader" aria-hidden="true">
      <canvas ref={canvasRef} />
    </div>
  );
}
