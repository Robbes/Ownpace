// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The longest sentence a hold keeps, in characters: the platform's (managed
 * migration 0023) and one organisation's (0075, workplan 0143 T2d). The API
 * cuts what an operator typed at it, and the box they type one organisation's
 * in ends there, so nothing is lost without a sign. One long enough to be a
 * page is one nobody reads.
 */
export const HOLD_MESSAGE_MAX = 500;
