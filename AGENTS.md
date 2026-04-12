# AGENTS.md

## Project
Dacnote Retro Homepage

## Goal
Build a retro-style personal homepage, inspired by a simplified Douban-like profile page.

This is:
- a personal homepage
- a lightweight public record page
- a place to track 想做 / 在做 / 做过

This is not:
- an Apple bento landing page
- a SaaS dashboard
- a blog system
- a heavy CMS

## Core Sections
The page must include:
1. Personal info card
2. 想做
3. 在做
4. 做过

## Style
- retro
- simple
- calm
- personal
- text-first
- lightly nostalgic
- readable and restrained

Avoid:
- heavy card walls
- flashy gradients
- excessive animation
- dashboard-like UI
- overly modern product page style

## Users
### Visitors
- can browse
- can click links
- cannot edit

### Owner
- can log in
- can enter edit mode
- can add, edit, delete, move, and reorder entries
- can manage records directly on the page

## Editing
Only the owner can edit.

The owner must be able to:
- add a new record
- choose 想做 / 在做 / 做过
- edit title and description
- optionally add link, tags, and date
- delete a record
- move a record between sections
- reorder records

Visitors must never see editing controls.

## Data Model
Each entry should support fields like:
- id
- title
- description
- section
- link
- tags
- date
- sortOrder

Sections:
- want
- doing
- done

## Build Order
1. Rebuild the page visually in the new retro direction
2. Create the personal info card
3. Build the three sections: 想做 / 在做 / 做过
4. Render sample entries from structured data
5. Add owner-only edit mode
6. Support add / edit / delete / move / reorder
7. Use localStorage first
8. Leave room for real login and backend persistence later

## Rules for Agents
- keep the page simple
- keep the page personal
- prefer lists over heavy cards
- do not turn it into a dashboard
- do not expose edit controls to visitors
- do not overbuild the UI
- prefer readability and atmosphere over extra features