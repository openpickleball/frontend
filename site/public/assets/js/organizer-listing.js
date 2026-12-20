// The list on /organizers/: reads the listed organizers from OPEN's server and shows them.
(function () {
  var URL = "https://api.openpb.org/api/v1/organizers/listing";
  var TIMEOUT_MS = 15000;
  var message = document.getElementById("listing-message");
  var hint = document.getElementById("listing-hint");
  var retry = document.getElementById("listing-retry");
  var list = document.getElementById("listing");
  var entry = document.getElementById("listing-entry");
  // The read that is out, or null. Only the newest one shows its answer.
  var current = null;

  function show(text, isEmpty) {
    message.textContent = text;
    message.className = "";
    hint.hidden = !isEmpty;
  }

  function row(organizer) {
    var item = entry.content.cloneNode(true);
    // As text only: an organizer chooses its own name.
    item.querySelector("[data-name]").textContent = organizer.name;
    item.querySelector("[data-code]").textContent = organizer.organizer;
    return item;
  }

  // Anything but a list of names and codes is a failure, never an empty list.
  function checked(organizers) {
    var valid =
      Array.isArray(organizers) &&
      organizers.every(function (one) {
        return one && typeof one.name === "string" && typeof one.organizer === "string";
      });
    if (!valid) throw new Error("Not a list of organizers.");
    return organizers;
  }

  function load() {
    if (current) current.abort();
    var abort = (current = new AbortController());
    var timer = setTimeout(function () {
      abort.abort();
    }, TIMEOUT_MS);
    list.hidden = true;
    list.replaceChildren();
    show("Loading the list…");
    // No cookie goes out or is kept, and nothing is stored, so an entry that was taken off goes soon.
    fetch(URL, { credentials: "omit", cache: "no-store", signal: abort.signal })
      .then(function (response) {
        if (!response.ok) throw new Error("Status " + response.status);
        return response.json();
      })
      .then(function (organizers) {
        var rows = checked(organizers).map(row);
        if (abort !== current) return;
        // Focus must not be lost with the button that had it.
        var pressed = document.activeElement === retry;
        retry.hidden = true;
        if (rows.length > 0) {
          // The list says it to the eye. A screen reader hears it.
          show(rows.length === 1 ? "1 organizer is listed." : rows.length + " organizers are listed.");
          message.className = "sr-only";
          list.replaceChildren.apply(list, rows);
          list.hidden = false;
          if (pressed) list.focus();
        } else {
          show("No organizers are listed yet.", true);
          if (pressed) document.getElementById("main").focus();
        }
      })
      .catch(function () {
        if (abort !== current) return;
        show("We can't load the list right now. Check your connection and try again.");
        retry.hidden = false;
      })
      .finally(function () {
        clearTimeout(timer);
        if (abort === current) current = null;
      });
  }

  // A press while a read is out does nothing. The button stays as it is, so it keeps focus.
  retry.addEventListener("click", function () {
    if (!current) load();
  });
  // A page restored from the back-forward cache shows the list as it was. Read it again.
  window.addEventListener("pageshow", function (event) {
    if (event.persisted) load();
  });
  load();
})();
