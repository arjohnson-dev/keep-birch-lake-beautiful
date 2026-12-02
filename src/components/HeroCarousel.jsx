import { useEffect, useMemo, useState } from "react";

const MAX_SLIDES = 8;
const CALENDAR_IMAGES = [
  { filename: "calendar_cover.png", alt: "Life at the Lake — 2027 Wall Calendar cover" },
  { filename: "calendar_jan.png", alt: "Life at the Lake calendar — January 2027 preview" },
  { filename: "calendar_may.png", alt: "Life at the Lake calendar — May 2027 preview" },
  { filename: "calendar_jun.png", alt: "Life at the Lake calendar — June 2027 preview" },
  { filename: "calendar_nov.png", alt: "Life at the Lake calendar — November 2027 preview" },
];
const SHOP_IMAGE_FILENAMES = [
  "ornament.jpg",
  "ducks.jpg",
  "crewneck_seagull.jpg",
  "crewneck_trout.jpg",
  "crewneck_turtle.jpg",
  "hooded_seagull.jpg",
  "hooded_trout.jpg",
  "hooded_turtle.jpg",
  "seagull_print.jpg",
  "seagull.jpg",
  "towel_navy.jpg",
  "towel_white.jpg",
  "towels.jpg",
  "trout_print.jpg",
  "trout.jpg",
  "tshirt_seagull.jpg",
  "tshirt_trout.jpg",
  "tshirt_turtle.jpg",
  "turtle_print.jpeg",
  "turtle.jpg",
];

function toTitle(value) {
  return value
    .replace(/[-_]/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase())
    .replace("Tshirt", "T-Shirt");
}

function shuffle(values) {
  const next = [...values];

  for (let index = next.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [next[index], next[swapIndex]] = [next[swapIndex], next[index]];
  }

  return next;
}

function HeroCarousel() {
  const slides = useMemo(
    () =>
      [
        { src: `/shop/${CALENDAR_IMAGES[0].filename}`, alt: CALENDAR_IMAGES[0].alt },
        ...shuffle([
          ...CALENDAR_IMAGES.slice(1).map(({ filename, alt }) => ({ src: `/shop/${filename}`, alt })),
          ...shuffle(SHOP_IMAGE_FILENAMES)
            .slice(0, Math.max(0, MAX_SLIDES - CALENDAR_IMAGES.length))
            .map((filename) => ({
              src: `/shop/${filename}`,
              alt: `${toTitle(filename.replace(/\.[^.]+$/, ""))} artwork`,
            })),
        ]),
      ],
    [],
  );
  const [activeSlide, setActiveSlide] = useState(0);

  useEffect(() => {
    if (slides.length <= 1) {
      return undefined;
    }

    const intervalId = window.setInterval(() => {
      setActiveSlide((current) => (current + 1) % slides.length);
    }, 4500);

    return () => window.clearInterval(intervalId);
  }, [slides.length]);

  const normalizedActiveSlide = activeSlide % slides.length;

  return (
    <div className="hero__carousel" aria-label="Featured Birch Lake artwork">
      <div className="hero__slides">
        {slides.map((slide, index) => (
          <figure
            key={slide.src}
            className={`hero__slide${index === normalizedActiveSlide ? " is-active" : ""}`}
            aria-hidden={index !== normalizedActiveSlide}
          >
            <img src={slide.src} alt={slide.alt} />
          </figure>
        ))}
      </div>
    </div>
  );
}

export default HeroCarousel;
