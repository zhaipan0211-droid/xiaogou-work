import { spawn } from "node:child_process";
import { chromium } from "../../Xiaogou-Work-3.0/运行版/node_modules/playwright-core/index.mjs";
import { binary } from "./source.mjs";
export async function inspect(n, run, env, counts) {
  const child = spawn(
    binary,
    ["--profile", "xiaogou", "--host", "127.0.0.1", "--port", "0", "--no-open"],
    { env, cwd: run + "/work", stdio: ["ignore", "pipe", "pipe"] },
  );
  let browser,
    log = "";
  child.stderr.resume();
  try {
    const url = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error("网页启动超时")), 20000);
      child.once("exit", () => {
        clearTimeout(timer);
        reject(Error("网页进程退出"));
      });
      child.stdout.on("data", (chunk) => {
        log += chunk;
        const u = log.match(/http:\/\/127\.0\.0\.1:\d+\/\?token=\S+/)?.[0];
        if (u) {
          clearTimeout(timer);
          resolve(u);
        }
      });
    });
    browser = await chromium.launch({ channel: "chrome", headless: true });
    const page = await browser.newPage({
      locale: "zh-CN",
      viewport: { width: 1390, height: 900 },
    });
    page.setDefaultTimeout(15000);
    await page.goto(url).catch(() => {
      throw Error("无法打开隔离网页");
    });
    const next = page
      .getByRole("button", { name: "继续", exact: true })
      .first();
    await Promise.race([
      next.waitFor(),
      page.locator(".sail-quick").first().waitFor(),
    ]);
    if (await next.isVisible()) await next.click();
    await page.waitForSelector(".sail-quick");
    const a = { beforeCalls: { ...counts } };
    if (n === 93) {
      const ed = page
        .locator(
          "[data-composer-seat] [contenteditable=true],[data-composer-seat] textarea",
        )
        .first();
      const value = () => ed.evaluate((el) => el.value ?? el.innerText);
      a.before = await value();
      await page
        .locator(".sail-quick button")
        .filter({ hasText: "出差申请" })
        .click();
      await page.waitForTimeout(1800);
      a.after = await value();
      a.editable = await ed.isEditable();
    } else {
      await page.getByText("连接器", { exact: true }).first().click();
      await page.getByText("重新检测", { exact: true }).first().click();
      await page.waitForTimeout(1600);
      a.connector = await page.locator(".yf-connectors").innerText();
      await page.screenshot({ path: run + "/connector.png" });
      await page.locator(".sail-nav").click();
      await page.waitForTimeout(1500);
      a.recent = await page.locator(".sail-list").innerText();
      a.retry =
        (await page.locator(".sail-list").getByText(/重试/).count()) > 0;
    }
    await page.screenshot({ path: run + "/page.png" });
    return { ...a, afterCalls: { ...counts } };
  } finally {
    child.kill();
    if(browser)await Promise.race([browser.close(),new Promise(resolve=>setTimeout(resolve,4500))]);
  }
}
