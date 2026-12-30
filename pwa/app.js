
let installPrompt = null;

const installButton = document.getElementById("install");
const status = document.getElementById("status");

window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  installPrompt = event;
  installButton.hidden = false;
});

installButton.addEventListener("click", async () => {
  if (!installPrompt) return;

  installPrompt.prompt();
  const result = await installPrompt.userChoice;

  status.textContent =
    result.outcome === "accepted"
      ? "Installation acceptée."
      : "Installation non effectuée.";

  installPrompt = null;
  installButton.hidden = true;
});

window.addEventListener("appinstalled", () => {
  status.textContent = "Nova est installée !";
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js")
      .catch(() => {
        status.textContent = "Mode hors ligne indisponible.";
      });
  });
}
