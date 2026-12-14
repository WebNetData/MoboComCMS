// Isolated visual regression. Run from the repo root with Playwright, axe-core and esbuild 0.28.2 available.
// No application server or user session. All requests, including writes, are intercepted.
const fs = require("fs"),
  { build } = require("esbuild"),
  { chromium, expect } = require("@playwright/test");
(async () => {
  const app = await build({
    stdin: {
      resolveDir: process.cwd(),
      loader: "tsx",
      contents:
        "import {createRoot} from 'react-dom/client'; import Shell from './src/components/pay/merchant-shell';import Dashboard from './src/components/pay/Dashboard';createRoot(document.getElementById('root')).render(<Shell locale='fa' theme='light'><Dashboard initialView={location.pathname.split('/').pop()}/></Shell>)",
    },
    bundle: true,
    write: false,
    jsx: "automatic",
    tsconfig: "tsconfig.json",
    outdir: "out",
    loader: { ".css": "local-css" },
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [
      {
        name: "test",
        setup(b) {
          b.onResolve(
            {
              filter:
                /AppLink$|next-auth\/react$|routing\/navigation$|ThemeLangControls$|ProfilePortrait$|\/(checkout-funnel|ledger-discrepancies|merchant-period|receiving-usage)$/,
            },
            (a) => ({ path: a.path, namespace: "mock" }),
          );
          b.onLoad({ filter: /.*/, namespace: "mock" }, (a) => ({
            contents: a.path.endsWith("AppLink")
              ? 'export default "a"'
              : 'export const usePathname=()=>location.pathname,useSession=()=>({data:{user:{name:"مدیر فروشگاه"}},status:"authenticated"}),signOut=()=>{},useRouter=()=>({}),useSearchParams=()=>new URLSearchParams();export default ()=>null',
          }));
        },
      },
    ],
  });
  const browser = await chromium.launch({ channel: process.env.MOBOCOM_BROWSER_CHANNEL || undefined });
  try {
    const errors = [];
    const page = await browser.newPage({
      serviceWorkers: "block",
      reducedMotion: "reduce",
      locale: "fa-IR",
      viewport: { width: 1360, height: 900 },
    });
    page.on("pageerror", (e) => errors.push(e.message));
    const days = [38, 25, 45, 65, 55, 34, 80, 66, 67, 90, 68, 77, 85, 45].map((v, i) => ({
      date: "2026-12-" + String(i + 1).padStart(2, "0"),
      grossRial: String(v * 100000),
      count: i + 3,
      paidCount: i + 3,
      receivedRial: String(v * 100000),
      creditedRial: "1120000",
      netRial: "1120000",
      platformFeeRial: "40000",
      bankServiceFeeRial: "300",
      roundingRial: "0",
      creditedUsdt: "0",
    }));
    const data = {
      merchant: { id: "1", name: "فروشگاه پارس", status: "ACTIVE" },
      readiness: { incomingEnabled: true, bankFeedReady: true },
      terminals: [{ active: true, name: "فروشگاه پارس", id: "t1" }],
      stats: {
        trend: days,
        paidCount: 250,
        availableRial: "48720500",
        pendingSettlementRial: "1500000",
        grossRial: "120780000",
        creditedRial: "118000000",
        platformFeeRial: "2780000",
      },
      payments: days
        .slice(0, 4)
        .map((x, i) => ({
          id: "p" + i,
          externalId: "INV-0012" + i,
          terminalName: "سفارش آنلاین",
          createdAt: x.date,
          totalRial: x.receivedRial,
          netRial: x.netRial,
          status: i === 1 ? "PENDING" : "PAID",
        })),
      settlements: [],
      rails: [
        { id: "IRR_BANK", asset: "IRR", network: "بانکی", enabled: true },
        { id: "USDT_BSC", network: "BEP20", asset: "USDT", enabled: true },
      ],
      assetBalances: [{ currency: "USDT", availableAmount: "84.15" }],
    };
    let sent = 0,
      terminal = "",
      range = null,
      wrongRail = true,
      expired = false;
    const css =
      fs.readFileSync("src/app/jdate.css", "utf8") + app.outputFiles.find((x) => x.path.endsWith("css")).text;
    await page.route("**/*", async (r) => {
      const req = r.request(),
        url = new URL(req.url()),
        path = url.pathname;
      if (req.resourceType() === "document")
        return r.fulfill({
          contentType: "text/html",
          body:
            '<!doctype html><html dir="rtl" lang="fa"><meta charset="utf-8"><title>پذیرنده</title><style>@font-face{font-family:V;src:url(/Regular.ttf)}@font-face{font-family:V;src:url(/Bold.ttf);font-weight:600 900}html{font:16px V;--sds-color-border-default-default:#dbe1ea;--sds-color-text-default-default:#162336;--sds-color-text-default-secondary:#475871;--sds-color-background-default-secondary:#f3f6fa;--sds-color-background-default-default:#fff;--sds-theme-accent:#215abe;--sds-theme-accent-on:white;--primary:#215abe;--sds-color-brand-900:#183470;--sds-color-white-1000:#fff;--muted:#475871;--sds-color-text-positive-default:#07745b}*{box-sizing:border-box}body{margin:0}a{text-decoration:none;color:inherit}button,select,input{font:inherit;color:inherit}button{cursor:pointer;border:none;background:none}' +
            css +
            '</style><div id="root"></div></html>',
        });
      if (["/Bold.ttf", "/Regular.ttf"].includes(path))
        return r.fulfill({ path: "public/fonts/Vazirmatn-" + path.slice(1) });
      const ok = (data) => r.fulfill({ json: { ok: true, data } });
      if (path.endsWith("/overview")) return ok(data);
      if (path.endsWith("/reports")) {
        terminal = url.searchParams.get("terminalId");
        range = url.searchParams;
        return ok({
          from: days[0].date,
          to: days.at(-1).date,
          terminalId: terminal,
          settlements: [],
          days,
          totals: { ...days[0], paidCount: 133, receivedRial: "85300000" },
          closing: [{ currency: "IRR", credited: "70000000", paid: "60000000", difference: "10000000" }],
        });
      }
      if (path.endsWith("/settlement-center"))
        return ok({
          balances: [
            {
              currency: "IRR",
              availableAmount: "48720500",
              reservedAmount: "1500000",
              equivalentRial: "48720500",
              rateStatus: "CURRENT",
            },
            {
              currency: "USDT",
              availableAmount: "84.15",
              reservedAmount: "11.42",
              equivalentRial: "80390000",
              rateStatus: "STALE",
            },
          ],
          approvalThresholdRial: "1000000",
          maxScheduleDays: 30,
          destinations: [
            {
              id: "A",
              version: 1,
              active: true,
              label: "حساب اصلی",
              railId: "IRR_BANK",
              destination: "IR000000000000000000000000",
              asset: "IRR",
              network: "بانک",
            },
          ],
          calendar: { items: [] },
        });
      if (path.endsWith("/quotes"))
        return ok({
          id: "test",
          amountRial: "100000",
          sourceAmount: "100000",
          sourceCurrency: "IRR",
          feeRial: "500",
          rateRialPerUnit: "1",
          railId: wrongRail ? "USDT_BSC" : "IRR_BANK",
          asset: "IRR",
          network: "بانک",
          payoutAmount: "99500",
          expiresAt: new Date(Date.now() + (expired ? -60000 : 120000)).toISOString(),
        });
      if (req.method() === "POST" && path === "/api/pay/settlements") sent++;
      return ok({ items: [], total: 0, page: 1, pages: 1 });
    });
    for (const view of ["overview", "settlements", "reports"]) {
      await page.goto("https://merchant.invalid/pay/merchant/" + (view === "overview" ? "" : view));
      await page.addScriptTag({ content: app.outputFiles.find((x) => x.path.endsWith(".js")).text });
      await page.waitForTimeout(750);

      await expect(page.locator("main h1")).toBeVisible();
      await page.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
      await page.evaluate(() => document.fonts.ready);
      if (view === "overview") await expect(page.getByText("۱۳۳ پرداخت در بازه")).toBeVisible();
      if (view === "reports") await expect(page.locator("#pay-report-summary")).toBeVisible();
      if (view === "settlements") await expect(page.getByRole("button", { name: /کل موجودی/ })).toBeVisible();
      for (const width of [1360, 390, 320]) {
        await page.setViewportSize({ width, height: 920 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
        if (width === 390) {
          const errors = await page.evaluate(async () =>
            (await axe.run(document.querySelector("main"))).violations.map((v) => v.id),
          );
          expect(errors).toEqual([]);
        }
      }
      await page.setViewportSize({ width: 1280, height: 940 });
      if (view === "settlements") {
        const choose = page.getByRole("button", { name: /کل موجودی/ });
        const amount = page.getByLabel("مبلغ به ریال");
        const quote = page.getByRole("button", { name: "دریافت نرخ و کارمزد" });
        const confirm = page.getByRole("button", { name: "تأیید و ثبت درخواست" });
        await choose.click();
        await expect(amount).toHaveValue("48720500");
        await page.getByLabel("کیف پول مبدأ").selectOption("USDT");
        await choose.click();
        await expect(page.getByLabel("مبلغ USDT")).toHaveValue("84.15");
        await page.getByLabel("کیف پول مبدأ").selectOption("IRR");
        await amount.fill("100000");
        await page.getByLabel("مقصد ذخیره‌شده").selectOption("A");
        await quote.click();
        await expect(confirm).toBeDisabled();
        wrongRail = false;
        expired = true;
        await page.getByRole("button", { name: "به‌روزرسانی نرخ" }).click();
        await expect(page.getByText(/اعتبار نرخ به پایان/)).toBeVisible();
        await expect(confirm).toBeDisabled();
        expired = false;
        await page.getByRole("button", { name: "به‌روزرسانی نرخ" }).click();
        await expect(confirm).toBeEnabled();
        await amount.fill("200000");
        await expect(confirm).toHaveCount(0);
        await amount.fill("100000");
        await quote.click();
        await confirm.click();
        await expect(page.getByText(/درخواست تسویه ثبت شد/)).toBeVisible();
        if (sent !== 1) throw Error("submit count " + sent);
        console.log("max both units, reset, confirmation passed");
      }
      if (view === "reports") {
        await page.getByLabel("پایانه", { exact: true }).selectOption("t1");
        await page.getByRole("button", { name: "۷ روز اخیر" }).click();
        await expect(page.locator('a[download][href*="terminalId=t1"]')).toHaveCount(3);
        await expect(page.locator('a[download][href*="section=settlements"]')).toHaveCount(0);
        expect(Date.parse(range.get("to")) - Date.parse(range.get("from"))).toBe(6 * 86400000);
        const csv = new URL(
          await page
            .locator('a[download][href*="terminalId=t1"]')
            .first()
            .evaluate((link) => link.href),
        );
        expect(csv.searchParams.get("from")).toBe(days[0].date);
        expect(csv.searchParams.get("to")).toBe(days.at(-1).date);
        console.log("filtered exports passed");
      }
    }
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e.message.slice(0, 400));
  process.exitCode = 1;
});
