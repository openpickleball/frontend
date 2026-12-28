// Asks the browser to keep the screen on while the page shows. Safari can refuse until somebody
// touches the page, so a press or a key asks again. Nothing on the page says whether it worked.
(function () {
  if (!navigator.wakeLock) return;
  var sentinel = null;
  var asking = false;
  function ask() {
    if (asking || document.hidden || (sentinel && !sentinel.released)) return;
    asking = true;
    navigator.wakeLock
      .request("screen")
      .then(function (lock) {
        sentinel = lock;
      })
      .catch(function () {})
      .then(function () {
        asking = false;
      });
  }
  // The browser lets go of the lock when the page is hidden, so ask again when it is back.
  document.addEventListener("visibilitychange", ask);
  window.addEventListener("pageshow", function (event) {
    if (event.persisted) ask();
  });
  window.addEventListener("pointerup", ask);
  window.addEventListener("keydown", ask);
  ask();
})();
