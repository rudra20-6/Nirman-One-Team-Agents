"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import india from "@svg-maps/india";

const PILLAR_COLORS = ["#1e40af", "#eab308", "#dc2626", "#16a34a"];

// Approximate coordinates in @svg-maps/india viewBox (612 x 696) for pulsing impact hubs
const IMPACT_HUBS = [
  { id: "del", label: "Delhi", x: 205, y: 198, color: "#60a5fa", delay: 0.2 },
  { id: "jai", label: "Jaipur", x: 168, y: 245, color: "#fbbf24", delay: 0.35 },
  { id: "lko", label: "Lucknow", x: 280, y: 242, color: "#34d399", delay: 0.3 },
  { id: "guw", label: "Guwahati", x: 472, y: 248, color: "#f87171", delay: 0.5 },
  { id: "kol", label: "Kolkata", x: 406, y: 342, color: "#60a5fa", delay: 0.4 },
  { id: "mum", label: "Mumbai", x: 132, y: 422, color: "#f87171", delay: 0.25 },
  { id: "hyd", label: "Hyderabad", x: 224, y: 458, color: "#34d399", delay: 0.1 },
  { id: "blr", label: "Bengaluru", x: 196, y: 545, color: "#fbbf24", delay: 0.45 },
  { id: "che", label: "Chennai", x: 245, y: 548, color: "#60a5fa", delay: 0.55 },
];

const HUB_ORIGIN = { x: 224, y: 458 };
const SESSION_KEY = "nirmaan_intro_seen";

export function LaunchSplash() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(SESSION_KEY) === "1") return;
      sessionStorage.setItem(SESSION_KEY, "1");
    } catch {
      // Ignore storage restrictions and still show once
    }
    setVisible(true);
    const timer = window.setTimeout(() => setVisible(false), 3200);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="nirmaan-launch-splash"
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.03, transition: { duration: 0.6, ease: "easeInOut" } }}
          onClick={() => setVisible(false)}
          role="dialog"
          aria-label="Welcome to Nirmaan One"
          className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center overflow-hidden bg-gradient-to-br from-[#070d18] via-[#0c192c] to-[#08201b] text-white"
        >
          {/* Ambient multi-color radial aura */}
          <motion.div
            aria-hidden
            initial={{ opacity: 0.4, scale: 0.9 }}
            animate={{ opacity: [0.55, 0.85, 0.55], scale: [0.96, 1.04, 0.96] }}
            transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_48%,rgba(52,211,153,0.18),rgba(59,130,246,0.15)_36%,rgba(251,191,36,0.08)_56%,transparent_76%)]"
          />

          {/* Subtle floating light particles */}
          <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
            {[
              { left: "18%", top: "24%", delay: 0, color: "#60a5fa" },
              { left: "82%", top: "22%", delay: 0.5, color: "#fbbf24" },
              { left: "14%", top: "74%", delay: 0.9, color: "#34d399" },
              { left: "84%", top: "72%", delay: 0.3, color: "#f87171" },
              { left: "66%", top: "16%", delay: 0.7, color: "#34d399" },
              { left: "30%", top: "82%", delay: 1.1, color: "#60a5fa" },
            ].map((dot, i) => (
              <motion.span
                key={i}
                style={{ left: dot.left, top: dot.top, background: dot.color }}
                className="absolute h-1.5 w-1.5 rounded-full opacity-40 blur-[0.5px]"
                animate={{ y: [0, -16, 0], opacity: [0.2, 0.65, 0.2] }}
                transition={{ duration: 3.2, delay: dot.delay, repeat: Infinity, ease: "easeInOut" }}
              />
            ))}
          </div>

          {/* India Map Backdrop behind the logo */}
          <motion.div
            aria-hidden
            initial={{ opacity: 0, scale: 0.88 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none relative flex h-[88vh] w-[94vw] max-w-[820px] items-center justify-center"
          >
            <svg
              viewBox={india.viewBox}
              className="h-full w-full drop-shadow-[0_0_40px_rgba(56,189,248,0.22)]"
            >
              <defs>
                <linearGradient id="nirmaan-india-stroke" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#60a5fa" stopOpacity="0.9" />
                  <stop offset="35%" stopColor="#fbbf24" stopOpacity="0.85" />
                  <stop offset="70%" stopColor="#f87171" stopOpacity="0.8" />
                  <stop offset="100%" stopColor="#34d399" stopOpacity="0.95" />
                </linearGradient>
                <radialGradient id="nirmaan-india-fill" cx="50%" cy="48%" r="55%">
                  <stop offset="0%" stopColor="#1e3a5f" stopOpacity="0.78" />
                  <stop offset="100%" stopColor="#0b1424" stopOpacity="0.4" />
                </radialGradient>
              </defs>

              {india.locations.map((loc, idx) => (
                <motion.path
                  key={loc.id}
                  d={loc.path}
                  fill="url(#nirmaan-india-fill)"
                  stroke="url(#nirmaan-india-stroke)"
                  strokeWidth={0.95}
                  initial={{ opacity: 0, pathLength: 0.2 }}
                  animate={{ opacity: 1, pathLength: 1 }}
                  transition={{ duration: 0.85, delay: Math.min(0.75, idx * 0.016), ease: "easeOut" }}
                />
              ))}

              {/* Connecting outreach arcs + traveling light pulses radiating from Hyderabad */}
              {IMPACT_HUBS.filter((h) => h.id !== "hyd").map((hub, idx) => {
                const midX = (HUB_ORIGIN.x + hub.x) / 2;
                const midY = Math.min(HUB_ORIGIN.y, hub.y) - 28;
                const arcPath = `M ${HUB_ORIGIN.x} ${HUB_ORIGIN.y} Q ${midX} ${midY} ${hub.x} ${hub.y}`;
                return (
                  <g key={`arc-${hub.id}`}>
                    <motion.path
                      d={arcPath}
                      fill="none"
                      stroke={hub.color}
                      strokeOpacity={0.5}
                      strokeWidth={1.2}
                      strokeDasharray="4 4"
                      initial={{ pathLength: 0, opacity: 0 }}
                      animate={{ pathLength: 1, opacity: 0.7 }}
                      transition={{ duration: 0.9, delay: 0.3 + idx * 0.06, ease: "easeOut" }}
                    />
                    <motion.circle
                      r={2.5}
                      fill="#ffffff"
                      initial={{ offsetDistance: "0%", opacity: 0 }}
                      animate={{
                        cx: [HUB_ORIGIN.x, midX, hub.x],
                        cy: [HUB_ORIGIN.y, midY, hub.y],
                        opacity: [0, 1, 0],
                      }}
                      transition={{
                        duration: 1.6,
                        delay: 0.55 + idx * 0.12,
                        repeat: Infinity,
                        ease: "easeInOut",
                      }}
                    />
                  </g>
                );
              })}

              {/* Pulsing impact nodes across India */}
              {IMPACT_HUBS.map((hub) => (
                <g key={hub.id}>
                  <motion.circle
                    cx={hub.x}
                    cy={hub.y}
                    r={5}
                    fill="none"
                    stroke={hub.color}
                    strokeWidth={1.2}
                    initial={{ scale: 0.4, opacity: 0 }}
                    animate={{ scale: [0.8, 3.2], opacity: [0.85, 0] }}
                    transition={{ duration: 2.0, delay: hub.delay, repeat: Infinity, ease: "easeOut" }}
                  />
                  <motion.circle
                    cx={hub.x}
                    cy={hub.y}
                    r={3.2}
                    fill={hub.color}
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ duration: 0.4, delay: hub.delay }}
                  />
                  <circle cx={hub.x} cy={hub.y} r={1.6} fill="#ffffff" />
                </g>
              ))}
            </svg>
          </motion.div>

          {/* Foreground Nirmaan Logo directly over the India Map (no white box) */}
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.85, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-x-4 flex flex-col items-center text-center"
          >
            {/* Soft organic atmospheric glow behind transparent logo so navy text reads crisply on the map */}
            <div className="relative flex items-center justify-center px-10 py-5">
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.9)_0%,rgba(241,245,249,0.52)_45%,rgba(255,255,255,0)_76%)] blur-md"
              />
              <motion.img
                src="/nirmaan-logo.png"
                alt="Nirmaan.org"
                animate={{ y: [0, -3, 0] }}
                transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
                className="relative z-10 h-16 w-auto object-contain drop-shadow-[0_2px_10px_rgba(255,255,255,0.85)] sm:h-20"
              />
            </div>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.5 }}
              className="mt-3 flex flex-col items-center gap-2"
            >
              <div className="flex items-center gap-2">
                {PILLAR_COLORS.map((color, idx) => (
                  <motion.span
                    key={color}
                    initial={{ scaleX: 0, opacity: 0 }}
                    animate={{ scaleX: 1, opacity: 1 }}
                    transition={{ duration: 0.4, delay: 0.55 + idx * 0.08 }}
                    className="h-1.5 w-8 origin-left rounded-full shadow-[0_0_10px_rgba(255,255,255,0.25)]"
                    style={{ background: color }}
                  />
                ))}
              </div>
              <p className="mt-1 text-[16px] font-semibold tracking-wide text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.65)] sm:text-[18px]">
                Empowering Lives Across India
              </p>
              <p className="text-[11px] tracking-[0.1em] text-slate-200/90 uppercase drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)] sm:text-[12px]">
                School Adoption · Skill Centres · Women in Tech · Impact Hiring
              </p>
            </motion.div>
          </motion.div>

          {/* Skip control */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setVisible(false);
            }}
            className="absolute right-6 bottom-6 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-[12px] font-medium text-white/85 backdrop-blur-sm transition hover:bg-white/20"
          >
            Skip intro
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
