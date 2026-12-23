# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Static HTML/CSS/JS on Vercel (repo github.com/edurvz/tribomanavi, uploaded through GitHub web). Live data comes from the Vercel function `api/dados.py` (5 min cache), with `dados.json` from GitHub Actions as fallback (`ferramentas/atualizar_dados.py`, Python stdlib, official Clash of Clans API via the RoyaleAPI proxy). No build step. GSAP allowed.

## Users

- **Clan members** (Tribo Manavi, about 40 players, mostly on phones): check the live war (score, who still has to attack, time left), CWL rounds, the Raid weekend, upcoming events and member stats.
- **Players thinking about joining**: find out who the clan is, its requirements, and how to ask to join.

The home page serves both at once: clan identity next to the live war.

## Product Purpose

The clan's own hub: live war and event data without opening the game, the rules and guides in one place, and a clear path for recruits. Success = members use it during war, recruits reach the leader on WhatsApp.

## Positioning

The only site with Tribo Manavi's own live data, rules and guides, written by its leadership.

## Operating Context

Clan focus is war and events: regular wars, the Clan War League (CWL), Raid Weekend (Capital), Clan Games. The war log is public. The WhatsApp group is approval-only: the site links to the leader, (14) 99715-8695, never to the group.

## Capabilities and Constraints

- Clan tag `#2R2RV022J`. Live from the API: clan level, war league, members (TH, role, trophies, donations), current war (both sides, attacks, enemy clan badge), war log, CWL group and rounds, last Raid, highlights (top donor, war MVP).
- Not in the API: Clan Games points. Event dates are computed from game rules and labelled approximate.
- API league names arrive in English and need translating.
- Pages: index, entrar, guerra, eventos, membros, sobre.

## Brand Commitments

- Clan logo: tribal warrior with crystal staff and coin bag, gold shield frame, purple background (`assets/logo-*.webp`). Colors from the logo: deep purple, gold, magenta, violet glow.
- The user's binding direction: everything should feel like Clash of Clans itself: buttons, fonts, panels, icons.
- Official Supercell art is allowed under the Supercell Fan Content Policy: non-commercial, art not altered or recolored, disclaimer on every page footer, no game name in the domain. Icons come from fankit.supercell.com.

## Evidence on Hand

Logo (3 sizes). Live API data. Guides, rules, notices and FAQ answers are written by the user only, and stay `[PREENCHER]` until then. Never invent strategies or clan facts.

## Product Principles

1. Live war information first: it is what members open the site for.
2. Feels like the game, so members recognise it at a glance.
3. Joining is one clear action: talk to the leader.
4. Only real data and the leadership's own words.

## Accessibility & Inclusion

Mostly phone use, often mid-game. Large tap targets, legible text over decorative styling, respect prefers-reduced-motion.
