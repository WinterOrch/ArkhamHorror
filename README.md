# Arkham Horror LCG — Web Companion

A browser companion for *Arkham Horror: The Card Game*. It runs the card game online. This repository is a fork of the upstream open-source project ([halogenandtoast/ArkhamHorror](https://github.com/halogenandtoast/ArkhamHorror)); the fork adds a full **deck builder** and Simplified Chinese localization.

- Play: run the game's scenarios in your browser.
- Build: assemble investigator decks before you play.
- Read: use the interface in English or Simplified Chinese.

📖 [中文说明](README.zh-CN.md) · 🐛 [Report issues / feedback](https://github.com/WinterOrch/ArkhamHorror/issues)

## What this fork adds

The upstream project provides the online game. This fork builds on it in three layers, described below in the order you meet them in the interface.

### 1. Deck builder (new page)

The deck builder is a three-column workspace: investigator, collection, deck.

- **Choose an investigator.** A picker lists every investigator. Selecting one loads their portrait, health, sanity and four skills, plus the card classes they may use.
- **Browse the collection.** The middle column shows the cards you may build with. Filter by cycle, card type, slot or class, and search by name, text or traits. Results can be sorted in ascending or descending order, and your sort choice is remembered.
- **Add and remove cards.** Click (or tap) a card to add it. Right-click it, or click the count shown on the card, to remove it. Hovering a card opens a reading panel with its rules text.
- **Check legality.** The deck column reports missing cards, illegal copies and unmet requirements as you edit. Signature cards and weaknesses are added automatically and locked.
- **Save and continue.** A deck can be saved to your library and loaded again later for editing. You can also load a recommended deck as a starting point.
- **Hand off to play.** A legal deck can start a game directly.

### 2. Deckbuilding rules engine

The builder enforces the game's deckbuilding rules, so an illegal deck cannot be saved by accident.

- Class and level access per investigator, including limits on off-class cards.
- Trait-based access: whether a card may be taken, based on its traits.
- Exclusion lists: cards an investigator is explicitly forbidden from taking.
- Minimum-count requirements: some special investigators must include a minimum number of specific cards.
- Signature cards locked to their owner; copy limits counted by card title across printed versions.
- If the collection cannot be determined for an investigator, it is left empty with an explanation instead of guessing.

### 3. Chinese localization and presentation

- The interface and card data are available in Simplified Chinese.
- The builder uses a 1920s archival visual language: serif display type, parchment stat plates and class shields.
- The builder adapts to phone-sized screens, so you can build decks on mobile too.

## Running it

The site has two parts: a backend API (Haskell) and the frontend you interact with.

- **Dev:** `cd frontend && npm install && npm run dev` starts the Vite dev server, which proxies requests to the backend API.
- **Release + services:** `docker compose build && docker compose up -d` builds the backend API and serves the frontend. The site is then available on port 3000.
- **Restricted networks:** the build also works where upstream download hosts are unreachable; the mirror setup is documented in `docs/deckbuilder-design/`.
- **Tests (for developers):** a browser smoke suite covers the builder, including mobile viewports.

## Branches and merge plan

- `main` — integration branch; matches the fork's released baseline.
- `mobile-ux` — mobile and localization work; already contained in `deckbuilder`.
- `deckbuilder` — active development; contains `main` and `mobile-ux` in full.

Planned integration: `main` will be fast-forwarded to `deckbuilder`. `mobile-ux` will then be tagged and retired. Upstream changes are merged into `deckbuilder` periodically.

## Documentation

- Design and acceptance ledgers — documents recording design decisions and acceptance results: `docs/deckbuilder-design/`.
- Translation review archive: `frontend/translation-overrides/`.