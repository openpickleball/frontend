// Web decks: shows one slide at a time on a wide window. Anywhere else the slides stay one long page.
(function () {
  var html = document.documentElement;
  var slides = Array.from(document.querySelectorAll(".deck-slide"));
  var bar = document.querySelector(".deck-bar");
  if (!slides.length || !bar) return;
  var notes = document.querySelectorAll(".deck-notes");
  var previous = document.getElementById("deck-prev");
  var next = document.getElementById("deck-next");
  var notesButton = document.getElementById("deck-notes");
  var notesKey = document.getElementById("deck-key");
  // Phones, upright tablets, zoomed pages and large text are too small for a slide, so they get the long page.
  var wide = window.matchMedia("(min-width: 48rem) and (min-height: 30rem) and (min-aspect-ratio: 5/4)");
  var current = 0;

  function showing() {
    return html.dataset.deck === "slides";
  }

  // The slide a link such as #3 names, or -1.
  function fromHash() {
    return slides.findIndex(function (slide) {
      return "#" + slide.id === location.hash;
    });
  }

  function paint() {
    slides.forEach(function (slide, i) {
      slide.toggleAttribute("data-current", i === current);
    });
    document.getElementById("deck-position").textContent = current + 1 + " / " + slides.length;
    previous.setAttribute("aria-disabled", String(current === 0));
    next.setAttribute("aria-disabled", String(current === slides.length - 1));
  }

  function go(to) {
    to = Math.max(0, Math.min(slides.length - 1, to));
    if (to === current) return;
    var hadFocus = slides[current].contains(document.activeElement);
    current = to;
    paint();
    // Replace, so Back leaves the deck instead of walking through the slides.
    history.replaceState(history.state, "", "#" + slides[current].id);
    window.scrollTo(0, 0);
    var title = slides[current].querySelector("h1, h2");
    document.getElementById("deck-live").textContent =
      "Slide " + (current + 1) + " of " + slides.length + ": " + title.textContent;
    // The focused link just went away with its slide.
    if (hadFocus) {
      title.tabIndex = -1;
      title.style.outline = "none";
      title.focus({ preventScroll: true });
    }
  }

  function layout() {
    if (wide.matches === showing()) return;
    if (wide.matches) {
      // Start from the slide in view, unless the address names one.
      var named = fromHash();
      var inView = slides.findIndex(function (slide) {
        return slide.getBoundingClientRect().bottom > window.innerHeight / 2;
      });
      current = named >= 0 ? named : Math.max(0, inView);
      html.dataset.deck = "slides";
      paint();
      window.scrollTo(0, 0);
    } else {
      delete html.dataset.deck;
      slides[current].scrollIntoView();
    }
  }

  function toggleNotes() {
    var open = !html.hasAttribute("data-notes");
    html.toggleAttribute("data-notes", open);
    notesButton.setAttribute("aria-pressed", String(open));
    notes.forEach(function (note) {
      note.hidden = !open;
    });
  }

  previous.addEventListener("click", function () {
    go(current - 1);
  });
  next.addEventListener("click", function () {
    go(current + 1);
  });
  notesButton.addEventListener("click", toggleNotes);
  // The notes can scroll, so the keyboard has to reach them.
  notes.forEach(function (note) {
    note.tabIndex = 0;
  });

  document.addEventListener("keydown", function (event) {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key.toLowerCase() === "n") {
      if (notesKey.checked && !event.repeat) toggleNotes();
      return;
    }
    if (!showing()) return;
    var target = event.target;
    var step = 0;
    if (event.key === "ArrowRight") step = 1;
    else if (event.key === "ArrowLeft") step = -1;
    else if (event.key === "Home") step = -slides.length;
    else if (event.key === "End") step = slides.length;
    else {
      if (event.key === "ArrowDown" || event.key === "PageDown") step = 1;
      else if (event.key === "ArrowUp" || event.key === "PageUp") step = -1;
      else if (event.key === " " && !target.closest("a, button, input")) step = event.shiftKey ? -1 : 1;
      // These keys also scroll. Leave them alone in the notes, and while the slide has more to show.
      if (target.closest(".deck-notes")) return;
      var left = html.scrollHeight - window.innerHeight - window.scrollY;
      if (step > 0 ? left > 1 : window.scrollY > 1) return;
    }
    if (!step) return;
    event.preventDefault();
    go(current + step);
  });

  var start = null;
  document.addEventListener(
    "touchstart",
    function (event) {
      var zoomed = window.visualViewport && window.visualViewport.scale > 1.01;
      start = showing() && !zoomed && event.touches.length === 1 ? event.touches[0] : null;
    },
    { passive: true },
  );
  document.addEventListener(
    "touchend",
    function (event) {
      if (!start) return;
      var x = event.changedTouches[0].clientX - start.clientX;
      var y = event.changedTouches[0].clientY - start.clientY;
      start = null;
      if (Math.abs(x) > 50 && Math.abs(x) > Math.abs(y) * 1.5) go(current + (x < 0 ? 1 : -1));
    },
    { passive: true },
  );

  window.addEventListener("hashchange", function () {
    var named = fromHash();
    if (showing() && named >= 0) go(named);
  });

  bar.hidden = false;
  wide.addEventListener("change", layout);
  layout();
})();
