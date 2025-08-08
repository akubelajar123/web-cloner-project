const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");
const { mkdirp } = require("mkdirp");
const archiver = require("archiver");
const chalk = require("chalk");
const urlModule = require("url");

const OUTPUT_DIR = process.env.OUTPUT_DIR || path.join(__dirname, "output");
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:115.0) Gecko/20100101 Firefox/115.0";
const FAILED_LOG = [];

async function saveFile(filePath, content) {
  await mkdirp(path.dirname(filePath));
  fs.writeFileSync(filePath, content);
}

async function clonePageFull(targetUrl) {
  const hostname = new URL(targetUrl).hostname;
  const saveDir = path.join(OUTPUT_DIR, hostname);
  const assetsDir = path.join(saveDir, "assets");

  const browser = await puppeteer.launch({
    headless: "new",
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  const page = await browser.newPage();
  await page.setUserAgent(USER_AGENT);
  await page.setExtraHTTPHeaders({ "Accept-Language": "en-US,en;q=0.9" });

  // Simpan response langsung (untuk captcha & gambar)
  page.on("response", async (response) => {
    try {
      const url = response.url();
      const ct = response.headers()["content-type"] || "";

      if (!url.startsWith("http")) return;
      if (url.includes("google-analytics") || url.includes("gtag/js")) return;

      const parsed = new URL(url);
      let pathname = decodeURIComponent(parsed.pathname);
      let ext = path.extname(pathname);

      // Jika tidak ada ekstensi tapi image, tambahkan ekstensi dari content-type
      if (!ext && ct.startsWith("image/")) {
        const guessedExt = ct.split("/")[1].split(";")[0]; // image/png -> png
        pathname += "." + guessedExt;
        ext = "." + guessedExt;
      }

      if (!ext || !ct.startsWith("image/")) return;

      const relativePath = path.join("assets", pathname.replace(/^\/+/, ""));
      const filePath = path.join(saveDir, relativePath);

      const buffer = await response.buffer();
      await saveFile(filePath, buffer);
      console.log(chalk.green(`[✓] Captured image: ${url}`));
    } catch (err) {
      console.log(chalk.red(`[×] Failed (response) ${response.url()}`));
      FAILED_LOG.push(response.url());
    }
  });

  // Simpan file dari permintaan biasa
  page.on("requestfinished", async (req) => {
    try {
      const response = await req.response();
      const url = req.url();

      if (!url.startsWith("http")) return;
      if (url.includes("google-analytics") || url.includes("gtag/js")) return;

      const parsed = new URL(url);
      const pathname = decodeURIComponent(parsed.pathname);
      const ext = path.extname(pathname);
      if (!ext) return;

      const relativePath = path.join("assets", pathname.replace(/^\/+/, ""));
      const filePath = path.join(saveDir, relativePath);

      const buffer = await response.buffer();
      await saveFile(filePath, buffer);
      console.log(chalk.green(`[✓] ${url}`));
    } catch (err) {
      console.log(chalk.red(`[×] Failed ${req.url()}`));
      FAILED_LOG.push(req.url());
    }
  });

  console.log(chalk.cyan("⏳ Membuka halaman..."));
  await page.goto(targetUrl, { waitUntil: "networkidle2", timeout: 0 });

  // Scroll agar semua konten lazy-load keluar
  await autoScroll(page);

  const html = await page.content();
  await saveFile(path.join(saveDir, "index.html"), html);

  await browser.close();
  console.log(chalk.green("\n✅ HTML & asset disimpan."));

  const zipPath = path.join(OUTPUT_DIR, `${hostname}_full.zip`);
  const output = fs.createWriteStream(zipPath);
  const archive = archiver("zip", { zlib: { level: 9 } });

  archive.pipe(output);
  archive.directory(saveDir, false);
  await archive.finalize();

  console.log(chalk.green(`✅ ZIP saved to ${zipPath}`));

  if (FAILED_LOG.length) {
    console.log(chalk.red("\n⚠ Gagal diunduh:"));
    FAILED_LOG.forEach((u) => console.log(" -", u));
  }
}

// Auto-scroll untuk lazy load dan infinite scroll
async function autoScroll(page) {
  await page.evaluate(async () => {
    await new Promise((resolve) => {
      let totalHeight = 0;
      const distance = 500;
      const timer = setInterval(() => {
        const scrollHeight = document.body.scrollHeight;
        window.scrollBy(0, distance);
        totalHeight += distance;
        if (totalHeight >= scrollHeight) {
          clearInterval(timer);
          resolve();
        }
      }, 300);
    });
  });
}

(async () => {
  const targetUrl = process.argv[2];
  if (!targetUrl) {
    console.error(chalk.red("⚠ Gunakan: node cloner_script.js https://example.com"));
    process.exit(1);
  }

  if (!/^https?:\/\//i.test(targetUrl)) {
    console.log(chalk.gray(`ℹ️ Menambahkan protokol https://`));
    await clonePageFull("https://" + targetUrl);
  } else {
    await clonePageFull(targetUrl);
  }
})();

