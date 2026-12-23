# Feature Specification: Poop Tracker and Toilet Finder

**Feature Branch**: Not created yet. The constitution names feature branches `feature/task-###`, and no task id is assigned.

**Created**: 2026-12-23

**Status**: Draft

**Input**: User description: "build a poop tracker and a toilet finder app. the app is mobile-first. the app will use tauri2 with vue as the web framework. tailwindcss for the styling and shadcn-vue and the component library. the theme will be monochrome for now (default theme of shadcn-vue), and Motion for Vue (https://motion.dev/docs/vue) for the animations. postgresql as database. there will be a floating tab chooser, full radius, in the bottom center that toggles between tabs the dashboard, map, settings. in the dashboard, there will card with the amount of time the user has pooped. they can also toggle the date range, either this year, this month, this week, today, or a specific date-range. below that there will be a history of the users pooping logs. below that ther will be a calendar that the user can see with the poops they did. the calendar a poop in the date cell if the user has pooped that day and add a badge number if they pooped multiple times that day. below that, there will a line chart of their poop logs, y axis being the amount, and x being the day. it can only be toggled, yearly, monthly, weekly. in the map tab, there will be a whole screen of the map. this map will use mapcn-vue (http://mapcn-vue.com/). in the top, there will be a floating full width search bar, full radius, with a search icon on the right inside. and there will be toilet icons in the map that represents locations of toilets. if the map zooms out, the toilet icon cluster will be one toilet icon with a badge of how many toilets there are. if a user clicks a toilet icon, a drawer will appear from the bottom of the screen covering 1/2 of the screen, showing the details of the toilet, and also a toilet icon in to top right pertaining that the user can toggle if they pooped there, text will be '# have entered here'. there will also be a floating icon button in the bottom right with a toilet with a small plus icon. if this button is clicked, the button icon will turn to an x icon, the search bar will slide out and any floating ui also, and then there will be a text in the middle center prompting the user to pin a location after pinning a location, the icon button will turn into a checkmark. when click, a drawer will appear from the bottom covering the whole screen containg a form such as a checkmartk if it has a bidet, floor number, nearby, other details, and optional pictures. and then a full width button Add Location in the bottom. after adding, a toast will appear from the top, and the other uis will appear again such as the search bar, the floating add button, and the floating tab. there will also be a floating circular icon button at the left of the search bar, if you click it, a drawer will appear from the bottom covering the whole screen. this will contain a list of all added locations from the users. the list format is, icon then location, count upvote downvote. the location will be truncated if too long. if a user clicks an item from the list, the inside of the drawer will change to the details of the selected item. the map with the pinned location, and the checkmark has bidet, floor number, nearby, other details, and the optional pictures. there will be a back button to go back to the list. from the list, a user can upvote or downvote a suggestion and the count will update in realtime. in the settings tab, there will be basic settings list, such as account settings, switch to dark mode, a full width button of logout. if the user hasn't logged in yet, the logout button will be replaced with a row of sign in and sign up button. if the user hasn't signed in yet, their poop logs will be store locally, sqlite. they won't be able to add location also if they havent logged in."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Log poops and see how many I have had (Priority: P1)

A person opens the app on their phone and lands on the Dashboard. They record a poop, then see a summary card with how many times they have pooped in a chosen period, and a history list of their entries. This works without an account.

**Why this priority**: Tracking is the core of the product and the only part that needs no account, no network, and no other users. On its own it is a usable app.

**Independent Test**: Install the app fresh, log three entries, switch the date range through each option, and check the count and history match. Close and reopen the app and confirm the entries are still there.

**Acceptance Scenarios**:

1. **Given** a user on the Dashboard, **When** they record a poop, **Then** a new entry with the current date and time appears at the top of the history and the count on the summary card goes up by one.
2. **Given** entries exist across several days, **When** the user picks "Today", "This week", "This month", or "This year", **Then** the card shows only the number of entries inside that period, and the history shows the same entries.
3. **Given** the user picks "Specific date range", **When** they choose a start date and an end date, **Then** the card and history cover only entries from the start date through the end date, both days included.
4. **Given** a user who is not signed in, **When** they log entries and close the app, **Then** the entries are still there on the next launch, with no network connection needed.
5. **Given** a user who has never logged anything, **When** they open the Dashboard, **Then** the card shows zero and the history shows an empty message that points to the way to record a poop.
6. **Given** an entry the user logged by mistake, **When** they delete it from the history, **Then** it disappears and the card count goes down by one.

---

### User Story 2 - See my pattern on a calendar and a chart (Priority: P2)

Below the history, the user sees a calendar that marks the days they pooped and a line chart that shows how many times per day they pooped over a week, a month, or a year.

**Why this priority**: These views turn raw entries into insight, which is why a person keeps using a tracker. They depend on Story 1 data and add no new data entry.

**Independent Test**: Seed entries on several days, including one day with three entries. Check the calendar marks and badge, then switch the chart between weekly, monthly, and yearly and compare the plotted points to the seeded data.

**Acceptance Scenarios**:

1. **Given** the user pooped once on a day, **When** they view the calendar, **Then** that day's cell shows a poop icon with no badge.
2. **Given** the user pooped three times on a day, **When** they view the calendar, **Then** that day's cell shows a poop icon with a badge reading 3.
3. **Given** a day with no entries, **When** the user views the calendar, **Then** that day's cell shows no icon and no badge.
4. **Given** the user moves the calendar to another month, **When** that month has entries, **Then** the marks and badges for that month appear.
5. **Given** the line chart, **When** the user selects weekly, monthly, or yearly, **Then** the chart shows one point per day of that period, with the day on the horizontal axis and the number of poops on the vertical axis.
6. **Given** a period with no entries, **When** the chart is shown, **Then** it displays a flat line at zero and not an error.
7. **Given** the chart, **When** the user looks for other views, **Then** only weekly, monthly, and yearly are offered.

---

### User Story 3 - Find toilets on the map (Priority: P2)

On the Map tab, the user sees a full-screen map with toilet icons for every shared toilet location. They can search, zoom, tap a toilet to read its details, and mark that they pooped there.

**Why this priority**: Finding a toilet is the second half of the product and the reason to open the app away from home. It needs shared location data, so it ranks just behind tracking.

**Independent Test**: With a set of known locations stored, open the Map tab, zoom out and in, tap a toilet, read the details, and toggle "entered here" with a signed-in account.

**Acceptance Scenarios**:

1. **Given** the user opens the Map tab, **When** the map loads, **Then** it fills the screen, a pill-shaped search bar floats at the top with a search icon on its right inside, and toilet icons mark the saved locations in view.
2. **Given** several toilets close together, **When** the user zooms out, **Then** they merge into one toilet icon with a badge showing how many toilets it stands for, and zooming back in splits them again.
3. **Given** a toilet icon, **When** the user taps it, **Then** a drawer rises from the bottom and covers half the screen, showing the toilet's details: whether it has a bidet, the floor number, nearby landmarks, other details, and photos.
4. **Given** the details drawer, **When** it opens, **Then** a toilet icon sits at the top right with the text "N have entered here", where N is the number of people who marked this toilet.
5. **Given** a signed-in user who has not marked a toilet, **When** they tap the top-right toilet icon, **Then** it switches to its active state, N goes up by one, and a poop entry linked to that toilet is added to their history.
6. **Given** a signed-in user who has marked a toilet, **When** they tap the icon again, **Then** it switches off, N goes down by one, and the linked entry is removed.
7. **Given** a user who is not signed in, **When** they tap the top-right toilet icon, **Then** they are asked to sign in and no count changes.
8. **Given** the user types in the search bar, **When** they submit, **Then** the map moves to the matching place or toilet location.
9. **Given** an area with no saved toilets, **When** the user views it, **Then** the map shows no icons and a short message says no toilets are saved nearby.

---

### User Story 4 - Add a toilet location (Priority: P3)

A signed-in user taps the add button, drops a pin where a toilet is, fills in a short form, and submits it so everyone can see the new location.

**Why this priority**: Community contributions fill the map, but the map is useful for browsing before anyone adds a toilet. The flow also needs accounts, so it comes after the browse flow.

**Independent Test**: Sign in, tap the add button, pin a spot, complete the form, and submit. Confirm the toast appears, all floating controls return, and the new toilet shows on the map and in the locations list.

**Acceptance Scenarios**:

1. **Given** a signed-in user on the Map tab, **When** they tap the add button (a toilet with a small plus), **Then** its icon turns into an X, the search bar, the locations button, and the bottom tab bar slide out of view, and a message in the middle of the screen asks the user to pin a location.
2. **Given** the add flow is active, **When** the user taps a spot on the map, **Then** a pin appears there and the X button turns into a checkmark. Tapping another spot moves the pin.
3. **Given** the add flow is active, **When** the user taps the X, **Then** the flow ends, nothing is saved, and all hidden controls return.
4. **Given** a pin is placed, **When** the user taps the checkmark, **Then** a drawer rises to cover the full screen with a form: a checkbox for "has a bidet", a floor number, a nearby field, an other-details field, an optional photo picker, and a full-width "Add Location" button at the bottom.
5. **Given** the form, **When** the user leaves every optional field empty and taps "Add Location", **Then** the location is saved with only the pin.
6. **Given** a completed form, **When** the user taps "Add Location", **Then** the drawer closes, a toast slides down from the top confirming the addition, the search bar, add button, and tab bar return, and the new toilet appears on the map.
7. **Given** the form, **When** the user adds photos, **Then** they appear as previews and can be removed before submitting.
8. **Given** a user who is not signed in, **When** they tap the add button, **Then** they are asked to sign in and the add flow does not start.
9. **Given** submission fails, **When** the user taps "Add Location", **Then** the form stays open with everything they entered, and an error message explains what to do.

---

### User Story 5 - Browse and vote on contributed locations (Priority: P3)

A circular button beside the search bar opens a full-screen list of all locations that users have added. The user can read each row, upvote or downvote, and open a location to see all of its details.

**Why this priority**: Voting lets the community flag good and bad entries. It adds quality control on top of the add flow, so it comes last among the map features.

**Independent Test**: With several locations saved, open the list, check truncation of a long location, vote on one row from one signed-in session, and check the count changes on a second signed-in session without a refresh.

**Acceptance Scenarios**:

1. **Given** the Map tab, **When** the user taps the circular button left of the search bar, **Then** a drawer rises to cover the full screen with a list of every user-added location.
2. **Given** the list, **When** it is shown, **Then** each row has a toilet icon, then the location text, then the upvote count and downvote count.
3. **Given** a location text longer than the row, **When** it is shown in the list, **Then** it is cut off with an ellipsis and does not wrap or push the counts out of view.
4. **Given** a signed-in user, **When** they tap upvote on a row, **Then** the upvote count goes up by one right away and the control shows their vote.
5. **Given** a user who upvoted, **When** they tap downvote on the same row, **Then** their upvote is withdrawn and a downvote is counted, so a user has at most one vote per location.
6. **Given** a user who upvoted, **When** they tap upvote again, **Then** the vote is withdrawn.
7. **Given** two users have the list open, **When** one votes, **Then** the other sees the new counts within a couple of seconds without refreshing.
8. **Given** the list, **When** the user taps a row, **Then** the drawer content switches to that location's details: a small map showing the pin, the bidet answer, floor number, nearby, other details, and photos, with a back button.
9. **Given** the details view, **When** the user taps the back button, **Then** the list returns at the same scroll position.
10. **Given** a user who is not signed in, **When** they tap a vote control, **Then** they are asked to sign in and counts do not change. They can still read the list and open details.

---

### User Story 6 - Settings, account, and appearance (Priority: P3)

The Settings tab holds account settings, a dark mode switch, and either a logout button or sign in and sign up buttons. The bottom tab bar lets the user move between Dashboard, Map, and Settings.

**Why this priority**: The app works without account features at first, but sign-in unlocks shared features, and appearance choices are expected on a mobile app.

**Independent Test**: Switch tabs using the tab bar, flip the dark mode switch and restart, sign up, sign out, and sign back in.

**Acceptance Scenarios**:

1. **Given** any tab, **When** the user looks at the bottom of the screen, **Then** a floating pill-shaped tab bar sits at the bottom center with three choices, Dashboard, Map, and Settings, and the current tab is highlighted.
2. **Given** the tab bar, **When** the user taps another tab, **Then** that tab's screen opens with a short transition.
3. **Given** a signed-in user on Settings, **When** they view the list, **Then** it shows Account settings, a dark mode switch, and a full-width Logout button.
4. **Given** a user who is not signed in, **When** they view Settings, **Then** the Logout button is replaced by a row with Sign in and Sign up buttons.
5. **Given** the dark mode switch, **When** the user turns it on, **Then** the whole app switches to a dark monochrome look right away, and the choice is remembered on the next launch.
6. **Given** a user who is not signed in and has logged entries on this device, **When** they sign up or sign in, **Then** those entries are added to their account and show in their history, calendar, and chart.
7. **Given** a signed-in user, **When** they tap Logout, **Then** they return to the signed-out state and see only entries stored on this device while signed out.
8. **Given** a signed-in user, **When** they open Account settings, **Then** they can view and change their display name and their password.

---

### Edge Cases

- No network on the Map tab: the map and shared locations cannot load. The user sees a clear message and a retry action. The Dashboard keeps working with local data.
- Location permission is denied: the map opens on a default area and the user can still search and browse.
- A pin lands on or beside an existing location: the existing location is shown and the user may still add the new one.
- A user selects a specific date range where the end date is before the start date: the app asks for a valid range and does not change the card.
- A user selects a date range that includes future dates: the future part simply holds no entries.
- Day boundaries: entries belong to the day in the device's local time zone.
- A very large photo or too many photos are chosen: the user is told about the limit and can pick again, and the rest of the form stays filled.
- A location is removed while another user is viewing it: the viewer sees a message that it is no longer available and returns to the map or list.
- A user votes while offline: the vote is not counted and the user is told it could not be saved.
- Sign-in fails because of wrong credentials: a clear error is shown and local entries are untouched.
- The same user taps a toggle or vote control repeatedly: the final state matches the last tap, and counts never go below zero or count one user twice.

## Requirements *(mandatory)*

### Functional Requirements

**Navigation and appearance**

- **FR-001**: The app MUST be designed first for phone-sized screens and remain usable on larger ones.
- **FR-002**: The app MUST show a floating, pill-shaped tab bar at the bottom center with three tabs: Dashboard, Map, and Settings, and MUST highlight the active tab.
- **FR-003**: The app MUST use a monochrome visual theme with a light and a dark variant.
- **FR-004**: Screen changes, drawers, toasts, and the hiding and showing of floating controls MUST use short animations.

**Dashboard: tracking**

- **FR-005**: Users MUST be able to record a poop from the Dashboard, which stores an entry with the current date and time.
- **FR-006**: Users MUST be able to delete an entry from their history.
- **FR-007**: The Dashboard MUST show a card with the number of entries inside the selected period.
- **FR-008**: The period MUST be selectable as This year, This month, This week, Today, or a custom start and end date.
- **FR-009**: The Dashboard MUST show a history list of entries in the selected period, newest first, below the card.
- **FR-010**: The Dashboard MUST show a calendar below the history. A day with at least one entry MUST show a poop icon, and a day with more than one entry MUST also show a badge with the count.
- **FR-011**: Users MUST be able to move the calendar between months.
- **FR-012**: The Dashboard MUST show a line chart below the calendar with days on the horizontal axis and the number of poops per day on the vertical axis.
- **FR-013**: The chart MUST offer only weekly, monthly, and yearly views.

**Dashboard: storage and accounts**

- **FR-014**: Entries made while signed out MUST be stored on the device and MUST remain available after the app restarts and without a network connection.
- **FR-015**: Entries made while signed in MUST be stored in the user's account and be available on any device where the user signs in.
- **FR-016**: When a user signs in or signs up on a device that holds locally stored entries, the system MUST add those entries to the account without losing or duplicating any.

**Map: browsing**

- **FR-017**: The Map tab MUST show a full-screen interactive map with a floating, pill-shaped, full-width search bar at the top and a search icon at its right inside.
- **FR-018**: The map MUST show a toilet icon for each saved toilet location.
- **FR-019**: When toilets are close together at the current zoom level, the map MUST combine them into one toilet icon with a badge giving how many toilets it holds, and MUST split them again as the user zooms in.
- **FR-020**: Tapping a toilet icon MUST open a drawer from the bottom covering half the screen with the toilet's details: bidet availability, floor number, nearby landmarks, other details, and photos.
- **FR-021**: The details drawer MUST show a toilet icon at the top right with the text "N have entered here", where N is the number of users who marked that toilet.
- **FR-022**: A signed-in user MUST be able to toggle that icon on to mark that they pooped at the toilet, and off to undo it. Turning it on MUST add a linked entry to their history, and turning it off MUST remove that entry.
- **FR-023**: The search bar MUST find places by name or address and saved toilet locations, and MUST move the map to the chosen result.

**Map: adding locations**

- **FR-024**: Only signed-in users MUST be able to add a toilet location. A signed-out user who tries MUST be asked to sign in.
- **FR-025**: A floating button at the bottom right, showing a toilet with a small plus, MUST start the add flow.
- **FR-026**: When the add flow starts, the button icon MUST change to an X, the search bar, the locations button, and the tab bar MUST slide out of view, and a prompt in the center of the screen MUST ask the user to pin a location.
- **FR-027**: The user MUST be able to place a pin by tapping the map and to move it by tapping elsewhere. Once a pin exists, the button icon MUST change to a checkmark.
- **FR-028**: Tapping the X MUST cancel the flow, discard the pin, and restore all hidden controls.
- **FR-029**: Tapping the checkmark MUST open a full-screen drawer with a form containing: a has-bidet checkbox, a floor number, a nearby field, an other-details field, optional photos, and a full-width "Add Location" button at the bottom.
- **FR-030**: The pin MUST be the only required input. All form fields and photos MUST be optional.
- **FR-031**: On success, the system MUST save the location, close the drawer, show a confirmation toast from the top, restore all hidden controls, and show the new toilet on the map.
- **FR-032**: On failure, the system MUST keep the drawer open with the user's input intact and show an error message.

**Map: location list and voting**

- **FR-033**: A floating circular icon button to the left of the search bar MUST open a full-screen drawer listing every user-added location.
- **FR-034**: Each list row MUST show a toilet icon, the location text, the upvote count, and the downvote count, and MUST truncate the location text with an ellipsis when it is too long.
- **FR-035**: Tapping a row MUST replace the drawer content with that location's details: a map showing the pin, the has-bidet answer, floor number, nearby, other details, and photos, plus a back button that returns to the list.
- **FR-036**: A signed-in user MUST be able to upvote or downvote a location from the list. Each user MUST have at most one vote per location, MUST be able to change it, and MUST be able to withdraw it.
- **FR-037**: Vote counts MUST update on every open screen in real time, without a manual refresh.
- **FR-038**: Signed-out users MUST be able to read the list and details but MUST be asked to sign in when they try to vote.

**Settings and accounts**

- **FR-039**: The Settings tab MUST list Account settings, a dark mode switch, and a full-width Logout button.
- **FR-040**: When no user is signed in, the Logout button MUST be replaced by a row containing Sign in and Sign up buttons.
- **FR-041**: Turning on dark mode MUST change the whole app to the dark variant immediately, and the choice MUST persist across launches.
- **FR-042**: Users MUST be able to create an account, sign in, and sign out.
- **FR-043**: Signed-in users MUST be able to view and change their display name and password in Account settings.
- **FR-044**: After sign-out, the device MUST show only entries that were stored locally while signed out.

**Development environment**

- **FR-045**: A developer MUST be able to start every supporting service the app needs during development (the shared database and any backend services) with one command, using Docker, without installing those services by hand.
- **FR-046**: The development environment MUST start with the database set up and filled with sample data: a test account and a handful of toilet locations with votes, so every screen can be tried right away.
- **FR-047**: A developer MUST be able to stop the environment with one command and reset it to the sample-data state with one command.
- **FR-048**: The steps to start, stop, and reset the environment MUST be written down in the project's README.

### Key Entities

- **User account**: A person who signed up. Has a display name, sign-in credentials, and owns their poop entries, added locations, votes, and "entered here" marks.
- **Poop entry**: One recorded poop. Has a date and time and belongs either to a signed-out device or to a user account. May link to the toilet location where it happened.
- **Toilet location**: A pin on the map added by a user. Has coordinates, a readable location text, whether it has a bidet, a floor number, nearby landmarks, other details, optional photos, the user who added it, and counts for upvotes, downvotes, and "entered here".
- **Photo**: An image attached to a toilet location.
- **Vote**: One user's upvote or downvote on one toilet location. A user has at most one vote per location.
- **Visit mark**: A record that one user pooped at one toilet location. It links the user, the location, and the poop entry it created.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A user can record a poop in no more than 2 taps from the Dashboard, and the new entry shows in the history and count in under 1 second.
- **SC-002**: 90% of first-time users record their first entry without any help or instructions.
- **SC-003**: A signed-out user's entries survive 100% of app restarts and work with no network connection.
- **SC-004**: After a user signs in or signs up, 100% of the entries made on that device while signed out appear in the account, with none duplicated.
- **SC-005**: A user can find a nearby toilet and read its details within 10 seconds of opening the Map tab.
- **SC-006**: A signed-in user can add a new toilet location in under 2 minutes, from tapping the add button to seeing the confirmation toast.
- **SC-007**: A vote made by one user shows on other users' open screens within 2 seconds.
- **SC-008**: The map stays responsive when panning and zooming with 5,000 saved locations in the loaded area, with no pause the user would notice.
- **SC-009**: Every screen is fully usable on a 360 pixel wide phone display without sideways scrolling.
- **SC-010**: The calendar and chart match the history exactly for the same period, with zero mismatched counts.
- **SC-011**: A developer who has Docker installed can go from a fresh checkout to a running development environment with sample data in under 10 minutes, not counting the time to download images, by running one command.

## Assumptions

- The technology choices stated in the Input above (app framework, styling, component library, animation, map, shared database, and local database) are fixed constraints for the planning step. They are kept out of the requirements on purpose.
- The only way toilet locations enter the map at launch is through user contributions. The app ships with no pre-loaded toilet dataset.
- Pinned locations are published right away, with no moderation step. Voting is the quality signal, and a low score does not remove a location on its own.
- The location text shown in the list comes from the pin's address or place name, and falls back to its coordinates when no address is found.
- Recording a poop on the Dashboard uses the current date and time. Users can correct mistakes by deleting an entry.
- The history list follows the same period as the summary card.
- The chart shows one point per day for each period. A yearly chart therefore has a point for each day of the year.
- Weeks start on the first day used by the device's locale. Days follow the device's local time zone.
- Anything that changes shared data (marking "entered here", adding a location, voting) needs a signed-in user. Reading shared data does not.
- Signing in uses an email address and password. Other sign-in methods are out of scope for this version.
- Photos are limited in number and size per location. The default is up to 5 photos per location.
- Dark mode is a manual switch. Following the device's appearance setting automatically is out of scope.
- Docker (with Docker Compose) is the standard way to run the supporting services during development. The native app shell and its mobile toolchains run on the developer's own machine, since they need the host's windowing system and device tools. The local on-device database also runs inside the app and needs no container.
- Docker covers local development only. How the app and its services are hosted in production is decided later.
- The Map and shared data need a network connection. Only the Dashboard works offline.
- Translations into other languages, push notifications, editing a location after it is added, and reporting or removing other users' locations are out of scope for this version.
