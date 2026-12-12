// All deployment events below are local examples. No provider requests are made.
const root = document.documentElement;
const demo = document.querySelector(".demo");
const popover = document.querySelector("#popover");
const toggle = document.querySelector(".status-item");
const reopen = demo.querySelector(".reopen");
const play = demo.querySelector(".play");
const controls = demo.querySelectorAll("[data-state]");
const terminal = demo.querySelector(".terminal");
const notice = demo.querySelector(".notice");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const stages = {
  push:     { headline: "1 waiting", group: "In progress", status: "Queued" },
  building: { headline: "1 deploying", group: "In progress", status: "Building" },
  failed:   { headline: "1 failed deployment", group: "Needs attention", status: "Failed",
              title: "dashboard-web failed", message: "Build command exited with status 1" },
  ready:    { headline: "All clear", group: "Latest deployment", status: "Ready",
              title: "dashboard-web is ready", message: "Production · main · 9f42ac1" }
};
let timer;
let nextStep = 0;
let dueAt = 0;
let remaining = 0;

function renderStage(stage) {
  const state = stages[stage];
  root.dataset.stage = stage;
  demo.querySelector("#headline").textContent = state.headline;
  demo.querySelector("#active").textContent = Number(stage === "building");
  demo.querySelector("#waiting").textContent = Number(stage === "push");
  demo.querySelector("#attention").textContent = Number(stage === "failed");
  demo.querySelector("#group-name").textContent = state.group;
  demo.querySelector("#healthy").textContent = stage === "ready" ? "Other healthy deployments" : "Healthy";
  demo.querySelector("#build-status").textContent = state.status;
  demo.querySelector("#detail").textContent = stage === "failed" ? state.message : "Ship usage overview by mira";
  controls.forEach(button => button.setAttribute("aria-pressed", button.dataset.state === stage));
  terminal.hidden = Boolean(state.title);
  notice.hidden = !state.title;
  if (state.title) {
    notice.querySelector("strong").textContent = state.title;
    notice.querySelector("span").textContent = state.message;
  }
}

// Play once, then leave the result up for inspection. Manual selections always take priority.
const timeline = [
  { stage: "push", duration: 1800 },
  { stage: "building", duration: 3500 },
  { stage: "failed" }
];
function stopDemo(reset = true) {
  observer.disconnect();
  remaining = reset ? 0 : Math.max(0, dueAt - performance.now());
  clearTimeout(timer);
  timer = undefined;
  if (reset) nextStep = 0;
  play.textContent = nextStep ? "Resume demo" : "Replay demo";
  demo.classList.toggle("paused", !reset);
  demo.querySelector(".event").setAttribute("aria-live", "polite");
}

function scheduleStep(delay) {
  demo.classList.remove("paused");
  demo.querySelector(".event").setAttribute("aria-live", "off");
  play.textContent = "Pause demo";
  dueAt = performance.now() + delay;
  timer = setTimeout(advance, delay);
}

function advance() {
  const { stage, duration } = timeline[nextStep++];
  renderStage(stage);
  if (duration) scheduleStep(duration);
  else stopDemo();
}

play.addEventListener("click", () => {
  observer.disconnect();
  if (timer) stopDemo(false);
  else if (nextStep) scheduleStep(remaining);
  else advance();
});
controls.forEach(button => button.addEventListener("click", () => {
  stopDemo();
  renderStage(button.dataset.state);
}));
function expandDemo(expanded) {
  if (!expanded && timer) stopDemo(false);
  toggle.setAttribute("aria-expanded", expanded);
  popover.inert = !expanded;
  reopen.hidden = expanded;
}
toggle.addEventListener("click", () => {
  const bounds = demo.getBoundingClientRect();
  if (bounds.top >= innerHeight || bounds.top < 0) {
    expandDemo(true);
    demo.scrollIntoView({ block: "start" });
  } else {
    expandDemo(popover.inert);
  }
});
reopen.addEventListener("click", () => {
  expandDemo(true);
  play.focus({ preventScroll: true });
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && (demo.contains(document.activeElement) || document.activeElement === toggle)) {
    expandDemo(false);
    toggle.focus({ preventScroll: true });
  }
});
motion.addEventListener("change", () => {
  if (motion.matches && timer) stopDemo(false);
});
const observer = new IntersectionObserver(entries => {
  if (entries[0].intersectionRatio >= 0.45) {
    observer.disconnect();
    if (!motion.matches && !popover.inert) advance();
  }
}, { threshold: 0.45 });
observer.observe(demo);

// Keep the address of each setup guide shareable, including back/forward navigation.
const providerLinks = [...document.querySelectorAll(".directory nav a")];
const guides = document.querySelectorAll(".guides article");
function selectProvider() {
  const selected = providerLinks.find(link => link.hash === location.hash) || providerLinks[0];
  for (const link of providerLinks) {
    if (link === selected) link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
  }
  for (const guide of guides) guide.hidden = "#" + guide.id !== selected.hash;
}
selectProvider();
window.addEventListener("hashchange", selectProvider);
for (const link of providerLinks) {
  link.addEventListener("click", event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    if (location.hash !== link.hash) history.pushState(null, "", link.hash);
    selectProvider();
    document.querySelector(link.hash).scrollIntoView({ block: "nearest" });
  });
}

const clock = document.querySelector(".system-tray time");
const compactClock = matchMedia("(max-width: 620px)");
const time = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" });
const date = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric" });
function showTime() {
  const now = new Date();
  clock.dateTime = now.toISOString();
  clock.textContent = (compactClock.matches ? "" : date.format(now).replace(",", "") + " ") + time.format(now);
}
showTime();
compactClock.addEventListener("change", showTime);
setInterval(showTime, 15000);

for (const button of document.querySelectorAll("[data-copy]")) {
  const isLink = button.dataset.copy === "link";
  const text = isLink ? document.querySelector('link[rel="canonical"]').href : document.querySelector("#command").textContent;
  const feedback = button.closest(".actions, .brew").querySelector(".feedback");
  let reset;
  button.addEventListener("click", async () => {
    clearTimeout(reset);
    try {
      await navigator.clipboard.writeText(text);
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
