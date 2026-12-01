const narrowLayout = matchMedia("(max-width: 36rem)");
const sidebarMenu = document.querySelector(".sidebar-menu");
if (sidebarMenu) {
  const syncMenu = () => { sidebarMenu.open = !narrowLayout.matches; };
  syncMenu();
  narrowLayout.addEventListener("change", syncMenu);
}

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
for (const rotation of document.querySelectorAll(".cover-rotation")) {
  const track = rotation.querySelector(".tile-cover-track");
  const images = [...track.querySelectorAll("img")];
  // The last panel is a copy of the first so the loop can slide back seamlessly.
  const count = images.length - 1;
  const timing = { duration: 5000 * count, iterations: Infinity };
  const frames = images.flatMap((_, index) => {
    const start = { transform: `translateX(${-100 * index}%)`, offset: index / count };
    if (index === count) return [start];
    return [start, { ...start, offset: (index + .88) / count, easing: "ease-in-out" }];
  });

  const label = rotation.querySelector(".tile-label");
  const baseStyle = getComputedStyle(label);
  const lightLabel = images.some(image => image.hasAttribute("data-light-label"));
  const labelFrames = images.map((image, index) => {
    const light = image.hasAttribute("data-light-label");
    return {
      color: light ? "#fff" : baseStyle.color,
      textShadow: light ? "0 1px 2px #000b" : baseStyle.textShadow,
      offset: index === 0 ? 0 : (index - .09) / count,
      easing: "step-end",
    };
  });
  labelFrames.push({ ...labelFrames[0], offset: 1 });

  let animations = [];
  function syncCoverMotion() {
    for (const animation of animations) animation.cancel();
    animations = [];
    if (reduceMotion.matches) return;
    animations.push(track.animate(frames, timing));
    if (lightLabel) animations.push(label.animate(labelFrames, timing));
  }

  Promise.all(images.map(image => image.decode())).then(() => {
    syncCoverMotion();
    reduceMotion.addEventListener("change", syncCoverMotion);
  }, () => {}); // Keep the first cover in place if a photo fails to load.
}

for (const slideshow of document.querySelectorAll(".slide-show")) {
  const track = slideshow.querySelector(".slide-track");
  const slides = [...track.children];
  if (slides.length < 2) continue;
  const controls = slideshow.querySelector(".slide-controls");
  let index = 0;
  let activeSlide = slides[0];
  const fit = () => {
    if (!narrowLayout.matches) track.style.blockSize = `${activeSlide.getBoundingClientRect().height}px`;
  };
  const resizeObserver = new ResizeObserver(fit);

  function turn(direction) {
    const target = index + direction;
    const wraps = target < 0 || target >= slides.length;
    index = (target + slides.length) % slides.length;
    track.scrollTo({
      left: track.scrollLeft + slides[index].getBoundingClientRect().left - track.getBoundingClientRect().left,
      behavior: wraps || reduceMotion.matches ? "instant" : "smooth",
    });
  }

  function syncVisibleSlide() {
    if (narrowLayout.matches) return;
    const step = slides[1].getBoundingClientRect().left - slides[0].getBoundingClientRect().left;
    index = Math.max(0, Math.min(slides.length - 1, Math.round(track.scrollLeft / step)));
    if (slides[index] !== activeSlide) {
      resizeObserver.unobserve(activeSlide);
      activeSlide = slides[index];
      resizeObserver.observe(activeSlide);
      fit();
    }
  }

  function syncLayout() {
    controls.hidden = narrowLayout.matches;
    if (narrowLayout.matches) {
      track.removeAttribute("tabindex");
      track.style.removeProperty("block-size");
      return;
    }
    track.tabIndex = 0;
    syncVisibleSlide();
    fit();
  }

  slideshow.classList.add("is-interactive");
  resizeObserver.observe(activeSlide);
  narrowLayout.addEventListener("change", syncLayout);
  syncLayout();
  controls.querySelector("[data-prev]").addEventListener("click", () => turn(-1));
  controls.querySelector("[data-next]").addEventListener("click", () => turn(1));
  track.addEventListener("keydown", event => {
    if (event.target !== track || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    turn(event.key === "ArrowLeft" ? -1 : 1);
  });
  if ("onscrollend" in track) {
    track.addEventListener("scrollend", syncVisibleSlide);
  } else {
    let updateTimer;
    track.addEventListener("scroll", () => {
      clearTimeout(updateTimer);
      updateTimer = setTimeout(syncVisibleSlide, 150);
    });
  }
}

if (document.querySelector(".zoom-link") && typeof HTMLDialogElement !== "undefined") {
  const dialog = document.createElement("dialog");
  dialog.className = "zoom-dialog";
  dialog.setAttribute("aria-label", "View artwork");
  const close = document.createElement("button");
  close.type = "button";
  close.textContent = "×";
  close.setAttribute("aria-label", "Close");
  close.className = "zoom-close";
  const art = document.createElement("img");
  const artFrame = document.createElement("div");
  artFrame.className = "zoom-art";
  artFrame.append(art);
  dialog.append(close, artFrame);
  document.body.append(dialog);
  close.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
  });
  document.addEventListener("click", event => {
    const link = event.target.closest(".zoom-link");
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const thumbnail = link.querySelector("img");
    art.src = link.href;
    art.alt = thumbnail.alt;
    art.classList.toggle("turn-left", thumbnail.classList.contains("turn-left"));
    art.classList.toggle("zoom-art-dark", link.dataset.zoomBackground === "black");
    artFrame.classList.toggle("zoom-art-sketch", link.classList.contains("metrograph-sketch"));
    const isTurned = link.classList.contains("turned-photo") || Boolean(link.closest(".slide-show-turned"));
    artFrame.classList.toggle("zoom-art-turned", isTurned);
    artFrame.style.setProperty("--source-aspect", link.style.getPropertyValue("--source-aspect"));
    dialog.showModal();
  });
}
