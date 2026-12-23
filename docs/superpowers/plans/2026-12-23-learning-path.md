# Learning Path Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Every account has its own starting truck, hidden lessons and daily list.
**Architecture:** `Progress` gains `path`, `reviews`, `today`; pure rules in `src/lib/path.ts`; `App` shows them for accounts only.
**Tech Stack:** React 19, Vitest. **Spec:** docs/superpowers/specs/2026-12-23-learning-path-design.md

## Review Focus
- Old saved progress without the new fields loads unchanged (Task 1).
- Two devices: newest path wins, ticks of the same day are combined, a reset drops the old list (Task 1).
- All lessons of a truck hidden: the next truck opens, nothing crashes (Task 1).
- New device with an existing account: not asked for a starting truck again (Task 2).

### Task 1: Rules and storage — `src/lib/{path,progress,merge}.ts`, `src/content/worlds.ts` + tests
### Task 2: Screens — `StartPicker.tsx`, `TodayList.tsx`, `App.tsx`, `TruckScene.tsx`, `Settings.tsx`, `styles.css` + tests, browser check
