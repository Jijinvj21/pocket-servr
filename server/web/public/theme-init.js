// Runs before first paint (external file: the CSP forbids inline scripts) to avoid a theme flash.
(function () {
  var t = localStorage.getItem("pms-theme") || "system";
  var dark = t === "dark" || (t === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
})();
