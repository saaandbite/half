import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useLayoutEffect, useRef } from "react";

gsap.registerPlugin(ScrollTrigger);
export { gsap };

/** For one-off effects outside useMotion. */
export const lively = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Runs GSAP code scoped to one element and undoes it on unmount. Skipped entirely for people who prefer less motion. */
export function useMotion<T extends HTMLElement>(build: (root: T) => void | (() => void), deps: unknown[] = []) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const media = gsap.matchMedia(root);
    media.add("(prefers-reduced-motion: no-preference)", () => build(root));
    return () => media.revert();
  }, deps);
  return ref;
}

/** Starts a timeline part-way, so a phone that hears about a screen later still plays it in step with the other. */
export const inStep = (timeline: gsap.core.Timeline, sinceMs: number) => timeline.time(sinceMs / 1000);

/** Petals thrown from the seam. `side` is -1 on the left phone, 1 on the right one. */
export function petals(host: HTMLElement, side: number, timeline: gsap.core.Timeline, at: number, count = 16) {
  const colours = ["#ff7b87", "#55bbff", "#f6faff", "#ffd45e"];
  for (let i = 0; i < count; i++) {
    const p = document.createElement("i");
    p.className = "petal";
    p.style.background = colours[i % colours.length]!;
    host.append(p);
    const angle = gsap.utils.random(-1.25, 1.25), reach = gsap.utils.random(90, 330);
    timeline
      .set(p, { autoAlpha: 1 }, at)
      .fromTo(p, { x: 0, y: 0, scale: 0.4, rotation: 0 }, { x: side * Math.cos(angle) * reach, y: Math.sin(angle) * reach, scale: gsap.utils.random(0.7, 1.4), rotation: gsap.utils.random(-300, 300), duration: 0.55, ease: "power3.out" }, at)
      .to(p, { y: "+=240", rotation: "+=180", autoAlpha: 0, duration: 1.1, ease: "power1.in" }, at + 0.5);
  }
}
