const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { runInNewContext } = require("node:vm");

const script = readFileSync(join(__dirname, "../../docs/install.js"), "utf8");
const command = "brew install --cask snapre/tap/deploybar";

test("each published page has working install links, event paths and reporting coverage", () => {
  const docs = join(__dirname, "../../docs");
  const query = readFileSync(join(__dirname, "../../Scripts/website-analytics.graphql"), "utf8");
  const sitemap = readFileSync(join(docs, "sitemap.xml"), "utf8");
  for (const name of ["home", "vercel", "railway", "cloudflare"]) {
    const path = name === "home" ? "/" : `/${name}/`;
    const html = readFileSync(join(docs, path, "index.html"), "utf8");
    assert.ok(sitemap.includes(`<loc>https://deploy.bar${path}</loc>`));
    assert.ok(html.includes(`rel="canonical" href="https://deploy.bar${path}"`));
    assert.ok(html.includes(`id="command">${command}</code>`));
    assert.ok(html.includes(`src="${name === "home" ? "" : "../"}install.js"`));
    assert.equal(html.match(/class="button download" href="https:\/\/github\.com\/snapre\/DeployBar\/releases\/download\/v(\d+\.\d+\.\d+)\/DeployBar-\1-macOS\.zip"/g)?.length, 2);
    for (const action of ["download", "homebrew"]) {
      const file = `/events/${name}-${action}.txt`;
      assert.ok(query.includes(`"${file}"`));
      assert.equal(readFileSync(join(docs, file), "utf8").trim(), "OK");
    }
  }
});

function control(copy) {
  const listeners = {};
  const feedback = {};
  return {
    dataset: { copy }, feedback,
    closest: () => ({ querySelector: () => feedback }),
    addEventListener(type, listener) { (listeners[type] ??= []).push(listener); },
    async fire(type = "click", button = 0, isTrusted = true) {
      const event = { type, button, isTrusted, preventDefault() { this.canceled = true; } };
      for (const listener of listeners[type] ?? []) await listener(event);
      assert.ok(!event.canceled, "Leave native navigation intact");
    }
  };
}

function page(path = "/", { origin = "https://deploy.bar", privacy, fetch, writeText } = {}) {
  const download = control(), copy = control("command"), share = control("link");
  const requests = [], clipboard = [];
  const elements = {
    "a.download": [download], "[data-copy]": [copy, share],
    'link[rel="canonical"]': { href: "https://deploy.bar" + path },
    "#command": { textContent: command }
  };
  runInNewContext(script, {
    URL, location: new URL(origin + path + "?private=example#install"),
    document: {
      querySelector: key => elements[key], querySelectorAll: key => elements[key],
      createRange: () => ({ selectNodeContents() {} })
    },
    window: { getSelection: () => ({ removeAllRanges() {}, addRange() {} }) },
    navigator: { ...privacy, clipboard: { writeText: writeText ?? (async text => clipboard.push(text)) } },
    fetch: fetch ?? (async (url, options) => requests.push([url, { ...options }])),
    setTimeout() {}, clearTimeout() {}
  });
  return { download, copy, share, requests, clipboard };
}

test("only user download activations and successful command copies send fixed, anonymous GETs", async () => {
  const options = {
    mode: "same-origin", credentials: "omit", referrerPolicy: "no-referrer",
    cache: "no-store", redirect: "error", keepalive: true
  };
  for (const name of ["home", "vercel", "railway", "cloudflare"]) {
    const path = name === "home" ? "/" : `/${name}/`;
    const { download, copy, share, requests, clipboard } = page(path);
    await share.fire();
    await download.fire("auxclick", 2);
    await download.fire("click", 0, false);
    await copy.fire("click", 0, false);
    assert.deepEqual(requests, []);
    assert.equal(clipboard[0], "https://deploy.bar" + path);
    await download.fire();
    await download.fire("auxclick", 1);
    await copy.fire();
    assert.equal(clipboard.at(-1), command);
    assert.deepEqual(requests, [
      [`/events/${name}-download.txt`, options],
      [`/events/${name}-download.txt`, options],
      [`/events/${name}-homebrew.txt`, options]
    ]);
  }
});

test("previews, unknown pages and privacy opt-outs work without sending counts", async () => {
  for (const config of [
    { origin: "http://localhost:8080" },
    { origin: "http://deploy.bar" },
    { path: "/unknown/" },
    { privacy: { doNotTrack: "1" } },
    { privacy: { globalPrivacyControl: true } }
  ]) {
    const { download, copy, clipboard, requests } = page(config.path, config);
    await download.fire();
    await copy.fire();
    assert.deepEqual(clipboard, [command]);
    assert.deepEqual(requests, []);
  }
});

test("a denied copy offers the command for manual selection without counting it", async () => {
  const { copy, requests } = page("/", { writeText: async () => { throw Error("Denied"); } });
  await copy.fire();
  assert.equal(copy.feedback.textContent, command);
  assert.deepEqual(requests, []);
});

test("blocked requests cannot interrupt downloads or turn copy success into failure", async () => {
  for (const fetch of [() => { throw Error("Blocked"); }, async () => { throw Error("Offline"); }]) {
    const { download, copy, clipboard } = page("/", { fetch });
    await download.fire();
    await copy.fire();
    assert.deepEqual(clipboard, [command]);
    assert.ok(copy.dataset.copied);
  }
});
