import Artwork from "./Artwork.jsx";
import React, { useEffect, useRef, useState } from "react";
import { useSite } from "./ui.jsx";
import { randomCover, roomArrangement } from "./designPolicy.mjs";
export default function SummerAtmosphere() {
  const { media, lang } = useSite(),
    en = lang === "en";
  const groups = media.summer?.galleries;
  const spaces = (groups || []).map((group) => ({
    id: group.id,
    title:
      group.id === "travel"
        ? en
          ? "Gallery"
          : "画廊"
        : group.id === "silver"
          ? en
            ? "Furina"
            : "芙琳娜"
          : group.title || group.id,
    label:
      group.id === "travel"
        ? en
          ? "Gallery atmosphere"
          : "装饰画廊"
        : group.id === "silver"
          ? en
            ? "Furina atmosphere"
            : "芙琳娜空间"
          : group.title || group.id,
  }));
  const defaultSpace = spaces.some((item) => item.id === "travel")
    ? "travel"
    : spaces[0]?.id;
  const [selectedSpace, setSpace] = useState(defaultSpace),
    [scenes, setScenes] = useState({});
  const space = spaces.some((item) => item.id === selectedSpace)
    ? selectedSpace
    : defaultSpace;
  const room = useRef(null),
    frame = useRef(0),
    target = useRef({ x: 0, y: 0 }),
    current = useRef({ x: 0, y: 0 });
  function animate() {
    const a = current.current,
      b = target.current;
    a.x += (b.x - a.x) * 0.07;
    a.y += (b.y - a.y) * 0.07;
    const settled = Math.abs(b.x - a.x) < 0.05 && Math.abs(b.y - a.y) < 0.05;
    if (settled) Object.assign(a, b);
    if (room.current) {
      room.current.style.setProperty("--drift-x", a.x.toFixed(3) + "px");
      room.current.style.setProperty("--drift-y", a.y.toFixed(3) + "px");
    }
    frame.current = settled ? 0 : requestAnimationFrame(animate);
  }
  function schedule() {
    if (!frame.current) frame.current = requestAnimationFrame(animate);
  }
  useEffect(() => {
    const next = {};
    for (const group of groups || [])
      next[group.id] = randomCover(group.images);
    setScenes(next);
  }, [groups]);
  useEffect(() => {
    schedule();
    return () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
  }, [space]);
  const move = (e) => {
    if (
      e.pointerType === "touch" ||
      !matchMedia(
        "(min-width: 761px) and (prefers-reduced-motion: no-preference)",
      ).matches
    )
      return;
    const r = e.currentTarget.getBoundingClientRect();
    target.current = {
      x: (-(e.clientX - r.left - r.width / 2) / r.width) * 18,
      y: (-(e.clientY - r.top - r.height / 2) / r.height) * 12,
    };
    schedule();
  };
  const images = roomArrangement(
    groups?.find((g) => g.id === space)?.images || [],
    scenes[space]?.src,
  );
  return (
    <section
      className={`summer-atmosphere atmosphere-${space}`}
      aria-label={en ? "A summer atmosphere" : "夏日氛围空间"}
      onPointerMove={move}
      onPointerLeave={() => {
        target.current = { x: 0, y: 0 };
        schedule();
      }}
    >
      <div
        className="image-field-viewport"
        aria-label={
          en
            ? "Overlapping pictures in an open space"
            : "多幅画面自由交叠的氛围空间"
        }
      >
        <div className="image-field" ref={room}>
          {images.map((item, index) => (
            <figure
              className={`field-piece field-piece-${index % 6}`}
              key={item.src}
            >
              <Artwork image={item} />
            </figure>
          ))}
        </div>
      </div>
      <header className="atmosphere-heading">
        <span>{en ? "A quiet corner of summer" : "夏日一隅"}</span>
        <h1>{spaces.find((item) => item.id === space)?.title}</h1>
      </header>
      <nav
        className="atmosphere-switch"
        aria-label={en ? "Choose an atmosphere" : "切换氛围空间"}
      >
        {spaces.map((item) => (
          <button
            key={item.id}
            className={space === item.id ? "active" : ""}
            aria-pressed={space === item.id}
            onClick={() => setSpace(item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>
    </section>
  );
}
