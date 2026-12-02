# NETIGATE 網聯科技 — 多語系官網（Astro i18n）

依現有 [www.netigate.com](https://www.netigate.com/) 的設計與文案重建的**多語系官網**，使用 **Astro**，內建 6 種語言與**自動翻譯機制**。

| 語言 | 代碼 | 網址 |
|------|------|------|
| 繁體中文（來源語） | `zh-TW` | `/`（根路徑） |
| 简体中文 | `zh-CN` | `/zh-CN/` |
| English | `en` | `/en/` |
| Tiếng Việt | `vi` | `/vi/` |
| ภาษาไทย | `th` | `/th/` |
| 日本語 | `ja` | `/ja/` |

> 路由規則比照官網：**繁中在根目錄**，其餘語言各自在 `/<代碼>/` 下。

---

## 快速開始

需要 **Node.js 18 以上**。

```bash
npm install
npm run dev        # 本機預覽 http://localhost:4321
npm run build      # 產生靜態網站到 dist/
npm run preview    # 預覽 build 結果
```

`npm run build` 產出純靜態檔（`dist/`），可部署到任何靜態主機（Netlify、Vercel、Cloudflare Pages、Nginx、S3…）。

---

## 專案結構

```
src/
├─ i18n/
│  ├─ config.js            # 語言清單、預設語言、標籤（改語言從這裡開始）
│  ├─ routes.js            # 主選單與頁面清單
│  ├─ ui.ts                # t() 翻譯函式（缺字自動回退到繁中）、路徑工具
│  └─ locales/
│     ├─ zh-TW.json        # ★ 來源語：所有文案先在這裡維護
│     ├─ zh-CN.json  en.json  vi.json  th.json  ja.json
│     └─ _locks.json       # 鎖定不被覆寫的鍵（人工審過的翻譯）
├─ layouts/BaseLayout.astro  # <head>/SEO/hreflang + Header + Footer + Cookie
├─ components/
│  ├─ Header.astro  Footer.astro  LanguageSwitcher.astro
│  └─ pages/               # 各頁內容（Home, Solutions, Hardware, …）
├─ pages/                  # 路由：根路徑(繁中) + [lang]/(其他語言)
├─ data/glossary.json      # 術語表：翻譯時固定不動的品牌／技術詞
└─ styles/global.css       # 品牌配色與全站樣式
public/images/             # logo 與主視覺（取自官網素材）
scripts/translate.mjs      # 自動翻譯腳本
```

---

## 多語系怎麼運作

1. **單一來源語**：所有文案**只在 `src/i18n/locales/zh-TW.json` 維護**。
2. 頁面透過 `t('key')` 取字；某語言缺某個鍵時，**自動回退顯示繁中**，網站不會開天窗。
3. 其他語言的檔案由**自動翻譯腳本**產生與補齊（見下）。
4. SEO 已處理：每頁自動輸出 `hreflang` 替代連結、`canonical`、Open Graph，並產生 `sitemap`。

### 新增／修改內容
- 改繁中 `zh-TW.json` → 執行 `npm run translate` → 其他語言自動補上缺的字。
- 只想改某一語言的用詞：直接編輯該語言的 JSON；把該鍵加進 `_locks.json`，之後 `--force` 也不會覆寫。

### 新增一個語言（例如韓文 `ko`）
1. `src/i18n/config.js`：在 `LOCALES` 加 `'ko'`，並補 `LOCALE_LABELS` / `LOCALE_HTML_LANG` / `HREFLANG`。
2. `scripts/translate.mjs`：在 `TARGETS` 與 `LANG_NAMES` 加 `ko`。
3. 執行 `npm run translate --locale ko`，產生 `locales/ko.json`。

---

## 自動翻譯腳本

```bash
# 1) 設定金鑰（擇一供應商）
cp .env.example .env     # 填入 OPENAI_API_KEY 或 DEEPL_API_KEY / GOOGLE_API_KEY

# 2) 只補「缺的」字（不覆寫既有翻譯）
npm run translate

# 其他用法
npm run translate:check              # 只檢查各語言缺幾個鍵，不呼叫 API
node scripts/translate.mjs --locale vi   # 只翻越南文
node scripts/translate.mjs --force       # 重翻全部（_locks.json 鎖定的除外）
```

- 支援 **OpenAI / DeepL / Google** 三種供應商（用 `TRANSLATE_PROVIDER` 切換）。技術性 B2B 文案建議用 OpenAI，術語較穩。
- **術語表** `src/data/glossary.json`：列在 `keep` 的詞（TANGRAM、IoT、SaaS、CNC、FFT…）翻譯時固定不動。
- 日期、電話、Email、純代碼等**非文字內容不會送 API**，直接沿用來源值。

---

## 關於內容現況（重要）

- **繁中 / 簡中 / 英文**：沿用官網現有三語文案，最貼近原站。
- **越南文 / 泰文 / 日文**：為**自動翻譯初稿**，已套術語表，建議請母語同事校稿後，把審過的鍵加入 `_locks.json`。
- 首頁為完整還原的範本；各主要頁（解決方案、硬體、軟體、SaaS、技術支援、關於我們、聯絡我們）內容齊備，可直接擴充。
- 視覺為**高度還原的重建**（品牌藍 `#00A9DA`／科技藍 `#007BFF`、微軟正黑體、白底模組化版面）。logo 與主視覺大圖取自官網素材並打包於 `public/images/`。若要 100% 對齊原站，提供原始 logo 向量檔與品牌色即可微調。

## 待接項目（交給你們後端）
- 聯絡我們「詢問表單」目前是前端 UI（`action="#"`），請接上你們的收件 API 或表單服務。
- 新聞中心目前為首頁精選清單；若要獨立新聞列表／內頁，可依相同 i18n 結構擴充。
- 部署前把 `astro.config.mjs` 的 `site` 改成正式網域。

---

© NETIGATE CO., Ltd. — 本專案為官網重建範本。
