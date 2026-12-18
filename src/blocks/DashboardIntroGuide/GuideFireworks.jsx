import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

const COLORS = ["#9c80fa", "#b69cff", "#ff9f43", "#ffd166", "#54e1c1", "#ff6b9a"];
const LAUNCH_DURATION = 4500;
const LAUNCH_INTERVAL = 350;
const ROCKET_GRAVITY = 0.15;
const SPARK_GRAVITY = 0.048;
const SPARK_DRAG = 0.981;
const TRAIL_LENGTH = 2.5;
const FRAME_MS = 1000 / 60;

const random = (min, max) => min + Math.random() * (max - min);
const pick = (items) => items[Math.floor(Math.random() * items.length)];

const drawStreak = (context, x, y, tailX, tailY, color, alpha, width) => {
  context.strokeStyle = color;
  context.globalAlpha = alpha * 0.18;
  context.lineWidth = width * 2;
  context.beginPath();
  context.moveTo(tailX, tailY);
  context.lineTo(x, y);
  context.stroke();

  context.globalAlpha = alpha;
  context.lineWidth = width;
  context.stroke();
};

export const GuideFireworks = () => {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const canvas = canvasRef.current;
    const context = canvas.getContext("2d");
    const rockets = [];
    const sparks = [];
    const flashes = [];
    const startedAt = performance.now();
    let width = 0;
    let height = 0;
    let lastFrame = startedAt;
    let lastLaunch = -Infinity;
    let frame;

    const resize = () => {
      const ratio = window.devicePixelRatio || 1;
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    };

    const launch = () => {
      const climb = random(height * 0.45, height * 0.8);
      rockets.push({
        x: random(width * 0.1, width * 0.9),
        y: height,
        vx: random(-1.2, 1.2),
        vy: -Math.sqrt(2 * ROCKET_GRAVITY * climb),
        color: pick(COLORS),
      });
    };

    const explode = ({ x, y, color }) => {
      const count = Math.round(random(70, 105));
      const accent = pick(COLORS);
      const power = random(4.5, 6.5);
      for (let index = 0; index < count; index += 1) {
        const angle = (index / count) * Math.PI * 2 + random(-0.08, 0.08);
        const speed = random(0.25, 1) * power;
        sparks.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          alpha: 1,
          decay: random(0.0095, 0.0165),
          color: Math.random() < 0.3 ? accent : color,
        });
      }
      flashes.push({ x, y, color, alpha: 1, radius: random(45, 65) });
    };

    const tick = (now) => {
      const step = Math.min((now - lastFrame) / FRAME_MS, 3);
      lastFrame = now;

      const isLaunching = now - startedAt < LAUNCH_DURATION;
      if (isLaunching && now - lastLaunch > LAUNCH_INTERVAL) {
        launch();
        if (Math.random() < 0.4) launch();
        lastLaunch = now;
      }

      context.clearRect(0, 0, width, height);
      context.lineCap = "round";

      for (let index = flashes.length - 1; index >= 0; index -= 1) {
        const flash = flashes[index];
        flash.alpha -= 0.06 * step;
        if (flash.alpha <= 0) {
          flashes.splice(index, 1);
          continue;
        }

        const gradient = context.createRadialGradient(flash.x, flash.y, 0, flash.x, flash.y, flash.radius);
        gradient.addColorStop(0, "#ffffff");
        gradient.addColorStop(0.25, flash.color);
        gradient.addColorStop(1, "transparent");
        context.globalAlpha = flash.alpha * 0.35;
        context.fillStyle = gradient;
        context.beginPath();
        context.arc(flash.x, flash.y, flash.radius, 0, Math.PI * 2);
        context.fill();
      }

      for (let index = rockets.length - 1; index >= 0; index -= 1) {
        const rocket = rockets[index];
        rocket.x += rocket.vx * step;
        rocket.y += rocket.vy * step;
        rocket.vy += ROCKET_GRAVITY * step;

        drawStreak(
          context,
          rocket.x,
          rocket.y,
          rocket.x - rocket.vx * TRAIL_LENGTH,
          rocket.y - rocket.vy * TRAIL_LENGTH,
          rocket.color,
          1,
          3,
        );

        if (rocket.vy >= -0.5) {
          explode(rocket);
          rockets.splice(index, 1);
        }
      }

      for (let index = sparks.length - 1; index >= 0; index -= 1) {
        const spark = sparks[index];
        spark.vx *= SPARK_DRAG ** step;
        spark.vy = spark.vy * SPARK_DRAG ** step + SPARK_GRAVITY * step;
        spark.x += spark.vx * step;
        spark.y += spark.vy * step;
        spark.alpha -= spark.decay * step;

        if (spark.alpha <= 0) {
          sparks.splice(index, 1);
          continue;
        }

        drawStreak(
          context,
          spark.x,
          spark.y,
          spark.x - spark.vx * TRAIL_LENGTH,
          spark.y - spark.vy * TRAIL_LENGTH,
          spark.color,
          spark.alpha,
          2.5,
        );
      }

      if (isLaunching || rockets.length || sparks.length || flashes.length) {
        frame = window.requestAnimationFrame(tick);
      } else {
        context.clearRect(0, 0, width, height);
      }
    };

    resize();
    window.addEventListener("resize", resize);
    frame = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return createPortal(
    <canvas ref={canvasRef} className="dashboard-intro-guide-fireworks" aria-hidden="true" />,
    document.body,
  );
};
