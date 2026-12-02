import { useEffect, useMemo, useState } from "react";
import { BiExpandAlt } from "react-icons/bi";
import { getGalleryImageCandidates } from "../../lib/shopProducts.js";
import ExpandableGalleryLightbox from "../ExpandableGalleryLightbox.jsx";

function imageExists(src) {
  return new Promise((resolve) => {
    const image = new window.Image();
    image.onload = () => resolve(true);
    image.onerror = () => resolve(false);
    image.src = src;
  });
}

async function resolveCandidate(candidates) {
  const checks = await Promise.all(
    candidates.map(async (src) => ({ src, exists: await imageExists(src) })),
  );

  return checks.find((item) => item.exists)?.src ?? null;
}

function ProductGallery({ product, title, className = "", autoPlay = false, showControls = true }) {
  const [slides, setSlides] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isExpanded, setIsExpanded] = useState(false);

  const candidateSets = useMemo(
    () => getGalleryImageCandidates(product),
    [product],
  );

  const candidateSignature = candidateSets.flat().join("|");

  useEffect(() => {
    let active = true;

    const loadSlides = async () => {
      const resolved = await Promise.all(candidateSets.map((set) => resolveCandidate(set)));
      const unique = [...new Set(resolved.filter(Boolean))].map((src, index) => ({
        src,
        alt: index === 0 ? `${title} main image` : `${title} design image`,
      }));

      if (!active) {
        return;
      }

      setSlides(unique);
      setActiveIndex(0);
    };

    loadSlides();
    return () => {
      active = false;
    };
  }, [candidateSets, candidateSignature, title]);

  const hasSlides = slides.length > 0;
  const hasMultiple = slides.length > 1;

  useEffect(() => {
    if (!autoPlay || slides.length < 2 || isExpanded) return;

    const intervalId = window.setInterval(() => {
      setActiveIndex((current) => (current + 1) % slides.length);
    }, 4500);
    return () => window.clearInterval(intervalId);
  }, [autoPlay, slides.length, isExpanded]);

  const goPrevious = () => {
    if (!hasMultiple) {
      return;
    }

    setActiveIndex((current) => (current - 1 + slides.length) % slides.length);
  };

  const goNext = () => {
    if (!hasMultiple) {
      return;
    }

    setActiveIndex((current) => (current + 1) % slides.length);
  };

  const renderGallery = () => (
    <div className={`shop-gallery ${className}`.trim()}>
      {hasSlides ? (
        autoPlay ? (
          <div className="shop-gallery__fade">
            {slides.map((slide, index) => (
              <img
                key={slide.src}
                className={`shop-gallery__image shop-gallery__fade-image${index === activeIndex ? " is-active" : ""}`}
                src={slide.src}
                alt={slide.alt}
                aria-hidden={index !== activeIndex}
              />
            ))}
          </div>
        ) : (
        <img
          className="shop-gallery__image"
          src={slides[activeIndex].src}
          alt={slides[activeIndex].alt}
          loading="lazy"
        />
        )
      ) : (
        <div className="shop-gallery__image shop-product-card__image--placeholder" role="img" aria-label={title}>
          Image coming soon
        </div>
      )}

      {showControls && hasMultiple ? (
        <>
          <button type="button" className="shop-gallery__nav shop-gallery__nav--prev" onClick={goPrevious} aria-label="Previous image">
            <span aria-hidden="true">‹</span>
          </button>
          <button type="button" className="shop-gallery__nav shop-gallery__nav--next" onClick={goNext} aria-label="Next image">
            <span aria-hidden="true">›</span>
          </button>
          <p className="shop-gallery__counter" aria-live="polite">
            {activeIndex + 1}/{slides.length}
          </p>
        </>
      ) : null}

      {showControls ? <button
        type="button"
        className="shop-gallery__expand"
        onClick={() => setIsExpanded(true)}
        aria-label="Expand gallery"
      >
        <BiExpandAlt aria-hidden="true" />
      </button> : null}
    </div>
  );

  return (
    <>
      {renderGallery()}

      {isExpanded ? (
        <ExpandableGalleryLightbox
          slides={slides}
          activeIndex={activeIndex}
          onPrevious={goPrevious}
          onNext={goNext}
          onClose={() => setIsExpanded(false)}
          ariaLabel={`${title} expanded gallery`}
        />
      ) : null}
    </>
  );
}

export default ProductGallery;
