import { chromium } from "@playwright/test";
const out = process.argv[2];
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, storageState: ".auth/admin.json" });
const p = await ctx.newPage();
const shot = async (route, name, scrollEnd = false) => {
  await p.goto("http://localhost:7000" + route, { waitUntil: "networkidle" });
  if (scrollEnd) await p.evaluate(async () => { window.scrollTo(0, document.body.scrollHeight); await new Promise(r => setTimeout(r, 400)); });
  await p.waitForTimeout(2500);
  await p.screenshot({ path: `${out}/${name}.jpg`, type: "jpeg", quality: 62 });
};
await shot("/tienda", "tienda");
await shot("/", "footer", true);
await shot("/admin", "admin");
await b.close();
