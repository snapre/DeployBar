// Count fixed, first-party paths in Cloudflare. Never pass a visitor URL or clipboard contents.
const canonical = document.querySelector('link[rel="canonical"]').href;
const pages = new Map([
  ["https://deploy.bar/", "home"],
  ["https://deploy.bar/vercel/", "vercel"],
  ["https://deploy.bar/railway/", "railway"],
  ["https://deploy.bar/cloudflare/", "cloudflare"]
]);
function countAction(action) {
  const page = pages.get(canonical);
  if (!page || location.origin !== "https://deploy.bar" ||
      navigator.globalPrivacyControl || navigator.doNotTrack === "1") return;

  // A failed or blocked request must never interrupt a download or clipboard feedback.
  try {
    void fetch(`/events/${page}-${action}.txt`, {
      mode: "same-origin",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      cache: "no-store",
      redirect: "error",
      keepalive: true
    }).catch(() => {});
  } catch {
    // Some browsers and extensions disable fetch entirely.
  }
}

for (const link of document.querySelectorAll("a.download")) {
  link.addEventListener("click", event => {
    if (event.isTrusted && event.button === 0) countAction("download");
  });
  link.addEventListener("auxclick", event => {
    if (event.isTrusted && event.button === 1) countAction("download");
  });
}

for (const button of document.querySelectorAll("[data-copy]")) {
  const isLink = button.dataset.copy === "link";
  const text = isLink ? canonical : document.querySelector("#command").textContent;
  const feedback = button.closest(".actions, .brew").querySelector(".feedback");
  let reset;
  button.addEventListener("click", async event => {
    clearTimeout(reset);
    try {
      await navigator.clipboard.writeText(text);
      if (!isLink && event.isTrusted) countAction("homebrew");
      button.dataset.copied = isLink ? "Link copied" : "Copied!";
      feedback.textContent = isLink ? "Link copied. Open it on your Mac." : "Command copied. Paste it in Terminal.";
      reset = setTimeout(() => {
        delete button.dataset.copied;
        feedback.textContent = "";
      }, 3000);
    } catch {
      delete button.dataset.copied;
      feedback.textContent = text;
      const range = document.createRange();
      range.selectNodeContents(feedback);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    }
  });
}
