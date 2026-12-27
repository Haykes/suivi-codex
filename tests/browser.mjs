// Run from the project root after npm ci --ignore-scripts.
// node tests/browser.mjs http://127.0.0.1:8091/
// node tests/browser.mjs docs/index.html
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright-core");
const axe = require("axe-core");
const input = process.argv[2] ?? "http://127.0.0.1:8091/";
const target = /^(?:file|https?):/i.test(input)
  ? new URL(input)
  : pathToFileURL(resolve(input));
const fileMode = target.protocol === "file:";
const folder = new URL(".", target);
assert(
  fileMode
    ? !target.hostname
    : ["127.0.0.1", "localhost", "[::1]"].includes(target.hostname),
  "Utiliser un fichier local ou un serveur sur la boucle locale.",
);

const launchOptions = process.env.CHROME_PATH
  ? { executablePath: process.env.CHROME_PATH }
  : process.env.PLAYWRIGHT_BROWSERS_PATH
    ? { executablePath: chromium.executablePath() }
    : { channel: "chrome" };

const sample = {
  version: 1,
  threads: [{ state: "live", action: "command", context: 66, agents: 1, age: 3 }],
  activity: Array(24).fill(2),
};
const maxFileBytes = 256 * 1024;
const pageSize = 6;
const errors = [];
const browser = await chromium.launch({ headless: true, ...launchOptions });
try {
  const context = await browser.newContext({
    locale: "fr-FR",
    viewport: { width: 1440, height: 980 },
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  context.setDefaultTimeout(6000);
  const page = await context.newPage();
  await page.addInitScript({ content: axe.source });
  const find = (selector) => page.locator(selector);
  const click = (selector) => find(selector).click();
  const visible = (selector) => find(selector).waitFor({ state: "visible" });
  const hidden = (selector) => find(selector).waitFor({ state: "hidden" });
  const threads = find("#threads .thread");

  // Only initial navigation and reload may fetch local assets.
  let loadingPage = true;
  const interactionRequests = [];
  const isInMemory = (url) => /^(?:data|blob):/.test(url);
  context.on("request", (request) => {
    if (!loadingPage && !isInMemory(request.url())) {
      interactionRequests.push(request.method() + " " + request.resourceType());
    }
  });
  page.on("websocket", () => errors.push("Connexion WebSocket inattendue"));

  function isAllowedRequest(request) {
    if (request.method() !== "GET") return false;
    if (isInMemory(request.url())) return true;
    if (!loadingPage) return false;
    const url = new URL(request.url());
    return fileMode
      ? url.protocol === "file:" && url.href.startsWith(folder.href)
      : url.origin === target.origin;
  }
  await context.route("**/*", (route) => {
    const request = route.request();
    if (isAllowedRequest(request)) return route.continue();
    errors.push("Requête inattendue " + request.method() + " vers " + request.resourceType());
    return route.abort();
  });
  context.on("response", (response) => {
    if (response.status() >= 400) errors.push("HTTP " + response.status());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  await page.addInitScript(() => {
    window.testViolations = [];
    document.addEventListener("securitypolicyviolation", (event) => {
      window.testViolations.push(event.violatedDirective);
    });
  });

  async function checkErrors() {
    assert.deepEqual(await page.evaluate(() => window.testViolations), [], "Violation CSP");
    assert.deepEqual(interactionRequests, [], "Aucune requête, même locale, pendant les interactions");
    assert.deepEqual(errors, [], "Erreurs JavaScript, réseau ou console");
  }

  async function closeWithEscape(selector) {
    await visible(selector);
    await page.keyboard.press("Escape");
    await hidden(selector);
  }

  async function checkAccessibility(label) {
    const problems = await page.evaluate(async () => {
      const { violations } = await window.axe.run(document, {
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
      });
      return violations.map(({ id, nodes }) => [id, nodes.map((node) => node.target)]);
    });
    assert.deepEqual(problems, [], "Accessibilité de " + label);
  }

  async function assertWidths(width) {
    assert.equal(page.viewportSize().width, width);
    const overflow = await page.evaluate(() => {
      const doc = document.documentElement;
      const boxes = [doc, ...document.querySelectorAll("dialog[open]")];
      return boxes.map((box) => box.scrollWidth - box.clientWidth);
    });
    assert(overflow.every((px) => px <= 1), "Débordement horizontal à " + width + " px");
  }

  async function uploadBuffer(buffer, name = "test.suivi.json") {
    await find("#upload").setInputFiles({ name, mimeType: "application/json", buffer });
  }

  async function chooseFile(data) {
    await click("#open-import");
    await visible("#import-dialog");
    await uploadBuffer(Buffer.from(JSON.stringify(data)));
  }

  async function importSample() {
    await chooseFile(sample);
    await hidden("#import-dialog");
    await visible("#reset-import");
    assert.equal(await threads.count(), 1);
    assert.match(await threads.first().innerText(), /66\s*%/);
  }

  await page.goto(target.href);
  loadingPage = false;
  await visible("#content");
  assert.equal(await threads.count(), 6);
  await checkAccessibility("la page sombre");
  await click("#laptop");
  await visible("#rest");
  await hidden("#content");
  await click("#desktop");
  await visible("#content");
  await click("#pause");
  await visible("#rest");
  await hidden("#content");
  await click("#pause");
  await visible("#content");
  await hidden("#rest");

  const theme = () => find("html").getAttribute("data-theme");
  const initialTheme = await theme();
  await click("#theme");
  assert.match(await theme(), /^(dark|light)$/);
  assert.notEqual(await theme(), initialTheme);
  await checkAccessibility("la page claire");
  await click("#theme");
  if (initialTheme) assert.equal(await theme(), initialTheme);
  await click('#filters [data-filter="live"]');
  assert.equal(await threads.count(), 2);
  await threads.first().focus();
  await page.keyboard.press("Enter");
  await closeWithEscape("#detail-dialog");
  await click('#filters [data-filter="all"]');
  assert.equal(await threads.count(), 6);
  for (const hours of [6, 24]) {
    await click('#ranges [data-hours="' + hours + '"]');
    assert.equal(await find("#chart .bar").count(), hours);
  }
  await checkErrors();
  console.log("OK · Appareils, pause, apparence, filtres, clavier et durées.");

  for (const width of [1600, 1280, 1024, 768, 480, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await assertWidths(width);
    await click("#privacy");
    await visible("#privacy-dialog");
    await assertWidths(width);
    if (width === 390) await checkAccessibility("la notice de confidentialité");
    await closeWithEscape("#privacy-dialog");
    await threads.first().click();
    await visible("#detail-dialog");
    await assertWidths(width);
    if (width === 390) await checkAccessibility("la fiche de conversation");
    await closeWithEscape("#detail-dialog");
    await click("#open-import");
    await visible("#import-dialog");
    await assertWidths(width);
    if (width === 390) await checkAccessibility("l’import");
    await closeWithEscape("#import-dialog");
  }
  console.log("OK · Page et dialogues de 320 à 1 600 px.");
  console.log("OK · Contrôles automatisés avec axe-core " + axe.version + ".");

  // Reimport the downloaded bytes without rewriting the example.
  await click("#open-import");
  const [download] = await Promise.all([page.waitForEvent("download"), click("#example")]);
  assert.equal(await download.failure(), null);
  assert.match(download.suggestedFilename(), /\.suivi\.json$/);
  const chunks = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  const bytes = Buffer.concat(chunks);
  assert(bytes.length > 0 && bytes.length <= maxFileBytes);
  const device = JSON.parse(await find("#suivi-app").getAttribute("data-demo")).devices[0];
  assert.deepEqual(JSON.parse(bytes.toString("utf8")), {
    version: 1,
    threads: device.threads,
    activity: device.activity,
  });
  await uploadBuffer(bytes, download.suggestedFilename());
  await hidden("#import-dialog");
  await visible("#reset-import");
  assert.equal(await threads.count(), device.threads.length);
  await click("#reset-import");
  await checkErrors();
  console.log("OK · Téléchargement et réimportation du fichier d’exemple.");

  const maximum = {
    version: 1,
    threads: Array.from({ length: 220 }, () => ({
      state: "live",
      action: "coordination",
      context: 100,
      agents: 999,
      age: 525_600,
    })),
    activity: Array(24).fill(1_000_000),
  };
  await page.setViewportSize({ width: 320, height: 900 });
  await chooseFile(maximum);
  await hidden("#import-dialog");
  await visible("#pager");
  const metric = async (id) => Number((await find(id).innerText()).replace(/\s/g, ""));
  assert.equal(await metric("#count"), 220);
  assert.equal(await metric("#metric-live"), 220);
  assert.equal(await metric("#metric-agents"), 220 * 999);
  assert.equal(await metric("#metric-checks"), 220);
  assert.equal(await metric("#metric-actions"), 24_000_000);
  assert.equal(await metric("#volume"), 24_000_000);
  assert.match(await find("#amount").innerText(), /1\s*000\s*000\s+actions/);

  const lastPage = Math.ceil(maximum.threads.length / pageSize);
  async function checkPage(pageNumber) {
    const offset = (pageNumber - 1) * pageSize;
    const indicator = (await find("#page-count").innerText()).replace(/\s/g, "");
    assert.equal(indicator, pageNumber + "/" + lastPage);
    assert.equal(await threads.count(), Math.min(pageSize, maximum.threads.length - offset));
    assert.equal(await find("#prev").isDisabled(), pageNumber === 1);
    assert.equal(await find("#next").isDisabled(), pageNumber === lastPage);
    assert.equal(
      await threads.first().locator("strong").innerText(),
      "Conversation " + String(offset + 1).padStart(2, "0"),
    );
    await assertWidths(320);
  }

  await checkPage(1);
  await click("#next");
  await checkPage(2);
  await threads.first().click();
  await visible("#detail-dialog");
  assert.match(await find("#detail-list").innerText(), /999/);
  await assertWidths(320);
  await closeWithEscape("#detail-dialog");
  await click("#prev");
  await checkPage(1);
  // Use the same click handler without waiting for scrolling on each page.
  await page.evaluate((pageCount) => {
    for (let i = 1; i < pageCount; i++) document.getElementById("next").click();
  }, lastPage);
  await checkPage(lastPage);
  assert.equal(await threads.last().locator("strong").innerText(), "Conversation 220");
  await click("#reset-import");
  await hidden("#pager");
  await checkErrors();
  console.log("OK · 220 fils, 999 agents par fil, 24 millions d’actions et pagination à 320 px.");

  await chooseFile({ ...sample, unexpected: "champ interdit" });
  await visible("#import-error");
  assert((await find("#import-error").innerText()).trim().length > 0);
  await closeWithEscape("#import-dialog");
  assert.equal(await threads.count(), 6);
  await importSample();
  await click("#reset-import");
  assert.equal(await threads.count(), 6);
  await importSample();
  await checkErrors();
  loadingPage = true;
  await page.reload();
  loadingPage = false;
  await visible("#content");
  assert.equal(await threads.count(), 6);
  await hidden("#reset-import");
  await checkErrors();
  console.log("OK · Validation, import local, retour en démo et oubli au rechargement.");
} finally {
  await browser.close();
}
