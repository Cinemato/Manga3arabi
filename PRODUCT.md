# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

React + Vite + JavaScript + Tailwind CSS (frontend); ASP.NET Core 10 Web API + C# + Entity Framework Core + PostgreSQL (backend); Hangfire (background jobs); Python + PyTorch (image processing worker); external AI APIs via provider abstraction; AWS S3 (private file storage); Docker on Render.com (deployment, same pattern as WastaBot and JeemSeen).

## Users

Arabic-speaking manga fans who have manga files they want to read in Arabic. They upload their own pages or chapters, configure translation preferences, and receive privately stored translated results. They are not publishers or distributors — this is a personal translation tool.

## Product Purpose

Manga3arabi is a private, self-service AI translation tool. Users upload their own manga pages or entire chapters and get back translated images with Arabic text correctly rendered inside speech bubbles.

It is not a manga library, hosting platform, or distribution service. Every user's uploads, projects, and translated results are private and accessible only to that user.

Success means: a user uploads a chapter, the pipeline produces a readable Arabic translation with natural-looking text inside the original speech bubbles, and the user can read and download the result — all within an experience that feels unmistakably manga.

## Positioning

The only private, self-service tool built specifically for Arabic manga translation. The meaningfully different mechanism is end-to-end pipeline ownership: text detection, OCR, inpainting, and proper RTL Arabic rendering inside speech bubbles — not just a translation API bolted onto an image upload form.

## Operating Context

1. User uploads individual pages (PNG, JPG, WEBP) or a chapter archive (ZIP, CBZ).
2. User configures source language (Japanese, Korean, Chinese, English, or auto-detect) and Arabic target style (Modern Standard Arabic, Casual Arabic, Egyptian Arabic, Gulf Arabic).
3. The pipeline processes each page independently: detect text regions → OCR → translate → remove original text → reconstruct background → render Arabic → save.
4. User monitors per-page and overall progress; individual failed pages can be retried without restarting the chapter.
5. User reads the completed translation in the built-in reader and downloads pages or the full chapter.
6. Projects remain in the user's private dashboard; they can delete projects and associated files.

## Capabilities and Constraints

**Confirmed capabilities:**
- Upload formats: PNG, JPG, WEBP; ZIP and CBZ archives.
- Source languages: Japanese, Korean, Chinese, English, auto-detect.
- Target language: Arabic.
- Arabic styles: Modern Standard Arabic (default), Casual Arabic, Egyptian Arabic, Gulf Arabic.
- Per-page processing with independent retry support.
- Failed pages do not consume credits.
- Private storage with signed short-lived URLs; no predictable public file paths.
- Bilingual interface: Arabic (RTL) and English (LTR).
- Built-in manga reader: page-by-page and scroll navigation, zoom, fullscreen, original/translated comparison, keyboard and touch support, download.
- Credit model: freemium, ~30 free page credits per day (configurable — exact amount to be set after cost analysis).

**Constraints:**
- No public manga library or catalog.
- No user-to-user content sharing.
- No public profiles with uploaded or translated manga.
- No browsing other users' projects.
- Payment processing and advertisements deferred to post-MVP.
- GPU infrastructure deferred until CPU benchmarks prove insufficient.
- Must handle RTL Arabic shaping, letter-connection, ligatures, punctuation, and text fitting inside varied speech-bubble shapes.

**Undecided:**
- Exact upload size and page-count limits (to be determined after pipeline benchmarks).
- Final free-tier credit allowance (to be determined after cost-per-page analysis).
- Specific OCR and inpainting libraries (to be evaluated in Phase 1 research).
- AI translation provider (to be evaluated for Arabic quality, latency, and cost per page).

## Brand Commitments

**Name:** Manga3arabi — "3" represents the Arabic letter ع (ʿayn). This substitution is central to the brand identity and must be visually distinctive in every identity treatment.

**Visual direction (binding):** A full manga/comic-book aesthetic throughout the entire product — every screen, not only the landing page. This includes: comic panel borders, speech bubbles, halftone and screentone textures, manga-inspired typography, speed lines, impact bursts, comic-style badges, expressive shapes, dynamic backgrounds, playful icons, manga-inspired loading animations, and creative progress indicators. Colorful, energetic palette — not constrained to black and white.

**Animations (binding):** The interface should feel alive. Smooth page transitions, animated comic elements, hover and click effects, interactive buttons, playful loading and progress animations, scroll-based reveals, micro-interactions throughout. Respect `prefers-reduced-motion`. Performance is a constraint: animations must not make the interface slow.

**The manga reader exception:** The reader itself stays clean and practical. Decorative elements must never obstruct manga pages or make reading difficult.

**Avoid:** Generic AI SaaS templates, corporate-looking dashboards, excessive purple gradients, excessive glassmorphism, overly rounded cards everywhere, random decorative elements without purpose, cluttered layouts, childish-looking interfaces.

**Headline candidates (not final):** "Your manga. Your language." / "خلّي المانجا بالعربي!"

## Evidence on Hand

No existing designs, screenshots, codebase, assets, or testimonials. No benchmarks, case studies, or prior user data.

Do not fabricate testimonials, translation samples, pricing claims, or processing benchmarks. All demo content must be real and verified before appearing on any public surface.

Reference site for workflow and UX patterns: https://ai-manga-translator.com/ (for inspiration only — not affiliated).

## Product Principles

1. **Private by design.** Every user's uploads, projects, and results are theirs alone. Ownership is enforced server-side. No feature may expose one user's work to another.
2. **Visual craft is product.** The manga/comic aesthetic is a core requirement, not decoration. Every screen must uphold it. Generic SaaS drift is a product defect.
3. **Simple engineering.** Understandable, maintainable code over architectural sophistication. A simpler implementation that works is always preferred.
4. **Prove the pipeline first.** Translation quality is the product's core value. Validate the full pipeline — detection, OCR, inpainting, Arabic rendering — before building the full platform.
5. **Affordable from day one.** Start with CPU processing and affordable APIs. Measure actual cost per page before choosing infrastructure. Scale only when validated need exists.

## Accessibility & Inclusion

- Full bilingual support: Arabic (RTL) and English (LTR), including mixed content.
- Correct Arabic shaping, ligatures, and directionality in both the UI and the translated manga output.
- Animated elements must respect `prefers-reduced-motion`.
- Touch-friendly reader for mobile users.
- Keyboard navigation in the reader.
