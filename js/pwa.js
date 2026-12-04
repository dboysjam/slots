(function () {
  if (!window.isSecureContext || !("serviceWorker" in navigator)) return;

  window.addEventListener("load", function () {
    navigator.serviceWorker.register("./sw.js").catch(function (error) {
      console.error("Neon Reels could not register its offline support:", error);
    });
  });
})();
