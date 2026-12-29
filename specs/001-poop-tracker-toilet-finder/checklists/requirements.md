# Specification Quality Checklist: Poop Tracker and Toilet Finder

**Purpose**: Validate specification completeness and quality before proceeding to planning
**Created**: 2026-12-23
**Feature**: [spec.md](../spec.md)

## Content Quality

- [x] No implementation details (languages, frameworks, APIs)
- [x] Focused on user value and business needs
- [x] Written for non-technical stakeholders
- [x] All mandatory sections completed

## Requirement Completeness

- [x] No [NEEDS CLARIFICATION] markers remain
- [x] Requirements are testable and unambiguous
- [x] Success criteria are measurable
- [x] Success criteria are technology-agnostic (no implementation details)
- [x] All acceptance scenarios are defined
- [x] Edge cases are identified
- [x] Scope is clearly bounded
- [x] Dependencies and assumptions identified

## Feature Readiness

- [x] All functional requirements have clear acceptance criteria
- [x] User scenarios cover primary flows
- [x] Feature meets measurable outcomes defined in Success Criteria
- [x] No implementation details leak into specification

## Notes

- The Input line quotes the original request word for word, so it still names the chosen technologies. The requirements, scenarios, and success criteria do not, with one exception: FR-077 names Docker because the request asked for it by name.
- No clarification markers were needed. The gaps below were filled with defaults and recorded under Assumptions. Review them first:
  - Signed-out entries are carried into the account on sign-in.
  - Sign-in is required for shared actions (suggest a location, decide a suggestion).
  - Toilet locations come only from user suggestions that an admin approves, with no pre-loaded dataset.
  - Admin rules: decisions are final, admins are created outside the app, admin submissions are auto-approved, and admins have no personal poop tracking.
  - Admin analytics definitions: "total locations" counts approved ones, "active" means signed in or used the app while signed in, and the chart ranges are 30 days, 12 months, and all years.
- The admin rules and analytics definitions above were confirmed by the user on 2026-12-23.
- The carry-over of signed-out entries into the account on sign-in was confirmed by the user on 2026-12-23.
- Logging an entry is a Log new entry button with a full-screen place drawer (Home, Unpinned Location, then the nearest approved toilets). This was specified by the user on 2026-12-23. Defaults added around it, to review:
  - Nothing is preselected, and Save entry stays disabled until a place is chosen.
  - The drawer shows up to 10 nearest approved locations.
  - Signed-out users can pick a pinned toilet, and it counts toward that toilet's number once the entry joins an account.
  - "Entered here" counts different users with at least one linked entry. The icon is a display only (not a button): active when the viewer has a linked entry, grayed out otherwise. Entries are created only through Log new entry and removed by deleting them from the history.
  - Add in the Unpinned Location dialog sends a signed-out user to sign-in.
  - An Unpinned Location entry is never linked to a location added afterward.
- The development environment was changed on 2026-12-25 at the user's request (Update 4): one `docker compose up` starts every service and the app in a browser, with Docker as the only install needed to try the app. FR-077 names Docker Compose and its command because the request asked for it by name. Defaults added around it, to review:
  - The native app shells and the automated tests still run on the developer's machine.
  - Sample data loads only on the first start and after a reset, never over existing data.
  - Every published port can be moved with one setting.
- The map changes in Update 5 (2026-12-26) were specified by the user. Defaults added around them, to review:
  - "Center the screen" means the middle of the part of the map left visible above the half-height drawer, since the drawer would cover the screen's true center.
  - Tapping an empty part of the map leaves the details drawer open. It closes by swiping down, the back button, or tapping another toilet.
  - A search result is never shown closer than street level. An area such as a city or province fits the screen as a whole.
  - The locations button matches the add button's size and colors, and slides out with the other controls during the add flow (FR-040).
  - The map follows the app's dark mode switch rather than the device's appearance, as the existing assumption about dark mode already says.
- Banners (Update 6, 2026-12-26): the user asked to move them to the top and have them close by themselves after about 5 seconds with a progress bar. Defaults added around it, to review:
  - "Banners" are the two that floated at the bottom of the Map tab: the signed-out "Sign in to add a toilet" prompt and the "Can't load toilets" message. Toasts already come from the top, and inline messages inside a screen or drawer (empty states, form errors) are not banners.
  - The offline banner shows again whenever loading fails again, so a user who missed it is told on their next try.
  - The countdown does not pause while the banner is touched, and the user can close a banner early.
- The Dashboard changes in Update 7 (2026-12-28) were specified by the user, with a screen recording of a chat-style list grouped by day for the full history drawer. Defaults added around them, to review:
  - "Preferred height of 5 entries" with "limit the history to 10 entries": the list is 5 rows tall and scrolls; it holds the 10 latest entries plus the View More row. With fewer than 5 entries it is only as tall as its rows.
  - The jump to button is the pinned date label, as in the recordings. Its menu copies the second recording, with "Start of the chat" renamed "First entry" to fit a history. A day, or a shortcut, with no entries jumps to the nearest earlier day that has some.
  - The calendar and chart below the history keep their own controls and are not tied to the card's period either (SC-010 now compares them with the user's entries).
  - A range picked in reverse order is swapped rather than refused, since the range calendar orders the two taps itself.
- The card changes in Update 8 (2026-12-28) were specified by the user. Defaults added around them, to review:
  - The period bar uses short labels, Today, Week, Month, Year, and Range, because five joined segments with the full labels ("This month", "Specific range") do not fit one row on a 360 px phone. The label above the count still names the period in full, and a range shows its dates there.
  - The floating calendar is anchored below the period bar and floats over what is under it. Tapping outside or Escape keeps the previous range.
  - The animation is a fade with a slight grow from the anchor, within FR-004's 150 to 300 ms, and none with reduced motion.
- The map and list changes in Update 9 (2026-12-28) were specified by the user, who answered four questions (Clarifications, Session 2026-12-28). Defaults added around them, to review:
  - Votes on pending suggestions only means regular users now see every pending suggestion in their list, not only their own (FR-049). Other users' disapproved suggestions stay hidden.
  - A regular user cannot vote on their own suggestion. The count is upvotes minus downvotes, one vote per user, which can be removed or switched until the suggestion is decided.
  - The dark mode search bar shade comes from the text field inside it having its own fill. FR-030a makes the whole bar one color, matching the round buttons.
  - Removing X buttons covers buttons that close a drawer. The admin's disapprove X, the photo remove X, and the banner's close X keep their jobs (FR-004c).
  - While viewing a location with View in Map, the other map controls stay hidden and toilet icons do nothing, so the Back button and the bottom handle are the only ways out besides the device's back button.
  - Closing the add form without submitting returns to the pinning step with the pin kept (FR-043).
- The changes in Update 10 (2026-12-29) were specified by the user, with a screenshot of grouped settings rows, and eight answers (Clarifications, Session 2026-12-29). Defaults added around them, to review:
  - Signed-out visitors now see the pending suggestions too (read only), so pending suggestions are public, without a submitter name.
  - The Prefer not to say icon is an eye crossed out, read as "kept private". Male and Female use restroom sign figures drawn for the app.
  - Delete account moves into the Security section, below Change Password.
  - Names are 1 to 50 characters. A birthdate must give an age of at least 13 and not be before 1900.
  - Display name may be left empty at sign-up and then becomes the first and last name together.
  - The 60-day lock counts from the exact time of the change, and accounts made before this update set gender and birthdate once without a lock.
  - Suggestion History groups suggestions by the day they were made, and its jump to menu says "First suggestion".
  - View in Map from Suggestion History opens the Map tab, and coming back returns to Suggestion History on the same details.
- The changes in Update 11 (2026-12-29) were specified by the user, who answered two questions (Clarifications, Session 2026-12-29). Defaults added around them, to review:
  - The grayed-out arrows still answer a tap so the tooltip can show, like the add button at the suggestion limit, and they are marked disabled for screen readers.
  - Tapping the other arrow while the tooltip is open moves it to that arrow.
- Items marked incomplete require spec updates before `/speckit-clarify` or `/speckit-plan`.
