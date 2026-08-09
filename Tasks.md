# Project Tasks

## Completed
- [x] Initial Project Setup
- [x] Database Schema (Profiles, Couples, Messages, Nudges, LocationShares)
- [x] Authentication (Supabase Auth)
- [x] Pairing Flow
- [x] Basic Dashboard Structure
- [x] Chat View (Read & Real-time)
- [x] Media Gallery (Read-only from messages)
- [x] Nudge Feature (Real-time)
- [x] Mood Indicator
- [x] Countdown Widget
- [x] Verify Chat Input & File Uploads (Code verified)
- [x] Verify Settings Implementation (Code verified)
- [x] Update Documentation (README.md updated)
- [x] Create Storage Migration (SQL file created)
- [x] Run `npm install`
- [x] Verify `.env` configuration (Reset for user input)
- [x] Create Consolidated Migration Script (`supabase/setup_new_project.sql`)
- [x] Connect User's Supabase Account
    - [x] Create Supabase Project (User done)
    - [x] Run `supabase/setup_new_project.sql` in SQL Editor (User action required)
    - [x] Update `.env` with new credentials
- [x] Fix RLS Policy Error on Signup (Implemented DB Trigger)
    - [x] Create Trigger Migration (`supabase/migrations/20260131120000_auto_create_profile.sql`)
    - [x] Update `useAuth.tsx` to rely on trigger
- [x] Run `npm run dev` (User verified login)
- [x] Fix All Linting Errors (68 errors → 0 errors, 12 warnings)
- [x] Remove Duplicate Nudge Button from Chat Input
- [x] Fix Calendar Page Rendering
- [x] Implement Onboarding Flow
    - [x] Fix missing `handleThemeSelect` function
    - [x] Add theme selection step
    - [x] Add progress tracking
    - [x] Auto-redirect after completion
- [x] Create Data Cleanup Script
    - [x] SQL script to clear all test data
    - [x] User guide for data cleanup

## In Progress
- [ ] Location Sharing UI

## Backlog
- [ ] Voice Messages
- [ ] Unpairing Functionality
- [ ] Push Notifications
- [ ] Profile Editing
- [ ] Error Handling & Robustness Improvements
- [ ] Add theme_preference column to profiles table
- [ ] Storage cleanup UI (delete media files)
