# AI Vet Task — UI Design Notes

This document covers the UI-layer upgrade (presentation only). No API routes, data schema, JSON storage, auth logic, rate limiting, AI provider logic, security headers, or localStorage keys were changed.

## Scope / behavior preserved
- Routes and flows unchanged: `/`, `/login`, `/signup`, `/dashboard`, `/pets`, `/appointments`, `/prescriptions`, `/ai-assistant`.
- Existing API contracts and fetch behavior unchanged.
- Auth/session behavior unchanged (including demo owner/profile switching).
- `localStorage` keys preserved: `aivet_selected_pet_id` (existing), plus UI-only keys `aivet_theme` and `aivet_sidebar_collapsed`.
- Non-diagnostic AI disclaimer remains visible in dashboard and AI-related UI.

## Theming
- Tokens are defined as CSS variables in `src/app/globals.css` on `:root` (light) and `html[data-theme="dark"]` (dark).
- Modes: **System / Light / Dark** (default System). Resolved theme is applied as `data-theme` on `<html>`; selected mode as `data-theme-mode`.
- Persistence: `localStorage` key `aivet_theme`.
- No-flash init: `public/theme-init.js` runs via `next/script` (`beforeInteractive`) in `src/app/layout.js` to set theme before paint. No `dangerouslySetInnerHTML`, no `eval`.
- `color-scheme` is set for native controls/scrollbars.
- Theme transition is enabled only after mount (`html.theme-ready`) to avoid initial animation/flash.
- Theme control: topbar icon toggle + user menu segmented control; auth/landing pages include a theme toggle.

## Design tokens (summary)
- **Dark:** bg `#0B0D10`, surface `#12161C`, raised `#171C24`, sunken `#0F1318`, border `#222934`, text `#F3F5F8/#9AA4B2/#7D8794`, accent `#E5484D`.
- **Light:** bg `#F6F7F9`, surface `#FFFFFF`, raised `#FFFFFF`, sunken `#F1F3F6`, border `#E3E7ED`, text `#12161C/#586272/#7A8494`, accent `#D93A40`.
- **Status (soft/border variants in CSS):** success `#3FA46A`/`#2E8B57`, warning `#D29A3A`/`#B8791F`, danger/accent red, info `#7C8A99`/`#64748B`.
- **Radius:** 6/8/12/16 (`--r-sm/md/lg/xl`).
- **Shadows:** `--shadow-1/2/3` (subtle in light; dark includes soft inset highlight).
- **Focus:** `:focus-visible` ring using accent soft + accent (`--focus-ring`).
- **Motion:** `--ease-out`, `--ease-in-out`, `--dur-fast/base/slow` (120/180/280ms). Functional transitions only.

## Typography
- Fonts loaded with `next/font` in `src/app/layout.js`: Inter (`--font-sans`) and JetBrains Mono (`--font-mono`), `display: swap`.
- Numeric/tabular values use `.tabular` / `.mono` (`font-variant-numeric: tabular-nums`) where appropriate.
- Headings use tight hierarchy with negative letter-spacing on large titles.

## Layout
- **App shell:** fixed sidebar (desktop), collapsible to icon rail (persisted in `aivet_sidebar_collapsed`), mobile off-canvas drawer with backdrop, Escape close, route-change close, and body scroll lock.
- **Topbar:** sticky, title + theme toggle, mobile menu button.
- **Sidebar footer:** consolidated user menu (avatar/initials, name/email, appearance control, demo profile switcher labeled as demo/local, collapse control, sign out). Replaces noisy stacked footer.
- **Content:** max width ~1200px (`--max-width`) with responsive padding.
- **Responsive:** grids collapse at 1100/800/640px; landing/auth adapt on small screens; tables remain horizontally scrollable where already used.

## Components / patterns (CSS-based)
- Buttons: primary/secondary/ghost, small size, disabled neutral state (not muted red), loading spinner support.
- Inputs/selects/textareas: sunken surface, border/focus ring, consistent min height.
- Cards, stats, badges, notices/alerts, empty states, tables, auth cards.
- Skeletons: shimmer (`.skeleton`, `.skeleton-line/title/block`) with reduced-motion fallback.
- Popover/menu and segmented control styles used by shell/theme/profile menu.
- Chat layout styles preserved/improved for theme compatibility.

## Motion & accessibility
- Transitions are limited to color/background/border/shadow/transform/opacity (120–280ms).
- `prefers-reduced-motion: reduce` disables animations/transitions and skeleton shimmer.
- Visible keyboard focus via `:focus-visible`.
- Semantic landmarks/labels preserved; nav uses `aria-current`; mobile drawer has accessible button labels.
- No decorative/parallax/bouncy effects.

## Files added/updated (UI layer)
- Added: `public/theme-init.js`, `src/components/ui/ThemeProvider.js`, `src/components/ui/ThemeToggle.js`, dashboard `loading.js` files for dashboard/pets/appointments/prescriptions/ai-assistant, `DESIGN.md`.
- Updated: `src/app/layout.js`, `src/app/globals.css`, `src/app/page.js`, `src/app/(auth)/login/page.js`, `src/app/(auth)/signup/page.js`, `src/app/(dashboard)/layout.js`, `src/components/layout/Shell.js`, dashboard page UIs (`dashboard/pets/appointments/prescriptions/ai-assistant` page.js) for token-based styling/hierarchy.
- Not changed: `src/app/api/**`, `src/lib/**` (data/auth/ai/server logic), `next.config.mjs`, `data/*.json`, env files.

## Notes / intentional gaps
- Existing business logic and API behavior were kept identical; this pass focused on visual system, theming, shell, responsiveness, and loading/feedback polish.
- Native selects remain (styled consistently) rather than a custom combobox to avoid behavioral regressions.
- Confirm dialogs/toasts/custom table-card transforms can be layered in next without backend changes.
