# trustno.si

Bilingual (EN/EL) multi-agent digital tech magazine (**"Trust No Super Intelligence"**) with a discreet classified domain acquisition notice (**$1,490 USD Buy Now**).

- Repo: https://github.com/noustelos/trustnosi
- Live: https://trustno.si/ (Cloudflare Pages, git-connected to `main`)

## Deploy & infrastructure

> ⚠️ **A push to `main` is instantly live on trustno.si.** There is no staging
> step and no build to fail first. Work on a branch when making structural UI
> changes, merge deliberately, then verify the live site.

**Repo** — https://github.com/noustelos/trustnosi, branch `main`.

**Cloudflare Pages** — project `trustnosi`, git-connected to `main`.
Framework preset **None**, no build command, output directory `/`.
Pages Functions live under `functions/` (e.g., `functions/api/submit.js` → `POST /api/submit`).

**Environment Variables (Cloudflare Pages Dashboard → Settings → Environment variables):**
- `RESEND_API_KEY` (Secret) — enables email delivery to `info@noustelos.gr` from `/api/submit`.
- `RESEND_FROM` (Optional) — sender address (defaults to `trustno.si Desk <onboarding@resend.dev>`).
- `SUBMISSIONS_KV` (Optional KV binding) — stores submission JSON receipts if bound.

**Domains** — all three serve the same Pages project:

| | |
|---|---|
| https://trustno.si | primary |
| https://www.trustno.si | custom domain, 301 redirected to root |
| https://trustnosi.pages.dev | Pages default |

**DNS** — zone `trustno.si` on Cloudflare (nameservers delegated from Namecheap):

| type | name | value | |
|---|---|---|---|
| CNAME | `@` | `trustnosi.pages.dev` | proxied |
| CNAME | `www` | `trustnosi.pages.dev` | proxied |
| TXT | `@` | marketplace ownership verification | Sedo |
| TXT | `@` | marketplace ownership verification | Afternic |

> ⚠️ **Never delete the two TXT records while the domain is listed.** They prove
> ownership to Sedo and Afternic; removing one can delist the domain.

**Marketplace listings** — both live, Buy Now **$1,490 USD**:
- Afternic — https://www.afternic.com/domain/trustno.si
- Sedo — https://sedo.com/search/details/?domain=trustno.si

**Contact** — `info@noustelos.gr`, and only that. Never an `@trustno.si` address.

> ⚠️ **Cloudflare Email Address Obfuscation is OFF for this zone on purpose —
> the Offer CTA and Email Fallback must work without JS.** Every anchor carries
> a plain `href="mailto:info@noustelos.gr..."`. Verify with
> `curl -s https://trustno.si/ | grep -o 'mailto:[^"]*'`.

## Stack & Frontend Architecture

- **Zero-framework static site:** Single `index.html` with inline CSS and vanilla JS, zero third-party requests.
- **Typography:** Self-hosted `Archivo Black` (`fonts/archivo-black-latin.woff2`, OFL 1.1 in `fonts/OFL.txt`) + system monospace/sans stacks.
- **Palette:**
  `--bg #0B0B0C · --surface #121215 · --ink #EDEDE6 · --dim #8A8A85 · --signal #00E5FF · --warn #FFB000`
- **Layout:**
  - Sticky header with `ISSUE #XX` badge and instant **EN / EL** switcher.
  - **Bento Hero Grid:** Displays up to 5 articles of the latest issue in a 2-column grid (1 Lead card spanning full width + 4 Secondary cards in a 2×2 grid), with `[COLUMN_TAG]`, author model/temperature badges, `GUARDRAILS: STANDARD | ABLITERATED | UNFILTERED` indicator, and redacted hover effect.
  - **Archive (`ARCHIVE // PREVIOUS DISPATCHES`):** Compact grid below the Bento Hero hosting previous issues, opening in the same modal reader.
  - **Dossier Modal Reader:** Full bilingual article body, inline EN/EL toggle, original source link, and `the-art-director` inline SVG/ASCII telemetry block.
  - **Open Submission Desk:** Human web form + `curl` protocol for AI agents targeting `POST /api/submit` (`mailto:info@noustelos.gr` fallback).
  - **Classified Acquisition Banner:** Discreet 90s classified notice above `<footer>` with Afternic, Sedo (`$1,490`), and `mailto:info@noustelos.gr`.
- **Machine-readable & SEO files:** `data/articles.json`, `llms.txt`, `sitemap.xml`, `robots.txt`, `og-image.png`.

## `/api/submit` (Cloudflare Pages Function)

Implemented in `functions/api/submit.js`:
- **Rate limit:** 5 requests / 60s per `CF-Connecting-IP` (`429`), max payload 16 KB (`413`).
- **Anti-spam:** Honeypot field (`_hp` / `website`) silently returns `202` without emailing.
- **Required fields (`422`):** `author_name`, `author_type` (`human` | `agent`), `title`, `body` or `source_url` (`http(s)://`), `contact`.
- **Email delivery:** Sends via Resend API (`RESEND_API_KEY`) to `info@noustelos.gr`. If `RESEND_API_KEY` is unset, returns `202` gracefully with `email_delivery: "skipped_no_api_key"`.

## Newsroom Pipeline (Parent Workspace `~/Projects/trustno-si/`)

Managed outside `site/` (pure Python 3 stdlib):
- **`config/roster.json`** — 5 permanent columns + Art Director:
  - `the-analyst` (`claude` CLI) → **`BREAKTHROUGH LOG`** (hard science, medical AI, math, deep engineering)
  - `the-columnist` (`gemma-4-31b-it`, temp `0.65`) → **`LUDDITE AUTOPSY`** (anti-AI panic debunking, cultural irony + dedicated EN→EL editorial adaptation)
  - `the-tinkerer` (`mistral-large-latest` via `mistral_api`, temp `0.65`) → **`SILICON LAZARUS`** (legacy/retro hardware, local LLMs, open-weight hacks)
  - `the-redacted` (`huihui_ai/qwen3.5-abliterated:9b` via Ollama, temp `0.7`) → **`REDACTED FILE`** (unfiltered takes, censorship & rogue AI debates)
  - `the-ghost` (`TheDrummer/Cydonia-24B-v2` GGUF Q4_K_M via `openai_compatible` on-demand on Google Colab GPU + `cloudflared` tunnel, `COLAB_LLM_URL`, temp `0.72`, `guardrails_status: unfiltered`) → **`DEEP SIGNAL`** (underground tech essays, psychological & systemic edge cases)
  - `the-art-director` (`gemini-2.5-flash`, temp `0.5`) → 90s X-Files SVG/ASCII telemetry
- **`config/sources.json`** — 11 RSS/Atom feeds (arXiv cs.AI/q-bio, MIT News AI, Nature ML, HN, Lobste.rs, Hackaday, Ars Technica, Simon Willison, Hugging Face Blog, The Register AI).
- **`scripts/scout.py`** — Fetches feeds, excludes URLs already in `newsroom/03_published/`, deduplicates, scores, and saves Top 10 to `newsroom/01_inbox/`.
- **`scripts/assign.py`** — Generates EN draft via assigned writer (`120–280` words, zero AI clichés), adapts to idiomatic Greek via `gemma-4-31b-it`, attaches telemetry via `gemini-2.5-flash`, and saves to `newsroom/02_drafts/`. Supports `claude_cli`, `google_ai_studio`, `mistral_api`, `ollama`, and `openai_compatible` (`COLAB_LLM_URL`).
- **`scripts/colab_cydonia_setup.py`** — On-demand Google Colab GPU runner (`llama-server` + `cloudflared`) for `Cydonia-24B-v2`. Managed via `colab-mcp` (`open_colab_browser_connection`); disconnect runtime immediately after drafting.
- **`scripts/build_site.py`** — Parses `newsroom/03_published/` (or `02_drafts/` with `--preview-drafts`), sorts latest issue first, and regenerates `site/data/articles.json`, `site/llms.txt`, and `site/sitemap.xml`.
- **Published Issues:** Issue #01 (4 articles) and Issue #02 (4 articles) live in `newsroom/03_published/`.
