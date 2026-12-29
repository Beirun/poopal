# Feature Specification: Poop Tracker and Toilet Finder

**Feature Branch**: Not created yet. The constitution names feature branches `feature/task-###`, and no task id is assigned.

**Created**: 2026-12-23

**Updated**: 2026-12-23 (added Docker for development, an admin role with location approval and an admin analytics dashboard, then a place-choosing drawer for logging entries); 2026-12-25 (one command starts the whole development stack, the app included); 2026-12-26 (map interactions, control placement and colors, search zoom, and the Settings sign-in buttons; then banners at the top that close by themselves); 2026-12-28 (the Dashboard card, history, full history drawer, and range calendar; then a period bar at the top of the card, a floating range calendar, and animated menus; then an even search bar in dark mode, votes on pending suggestions, sliding location details with View in Map, drawers without X buttons, and a reworked pinning step); 2026-12-29 (a full-width Pin Location button, a list of pending suggestions only with the submitter's own upvote, Suggestion History, Account Settings in Profile and Security sections, personal details at sign-up, and the Privacy Policy and Terms and Conditions; then grayed-out vote buttons with a Sign in to vote tooltip for signed-out visitors, and a history that is always 5 rows tall; then an outline mascot on the empty state of every list)

**Status**: Draft

**Input**: User description: "build a poop tracker and a toilet finder app. the app is mobile-first. the app will use tauri2 with vue as the web framework. tailwindcss for the styling and shadcn-vue and the component library. the theme will be monochrome for now (default theme of shadcn-vue), and Motion for Vue (https://motion.dev/docs/vue) for the animations. postgresql as database. there will be a floating tab chooser, full radius, in the bottom center that toggles between tabs the dashboard, map, settings. in the dashboard, there will card with the amount of time the user has pooped. they can also toggle the date range, either this year, this month, this week, today, or a specific date-range. below that there will be a history of the users pooping logs. below that ther will be a calendar that the user can see with the poops they did. the calendar a poop in the date cell if the user has pooped that day and add a badge number if they pooped multiple times that day. below that, there will a line chart of their poop logs, y axis being the amount, and x being the day. it can only be toggled, yearly, monthly, weekly. in the map tab, there will be a whole screen of the map. this map will use mapcn-vue (http://mapcn-vue.com/). in the top, there will be a floating full width search bar, full radius, with a search icon on the right inside. and there will be toilet icons in the map that represents locations of toilets. if the map zooms out, the toilet icon cluster will be one toilet icon with a badge of how many toilets there are. if a user clicks a toilet icon, a drawer will appear from the bottom of the screen covering 1/2 of the screen, showing the details of the toilet, and also a toilet icon in to top right pertaining that the user can toggle if they pooped there, text will be '# have entered here'. there will also be a floating icon button in the bottom right with a toilet with a small plus icon. if this button is clicked, the button icon will turn to an x icon, the search bar will slide out and any floating ui also, and then there will be a text in the middle center prompting the user to pin a location after pinning a location, the icon button will turn into a checkmark. when click, a drawer will appear from the bottom covering the whole screen containg a form such as a checkmartk if it has a bidet, floor number, nearby, other details, and optional pictures. and then a full width button Add Location in the bottom. after adding, a toast will appear from the top, and the other uis will appear again such as the search bar, the floating add button, and the floating tab. there will also be a floating circular icon button at the left of the search bar, if you click it, a drawer will appear from the bottom covering the whole screen. this will contain a list of all added locations from the users. the list format is, icon then location, count upvote downvote. the location will be truncated if too long. if a user clicks an item from the list, the inside of the drawer will change to the details of the selected item. the map with the pinned location, and the checkmark has bidet, floor number, nearby, other details, and the optional pictures. there will be a back button to go back to the list. from the list, a user can upvote or downvote a suggestion and the count will update in realtime. in the settings tab, there will be basic settings list, such as account settings, switch to dark mode, a full width button of logout. if the user hasn't logged in yet, the logout button will be replaced with a row of sign in and sign up button. if the user hasn't signed in yet, their poop logs will be store locally, sqlite. they won't be able to add location also if they havent logged in."

**Update 1**: "update the spec to use docker for simple development"

**Update 2**: "update the spec to have an admin account. the admin account will be the one to approve the suggestions of the added locations. instead of the upvote downvote, there will be a check and x button. check mean approve, and x means disapprove. when clicking either one, a confirmation dialog will open to proceed or cancel. the dialog also includes a countdown progress bar that cancels when it runs out, 10 seconds. the dashboard will also be different, instead of the usual poop logs, it will be analytics of users registered linechart, count of daily users, count of new users today, a bar chart of users logged in or has used the app per day, per month, per year. a total locations, a number of current suggested locations."

**Update 3**: "in the dashboard, there's a Log new Entry button that adds a new log. this will use a drawer that appears from the bottom, in that drawer, the user will be prompted to where. it's either Home, Unpinned Location, or a the nearest pinned location. the Home and Unpinned Location are not linked to the locations. they are treated as somewhat placeholders if the user cant find the correct location. the Home and Unpinned Location are always the first 2 in the list. this drawer is similar to suggestions location drawer, but it shows the list of nearest locations instead. there will be a Save entry button in the bottom, full width. and if the user selects the Unpinned Location, after saving the entry, a dialog will appear to either add and pin a location. if Add, then it will redirect to the add button in the maps tab. if No Thanks, then it will just close."

**Update 4**: "lets modify the spec for the docker. let's make it similar to [another project of ours] where one docker compose up runs all services"

**Update 5**: "modify the spec. there are things i want you to modify 1. whenever you click a pinned location, i want the clicked location to center the screen with animation and the background to not blur so that the user can still drag the map and click another pinned location. i want the drawer animation, when click another pinned location if the drawer is open, to close the last drawer, and then open the new one. 2. dont display 'No toilets are saved nearby.' when no pinned location is nearby. 3. invert the color of the add location icon button 4. include the map light mode, check the styling repo again (https://github.com/Beirun/openstreetmap-style) 5. when a user searches for a location (e.g. Cebu) and the map glides to that location, i want it to not be super zoomed in 6. make the badge of the number cluster of pinned locations to be circle instead of square 7. move the location suggestion list icon from the top left to the bottom right above the add location icon. also, replace the icon to be similar to the add location icon but replace the plus icon with an avatar icon 8. make the sign in sign up button vertical not horizontal"

**Update 6**: "modify the spec to move the banners in the ui from the bottom to the top" and "also, dont make the banners permanent. make them disappear for about 5 seconds. add a progressbar countdown to the banner"

**Update 7**: "modify the history in the dashboard to have a preferred height of 5 entries. make the history scrollable after 5 entries 2. move the log new entry button below the count card. 3. move the today, this week, this month, this year, specific range button to be inside the card itself. dont include the history for their filters, make the history not part of the filtering. 4. limit the history to be 10 entries only, and add a "View More" button at the last entry(the eleventh). this will open a drawer from the bottom that covers the whole screen showing the list of entries of the user. include a jump to date button in the drawer. see latest video recording for reference. 5. for the specific date range button, use the range calendar component of shadcn-vue." The reference recording shows a chat-style list grouped by day, where each day starts with a centered date pill ("Today", "Wednesday, December 23") that has a small down arrow; the pill of the day being read stays pinned at the top while scrolling. A second recording shows the pill's menu: tapping it opens a dropdown under it with a "Jump to" list (Last week, Last month, Start of the chat) and a "Jump to specific date" month calendar with arrows to change month, today highlighted, and later days grayed out.

**Update 8**: "modify the specs again. 1. make the specific range button's calendar range picker to be a floating component 2. move the today, this week, this month, this year, specific range buttons to the top of the counter. also, dont make them a pill button, make them like a header-like, similar to a button group. 3. add entrance and exit animations to the range calendar animation and the Jump To button of the history"

**Update 9**: "modify the spec. 1. the search bar in the maps tab in dark mode has a different shade. 2. for regular users, bring back the upvote downvote feature in the user suggestions drawer. 3. in the location suggestions list, add a slide in animation when opening a suggested location. 4. Remove all the X buttons in the drawer. 5. in the details section of the user suggested location, add an overlay to the map and add a button 'View in Map'. what this do is it closes the drawer temporarily showing the map with the pinned location of the suggestion. 6. when adding a suggestion location, make the 'Tap the map to pin a location' to disappear after the user interacts with the map. also, remove the X button. instead, change it to be a Back button at the top left corner. for the save, after pinning a location, a 'Pin Location' button will appear from the bottom center (with slide-in animation)."

**Update 10**: "let's modify the spec. 1. make the 'Pin Location' button to be full width 2. only show the voteable locations in the suggested locations drawer. also, remove the pending pill since the voetable locations are pending anyways. change the Locations header to User Suggested Locations 3. in the Account Settings, change it to 2 sections, Profile and Security. in Profile, there's a Personal Info button. in the Secururity, there's a Change Password button. See latest screenshot for reference of the layout. when these buttons are clicked, they go to a new section similar to how you go to a new section when clicking Account Settings in the Settings tab. 4. add Gender, Birthdate, First Name, Last Name. these will be in the Personal Info section. all are editable, but the Gender and birthdate can only be changed after 60 days of editting it. Let's also include this during signing up. for the gender, use icons similar to comfort rooms male female. also include a Prefer not to say option, and for its icon, you come up with it on what is a suitable icon. 5. add terms and condition and Privacy Policy in the Settings under a new section called Policy. also add checkbox to the sign up page regarding this." Then: "for number 5, put it in the Settings but not under a new section. just stack it below the Dark mode option. it should be Account Settings, Dark Mode, Privacy Policy, Terms and Condition" and "make the Suggestion History settings similar to the History in the dashboard where it has a Jump To button". The reference screenshot shows grouped settings: a section title with a one-line description under it, then a rounded card of rows, each row a label with a chevron at its right, divided by thin lines.

**Update 11**: "let's do some modifications to the spec. 1. in the User Suggested Locations drawer, remove the 'Sign in to vote on these suggestions.' and bring back the upvote and downvote when a user isnt signed in. but just disable the upvote and downvote buttons and add a tooltip saying 'Sign in to vote' user clicks either one 2. in the Dashboard, make the History section to be the same height as when there are 5 entries. make it the min height"

**Update 12**: "create an svg for the empty state. make it an outline of the mascot. change the expression and pose, you decide on what. use this svg on empty states of lists"

**Update 13**: "fix its hands", then "can you make it not dotted. and then add tall grass behind the mascot", "make the grass not just lines, but outlines", "remove the ones between its feet", then "check the poopal-empty-state.png in the ~/Downloads convert that to svg and then use that", and finally "now, change only the expression, leave everything else".

**Update 14**: "for the darkmode of the empty state mascot. dont just invert the color. use this method: https://youtube.com/shorts/yRavle7OdkI" and "remove the color between its feet". The video ("Convert the black logo to white", Let's Design) shows a black line logo turned light for a dark background by filling its silhouette and cutting the lines out of it with Pathfinder, instead of recoloring the lines.

## Clarifications

### Session 2026-12-23

- Q: When a signed-in user logs an entry with no network, should it still be saved? → A: Yes. Save it on the device right away, show it in the history, and send it to the account automatically when the network returns.
- Q: Should a signed-in user be able to delete their own account from inside the app? → A: Yes. Account settings has a Delete account action with a confirmation step. It removes the user's entries and personal details. Locations they suggested stay, with no name attached.
- Q: If a user forgets their password, should the app let them reset it by email? → A: Yes. The sign-in form has a Forgot password link. The user enters their email and gets a link to set a new password.
- Q: For the admin's active-user figure and bar chart, what counts as a user having used the app on a day? → A: A signed-in user counts for a day if they sign in or open the app (or bring it back from the background) at any point that day.
- Q: Should one user be limited in how many suggestions can wait for admin review at once? → A: Yes. At most 5 pending suggestions per user. At the limit, the add button is grayed out, and tapping it shows a tooltip that explains the limit. The user can add again once one is decided.

### Session 2026-12-28

- Q: Which locations can a regular user upvote or downvote? → A: Only suggestions waiting for review. Admins see the counts next to check and X to help them decide. Approved and disapproved rows keep their final count, and their vote buttons are disabled.
- Q: With the X buttons gone, how does a user close a full-screen drawer? → A: By swiping it down by its handle or with the device's back button. There is no button at the top.
- Q: After View in Map closes the drawer, how does the user get back to the details? → A: A Back button at the top left, or a swipe up from the bottom of the screen, reopens the drawer on the same details.
- Q: What happens to the round add button while the user is pinning a location? → A: It slides out with the other controls. Back cancels the flow, and Pin Location opens the form.

### Session 2026-12-29

- Q: With the drawer showing only voteable locations, how does a user follow their own suggestions? → A: The drawer shows everyone's pending suggestions, the user's own included. Their own starts with their own upvote, so it counts 1, and its buttons stay on. A Suggestion History in the Settings tab lists the user's own suggestions with a Pending, Approved, or Disapproved pill, and works like the drawer's list: tap a row for its details, and View in Map.
- Q: Should "Disapproved" be renamed "Rejected"? → A: No. Disapproved stays everywhere.
- Q: What do admins and signed-out visitors see in the drawer? → A: Admins see every pending suggestion with its count, check, and X, and decided ones leave the list. Signed-out visitors see the pending suggestions with their counts, a "Sign in to vote" note, and no vote buttons.
- Q: Can the submitter take back or switch their automatic upvote? → A: Yes, like any vote.
- Q: Where does Suggestion History go, and who sees it? → A: Right after Account Settings, for signed-in regular users only.
- Q: What happens to the display name? → A: It stays, next to First Name and Last Name.
- Q: Are the personal details required at sign-up, and does sign-up start the 60-day lock? → A: First Name, Last Name, Gender, and Birthdate are required at sign-up. The lock starts from the first change made in Personal Info, so a sign-up mistake can be fixed once right away.
- Q: What do the Privacy Policy and Terms and Conditions say? → A: Drafts written from what the app really does, marked for review before launch.
- Q: What does the "Sign in to vote" tooltip do when a signed-out visitor taps a grayed-out arrow? → A: It shows the text only, next to the tapped arrow, and closes when they tap anywhere else, like the add button's limit tooltip.
- Q: With the history always 5 rows tall, how does it look with fewer entries? → A: The entries sit at the top of the box and the rest stays blank inside the same border. With no entries, the empty message is centered in the box.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Log poops and see how many I have had (Priority: P1)

A person opens the app on their phone and lands on the Dashboard. They see a summary card with how many times they have pooped in a chosen period, with a bar of period choices across its top, then the Log new entry button to record a poop (User Story 2 covers choosing where), then a history of their latest entries. This works without an account. (Admin accounts see a different Dashboard, described in User Story 8.)

**Why this priority**: Tracking is the core of the product and the only part that needs no account, no network, and no other users. On its own it is a usable app.

**Independent Test**: Install the app fresh, log three entries, switch the date range through each option, and check the count changes while the history keeps showing the latest entries. Log more than ten entries and open View More. Close and reopen the app and confirm the entries are still there.

**Acceptance Scenarios**:

1. **Given** a user on the Dashboard, **When** they tap Log new entry, choose a place, and tap Save entry, **Then** a new entry with the current date and time appears at the top of the history and the count on the summary card goes up by one.
2. **Given** entries exist across several days, **When** the user picks "Today", "Week", "Month", or "Year" in the period bar at the top of the card, **Then** the card shows only the number of entries inside that period, and the history is unchanged: it always shows the latest entries, whatever the period.
3. **Given** the user picks "Range" in the period bar, **When** a range calendar floats open over the screen just below the bar and they choose a start date and an end date on it (the first tap sets the start, the second sets the end, and the days between are highlighted), **Then** the calendar closes, and the card counts only entries from the start date through the end date, both days included. The history is unchanged. Tapping Range again reopens the calendar with the chosen range shown; tapping outside it or pressing Escape closes it without changing the range.
4. **Given** a user who is not signed in, **When** they log entries and close the app, **Then** the entries are still there on the next launch, with no network connection needed.
5. **Given** a user who has never logged anything, **When** they open the Dashboard, **Then** the card shows zero and the history, still as tall as 5 rows, shows an empty message centered in it that points to the Log new entry button.
6. **Given** an entry the user logged by mistake, **When** they delete it from the history or from the full history drawer, **Then** it disappears from both and the card count goes down by one if it was inside the period.
7. **Given** entries with different places, **When** the user views the history, **Then** each row shows the date and time and where the entry happened: Home, Unpinned Location, or the name of the pinned toilet location.
8. **Given** more than 5 entries, **When** the user views the history, **Then** the list is as tall as 5 rows and scrolls inside itself to show the rest, while the page around it stays put. With fewer than 5 entries, it is still as tall as 5 rows, with the entries at the top and blank space below them.
9. **Given** more than 10 entries, **When** the user scrolls to the end of the history, **Then** it shows the 10 latest entries and, as the eleventh row, a View More button. With 10 entries or fewer there is no View More button.
10. **Given** the user taps View More, **When** the drawer opens, **Then** it rises from the bottom, covers the whole screen, and lists all of the user's entries, newest first, grouped by day. Each day starts with a date label ("Today", "Yesterday", or the date such as "Wednesday, December 23"), and the label of the day being read stays pinned at the top while the user scrolls.
11. **Given** the full history drawer is open, **When** the user taps the pinned date label (the jump to button, which shows a small down arrow), **Then** a menu opens below it with three shortcuts, "Last week", "Last month", and "First entry", and a month calendar under the heading "Jump to a date", with today highlighted and later days grayed out.
12. **Given** the jump to menu is open, **When** the user picks "Last week" or "Last month", **Then** the menu closes and the list scrolls to the day one week or one month before today, or to the nearest earlier day with entries. **When** they pick "First entry", **Then** it scrolls to the user's oldest entry.
13. **Given** the jump to menu is open, **When** the user moves the calendar to another month and taps a day, **Then** the menu closes and the list scrolls to that day, or to the nearest earlier day with entries if that day has none.

---

### User Story 2 - Say where I pooped when I log (Priority: P1)

When a user taps Log new entry, a drawer asks where they are. The list starts with Home and Unpinned Location, followed by the nearest pinned toilets. The user picks one and saves. If they picked Unpinned Location, the app then offers to add that place as a new toilet suggestion.

**Why this priority**: It is the main way entries are created, so it belongs with the core tracking. Home and Unpinned Location mean a user is never blocked from logging because a toilet is missing from the map.

**Independent Test**: With a few approved locations around a known position, open the drawer, check the order of the list, save one entry for each kind of place, and check the history, the toilet's "entered here" number, and the follow-up dialog.

**Acceptance Scenarios**:

1. **Given** a user on the Dashboard, **When** they tap Log new entry, **Then** a drawer rises from the bottom and covers the full screen. It asks where the user is, has a way to close it, shows a list of places, and has a full-width Save entry button at the bottom.
2. **Given** the drawer is open, **When** the list is shown, **Then** Home is the first row, Unpinned Location is the second row, and the nearest approved toilet locations follow, ordered from nearest to farthest.
3. **Given** a pinned toilet row, **When** it is shown, **Then** it has a toilet icon, the location text cut off with an ellipsis if long, and its distance from the user.
4. **Given** the drawer, **When** no place has been chosen, **Then** the Save entry button is disabled.
5. **Given** the drawer, **When** the user taps a row, **Then** only that row shows as selected and Save entry is enabled. Tapping another row moves the selection.
6. **Given** Home is selected, **When** the user taps Save entry, **Then** the entry is saved with the place Home, the drawer closes, and the entry appears in the history. It is not linked to any toilet location.
7. **Given** a pinned toilet is selected and the user is signed in, **When** they tap Save entry, **Then** the entry is saved and linked to that toilet, and the toilet's "entered here" number includes the user.
8. **Given** Unpinned Location is selected, **When** the user taps Save entry, **Then** the entry is saved with the place Unpinned Location, the drawer closes, and a dialog asks whether to add and pin a location, with an Add button and a No Thanks button.
9. **Given** that dialog, **When** the user taps Add, **Then** the app opens the Map tab and starts the add flow exactly as if the user had tapped the add button there.
10. **Given** that dialog, **When** the user taps No Thanks, **Then** the dialog closes and the user stays on the Dashboard.
11. **Given** a user who is not signed in has saved an Unpinned Location entry, **When** they tap Add, **Then** they are asked to sign in and the add flow does not start.
12. **Given** the device's location is unavailable, no approved toilets are nearby, or there is no network, **When** the drawer opens, **Then** the list shows only Home and Unpinned Location with a short note, and the user can still save an entry.
13. **Given** the drawer is open, **When** the user closes it without saving, **Then** no entry is created.
14. **Given** an entry saved as Unpinned Location, **When** the user later suggests a toilet in its place, **Then** the entry stays Unpinned Location and is not linked to the new suggestion.
15. **Given** a signed-in user with no network, **When** they save an entry, **Then** it is saved on the device and appears in the history and counts right away, and it is sent to their account automatically once the network returns, without being lost or duplicated.
16. **Given** a user who has 5 suggestions waiting for review and has saved an Unpinned Location entry, **When** they tap Add, **Then** the Map tab opens, the add flow does not start, and the grayed-out add button shows its limit tooltip.

---

### User Story 3 - See my pattern on a calendar and a chart (Priority: P2)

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

### User Story 4 - Find toilets on the map (Priority: P2)

On the Map tab, the user sees a full-screen map with toilet icons for every approved toilet location. They can search, zoom, and tap a toilet to read its details and see how many people have been there, including whether they have.

**Why this priority**: Finding a toilet is the second half of the product and the reason to open the app away from home. It needs shared location data, so it ranks just behind tracking.

**Independent Test**: With a set of known approved locations stored, open the Map tab, zoom out and in, tap a toilet, read the details, and log an entry at one of them to see its icon change from gray to active.

**Acceptance Scenarios**:

1. **Given** the user opens the Map tab, **When** the map loads, **Then** it fills the screen, a pill-shaped search bar floats at the top with a search icon on its right inside, and toilet icons mark the approved locations in view.
2. **Given** several toilets close together, **When** the user zooms out, **Then** they merge into one toilet icon with a round badge showing how many toilets it stands for, and zooming back in splits them again.
3. **Given** a toilet icon, **When** the user taps it, **Then** the map glides until that toilet sits in the middle of the part of the map left visible above the drawer, and a drawer rises from the bottom and covers half the screen, showing the toilet's details: whether it has a bidet, the floor number, nearby landmarks, other details, and photos. The map above the drawer is neither dimmed nor blurred.
4. **Given** the details drawer, **When** it opens, **Then** a toilet icon sits at the top right with the text "N have entered here", where N is the number of different users with at least one entry linked to this toilet. The icon is not a button, and tapping it does nothing.
5. **Given** a signed-in user who has at least one entry linked to this toilet, **When** they open its details, **Then** the icon shows in its full-contrast active state.
6. **Given** a user who has no entry linked to this toilet, including a signed-out user with no entries here and an admin, **When** they open its details, **Then** the icon is grayed out.
7. **Given** a user who has just saved an entry at this toilet through Log new entry, **When** they open its details, **Then** the icon is active, and N has gone up by one if it was their first entry there.
8. **Given** a user who deletes their only entry linked to this toilet, **When** they open its details, **Then** the icon is grayed out and N has gone down by one.
9. **Given** the user types in the search bar, **When** they submit, **Then** the map glides to the matching place or toilet location at a zoom that fits it: a city such as Cebu fills the screen as a city, and a street address or a toilet is shown at street level.
10. **Given** an area with no approved toilets, **When** the user views it, **Then** the map shows no icons and no message about it.
11. **Given** a location that is pending or disapproved, **When** any user looks at the map, **Then** that location is not shown on it.
12. **Given** the details drawer is open, **When** the user drags or zooms the part of the map above it, **Then** the map moves and the drawer stays open.
13. **Given** the details drawer is open for one toilet, **When** the user taps another toilet icon, **Then** the open drawer slides down and closes, the map glides to the new toilet, and a new drawer rises with the new toilet's details.
14. **Given** the app's dark mode switch is off, **When** the user views the map, **Then** the map uses its light style, even on a device whose own appearance setting is dark. With the switch on, the map uses its dark style.
15. **Given** the app's dark mode switch is on, **When** the user views the Map tab, **Then** the search bar is one even shade from edge to edge, with no lighter field inside it, and matches the round buttons at the bottom right.

---

### User Story 5 - Suggest a toilet location (Priority: P3)

A signed-in user taps the add button, drops a pin where a toilet is, fills in a short form, and submits it as a suggestion. An admin reviews it before it appears on the map for everyone.

**Why this priority**: Community suggestions fill the map, but the map is useful for browsing before anyone adds a toilet. The flow also needs accounts and an admin to review it, so it comes after the browse flow.

**Independent Test**: Sign in as a regular user, tap the add button, pin a spot, tap Pin Location, complete the form, and submit. Confirm the toast appears, all floating controls return, the suggestion shows in the User Suggested Locations list with a count of 1, and in Suggestion History as Pending, but not on the map.

**Acceptance Scenarios**:

1. **Given** a signed-in user on the Map tab, **When** they tap the add button (a light round button with a dark toilet and a small plus, in light mode), **Then** the search bar, the locations button, the add button itself, and the bottom tab bar slide out of view, a Back button appears at the top left, and a message in the middle of the screen reads "Tap the map to pin a location".
2. **Given** the add flow is active, **When** the user taps a spot on the map, **Then** a pin appears there and a full-width "Pin Location" button slides up at the bottom of the screen. Tapping another spot moves the pin, and the button stays.
3. **Given** the add flow is active, **When** the user taps Back or presses the device's back button, **Then** the flow ends, nothing is saved, the Pin Location button slides away, and all hidden controls return.
4. **Given** a pin is placed, **When** the user taps Pin Location, **Then** a drawer rises to cover the full screen with a form: a checkbox for "has a bidet", a floor number, a nearby field, an other-details field, an optional photo picker, and a full-width "Add Location" button at the bottom. The form has no X button.
5. **Given** the form, **When** the user leaves every optional field empty and taps "Add Location", **Then** the suggestion is saved with only the pin.
6. **Given** a completed form, **When** the user taps "Add Location", **Then** the drawer closes, a toast slides down from the top saying the location was submitted for approval, and the search bar, add button, and tab bar return.
7. **Given** a suggestion was just submitted, **When** the user checks the map, the User Suggested Locations list, and Suggestion History, **Then** the toilet does not show on the map yet, the list shows it with a count of 1 and the user's upvote chosen, and Suggestion History shows it as Pending.
8. **Given** the form, **When** the user adds photos, **Then** they appear as previews and can be removed before submitting.
9. **Given** a user who is not signed in, **When** they tap the add button, **Then** a banner at the top of the screen asks them to sign in, with a Sign in action, and the add flow does not start. The banner closes by itself after about 5 seconds, with a progress bar counting down.
10. **Given** submission fails, **When** the user taps "Add Location", **Then** the form stays open with everything they entered, and an error message explains what to do.
11. **Given** an admin who submits a location, **When** it is saved, **Then** it is approved immediately and shows on the map.
12. **Given** a signed-in regular user who has 5 suggestions waiting for review, **When** they view the Map tab, **Then** the add button is grayed out.
13. **Given** that grayed-out add button, **When** the user taps it, **Then** a tooltip appears saying they have 5 suggestions waiting and can add another once one is decided, the add flow does not start, and the tooltip closes when the user taps elsewhere.
14. **Given** a user at the limit, **When** an admin approves or disapproves one of their suggestions, **Then** the add button returns to normal within a couple of seconds, with no refresh.
15. **Given** an admin, **When** they view the Map tab, **Then** their add button is never grayed out, however many locations they have added.
16. **Given** the add flow has just started, **When** the user first touches the map, whether to drag it, zoom it, or tap it, **Then** the "Tap the map to pin a location" message fades out and does not come back during this flow.
17. **Given** the form is open, **When** the user swipes it down or presses the device's back button, **Then** the form closes without saving, and the pinning step returns with the pin where it was and the Pin Location button showing.

---

### User Story 6 - Browse and vote on suggested locations (Priority: P3)

A round button at the bottom right opens a full-screen list titled "User Suggested Locations" that holds only the suggestions waiting for review. Signed-in regular users upvote or downvote them, their own included, and a suggestion leaves the list once an admin decides it. Tapping a row slides in all of its details, and View in Map shows the pin on the main map.

**Why this priority**: The votes tell admins what the community thinks of a suggestion before it reaches the map. The list sits on top of the add flow, so it comes after it.

**Independent Test**: With approved, pending, and disapproved locations saved, open the list as a regular user, as a submitter, as an admin, and signed out, and check that only pending suggestions show. Vote on one from a second device and watch the count change on the first, decide one as an admin and watch it leave the open lists, open a row to read its details, view it on the map, and return to the list.

**Acceptance Scenarios**:

1. **Given** the Map tab, **When** the user taps the locations button (a round button at the bottom right, just above the add button, showing a toilet with a small person), **Then** a drawer rises to cover the full screen with the title "User Suggested Locations".
2. **Given** anyone opens the list, **When** it is shown, **Then** it contains every suggestion waiting for review, from every user, and no approved or disapproved location.
3. **Given** the list, **When** it is shown to a signed-in regular user, **Then** each row has a toilet icon, then the location text, then the vote count with an upvote button and a downvote button, and no status label.
4. **Given** a location text longer than the row, **When** it is shown in the list, **Then** it is cut off with an ellipsis and does not wrap or push the count or the buttons out of view.
5. **Given** a row, **When** the user taps it, **Then** that location's details slide in from the right over the list: a small map showing the pin, the bidet answer, floor number, nearby, other details, and photos, with a back button.
6. **Given** the details view, **When** the user taps the back button, **Then** the details slide out to the right and the list shows again at the same scroll position.
7. **Given** a user has the list open, **When** an admin approves or disapproves a suggestion in it, **Then** that row leaves the list within a couple of seconds without a refresh.
8. **Given** no suggestion is waiting for review, **When** anyone opens the list, **Then** it shows an empty message.
9. **Given** a user who is not signed in, **When** they open the list, **Then** they can read the pending suggestions with their counts and open their details, and each row shows its upvote and downvote buttons grayed out. **When** they tap either one, **Then** a tooltip next to it says "Sign in to vote", nothing is sent, and the tooltip closes when they tap anywhere else.
10. **Given** a signed-in regular user and a pending suggestion, **When** they tap its upvote button, **Then** the button shows as chosen and the count goes up by one right away.
11. **Given** a user who has upvoted a suggestion, **When** they tap upvote again, **Then** their vote is removed and the count goes back down by one. **When** they tap downvote instead, **Then** their vote switches and the count goes down by two.
12. **Given** a regular user's own suggestion, **When** they first see its row, **Then** it already counts their upvote, so a new suggestion shows 1 with upvote chosen, and they can take that vote back or switch it like any other.
13. **Given** two users have the same pending suggestion in their open lists, **When** one of them votes, **Then** the count on the other's row changes within a couple of seconds without a refresh.
14. **Given** the details view, **When** the user looks at the small map, **Then** it is covered by a light overlay with a "View in Map" button in the middle.
15. **Given** the details view, **When** the user taps View in Map, **Then** the drawer slides down and closes, the map glides to the location and shows its pin, and a Back button appears at the top left, with a handle at the bottom edge of the screen. The search bar, the round buttons, and the tab bar stay hidden.
16. **Given** the user is viewing a location on the map this way, **When** they tap Back, press the device's back button, or swipe up from the handle at the bottom, **Then** the drawer rises again showing the same location's details, and the pin shown for this view goes away.
17. **Given** the drawer, **When** the user wants to close it, **Then** there is no X button: they swipe it down by its handle or press the device's back button.

---

### User Story 7 - Admin approves or disapproves suggestions (Priority: P3)

An admin opens the locations list and sees check and X buttons on each pending suggestion. Check approves it, X disapproves it. Each choice opens a confirmation dialog with a 10 second countdown, and the choice is applied only if the admin confirms in time.

**Why this priority**: Without review, suggested locations never reach the map. It is a separate role and a separate screen state, so it builds on the suggestion flow.

**Independent Test**: Seed several pending suggestions, sign in as an admin, open the list, and for one suggestion try each outcome: confirm, cancel, and let the countdown run out. Check the status, the map, and the counts after each.

**Acceptance Scenarios**:

1. **Given** an admin opens the User Suggested Locations list, **When** it is shown, **Then** it contains every pending suggestion, and each row has a toilet icon, the location text cut off with an ellipsis if long, its vote count with no vote buttons, a check button, and an X button.
2. **Given** a suggestion that is already approved or disapproved, **When** the admin opens the list, **Then** it is not in the list.
3. **Given** a regular user or a signed-out user, **When** they open the list, **Then** no check or X buttons are shown anywhere.
4. **Given** a pending suggestion, **When** the admin taps check, **Then** a confirmation dialog opens that names the location and says it will be approved, with a Proceed button, a Cancel button, and a progress bar counting down from 10 seconds.
5. **Given** a pending suggestion, **When** the admin taps X, **Then** the same dialog opens and says the location will be disapproved.
6. **Given** the dialog is open, **When** the admin taps Proceed before the countdown ends, **Then** the decision is applied, the dialog closes, and the row shows its new status.
7. **Given** the dialog is open, **When** the admin taps Cancel, **Then** the dialog closes and the suggestion stays pending.
8. **Given** the dialog is open, **When** the 10 second countdown reaches zero, **Then** the dialog closes by itself, the action is cancelled, and the suggestion stays pending.
9. **Given** a suggestion is approved, **When** the decision is applied, **Then** the toilet appears on the map for all users, it counts as a total location, and the pending count goes down by one.
10. **Given** a suggestion is disapproved, **When** the decision is applied, **Then** the toilet never appears on the map, and the submitter's Suggestion History shows it as Disapproved.
11. **Given** two admins have the same pending suggestion open, **When** the first confirms a decision, **Then** the row leaves the second admin's list, and if their dialog is still open, confirming it shows a message that the location was already decided and changes nothing.

---

### User Story 8 - Admin sees how the app is used (Priority: P3)

When an admin is signed in, the Dashboard shows usage analytics in place of the personal poop tracking views: key counts for users and locations, a line chart of registered users, and a bar chart of active users.

**Why this priority**: Admins need a picture of growth and activity, but it matters only after the app has users and locations, so it comes after the review flow.

**Independent Test**: Seed accounts with different sign-up dates, activity on different days, and a mix of approved and pending locations. Sign in as an admin and compare every number and chart to the seeded data.

**Acceptance Scenarios**:

1. **Given** an admin is signed in, **When** they open the Dashboard, **Then** it shows the analytics and does not show the poop count card, history, calendar, or personal chart.
2. **Given** the analytics, **When** they are shown, **Then** four counts are visible: users active today, new users registered today, total locations, and current suggested (pending) locations.
3. **Given** users signed in, opened the app, or brought it back from the background today while signed in, **When** the admin views "users active today", **Then** the number equals the count of different users who did so since the start of today, with each user counted once however many times they did it.
4. **Given** accounts were created today, **When** the admin views "new users today", **Then** the number equals the number of accounts created since the start of today.
5. **Given** the line chart, **When** the admin views it, **Then** it plots the total number of registered users over time, with time on the horizontal axis and the number of users on the vertical axis.
6. **Given** the bar chart, **When** the admin selects per day, per month, or per year, **Then** it shows one bar per day, month, or year, and each bar's height is the number of different users who were active in that period.
7. **Given** a day or month with no active users, **When** it is shown in the bar chart, **Then** it has a bar of height zero and not a gap or an error.
8. **Given** an admin approves or receives a new suggestion, **When** they look at the counts, **Then** "total locations" and "current suggested locations" reflect the change within a minute.
9. **Given** no users and no locations exist, **When** the admin opens the Dashboard, **Then** every count shows zero and the charts show empty states and not errors.
10. **Given** the analytics, **When** the admin looks at any figure, **Then** only totals and counts are shown, and no individual user's activity or personal details are exposed.
11. **Given** a regular or signed-out user, **When** they open the Dashboard, **Then** they never see the analytics.

---

### User Story 9 - Settings, account, and appearance (Priority: P3)

The Settings tab holds Account Settings, Suggestion History, a dark mode switch, the Privacy Policy and the Terms and Conditions, and either a logout button or sign in and sign up buttons. Account Settings has a Profile section, where Personal Info keeps the user's names, gender, and birthdate, and a Security section with Change Password. The bottom tab bar lets the user move between Dashboard, Map, and Settings.

**Why this priority**: The app works without account features at first, but sign-in unlocks shared features, and appearance choices are expected on a mobile app.

**Independent Test**: Switch tabs using the tab bar, flip the dark mode switch and restart, sign up with every personal detail and the terms accepted, change the details in Personal Info and try changing gender and birthdate again within 60 days, change the password, read both policies, sign out, and sign back in, as a regular user and as an admin.

**Acceptance Scenarios**:

1. **Given** any tab, **When** the user looks at the bottom of the screen, **Then** a floating pill-shaped tab bar sits at the bottom center with three choices, Dashboard, Map, and Settings, and the current tab is highlighted.
2. **Given** the tab bar, **When** the user taps another tab, **Then** that tab's screen opens with a short transition.
3. **Given** a signed-in regular user on Settings, **When** they view the list, **Then** it shows, in this order, Account Settings, Suggestion History, Dark mode, Privacy Policy, and Terms and Conditions, then a full-width Logout button. An admin sees the same list without Suggestion History.
4. **Given** a user who is not signed in, **When** they view Settings, **Then** the list shows Dark mode, Privacy Policy, and Terms and Conditions, and the Logout button is replaced by a full-width Sign in button with a full-width Sign up button below it.
5. **Given** the dark mode switch, **When** the user turns it on, **Then** the whole app switches to a dark monochrome look right away, and the choice is remembered on the next launch.
6. **Given** a user who is not signed in and has logged entries on this device, **When** they sign up or sign in as a regular user, **Then** those entries are added to their account and show in their history, calendar, and chart.
7. **Given** a signed-in user, **When** they tap Logout, **Then** they return to the signed-out state and see only entries stored on this device while signed out.
8. **Given** a signed-in user, **When** they open Account Settings, **Then** a new screen slides in with a back button and two sections, each a title with a one-line description above a rounded card of rows with a chevron: Profile, with a Personal Info row, and Security, with a Change Password row and, for a regular user, a Delete account row.
9. **Given** an admin account, **When** its owner signs in with the normal sign-in form, **Then** the app shows the admin Dashboard and admin controls without any extra step.
10. **Given** the sign-up form, **When** anyone signs up, **Then** the new account is always a regular user, and there is no way to choose the admin role.
11. **Given** a signed-in regular user in Account Settings, **When** they tap Delete account, **Then** a confirmation step explains that their entries and personal details will be removed permanently, and asks them to confirm or cancel.
12. **Given** that confirmation step, **When** the user confirms, **Then** their entries and personal details are removed, they are signed out, and the locations they suggested stay in place with no name attached.
13. **Given** that confirmation step, **When** the user cancels, **Then** nothing is removed and the user stays signed in.
14. **Given** an account was deleted, **When** the same email address is used to sign up again, **Then** a new, empty account is created.
15. **Given** the sign-in form, **When** the user taps Forgot password and enters their email address, **Then** the app says that if an account exists for that address, an email with a reset link was sent. The message is the same whether or not an account exists.
16. **Given** a reset email, **When** the user opens its link and sets a new password, **Then** the password changes, the old password stops working, and the user can sign in with the new one.
17. **Given** a reset link that has already been used or has expired, **When** the user opens it, **Then** the app says the link is no longer valid and offers to send a new one.
18. **Given** Account Settings, **When** the user taps Personal Info or Change Password, **Then** that screen slides in the same way Account Settings opened from Settings, with a back button that returns to Account Settings.
19. **Given** Personal Info, **When** it opens, **Then** it shows First Name, Last Name, Display name, Gender, and Birthdate, each filled in with what the account holds, and each can be changed and saved.
20. **Given** the Gender choice, **When** it is shown, **Then** it offers three buttons with icons: Male, with the figure from a men's restroom sign, Female, with the figure from a women's restroom sign, and Prefer not to say, with an eye crossed out, meaning the answer is kept private.
21. **Given** a user who changes their gender or birthdate in Personal Info, **When** they open Personal Info again within 60 days, **Then** that field cannot be changed, and a note under it says on which date it can be changed again. The other fields stay editable.
22. **Given** a user who has not changed their gender or birthdate since signing up, **When** they open Personal Info, **Then** both can be changed right away.
23. **Given** Change Password, **When** it opens, **Then** it asks for the current password, the new password, and the new password again, and saving it changes the password.
24. **Given** the sign-up form, **When** it is shown, **Then** it asks for First Name, Last Name, Display name, Gender, Birthdate, email, and password, and has a checkbox reading "I agree to the Terms and Conditions and the Privacy Policy", where both names open their pages.
25. **Given** the sign-up form, **When** the checkbox is not ticked or a required detail is missing, **Then** the Sign up button stays disabled, and a missing or invalid detail is explained next to its field.
26. **Given** Settings, **When** the user taps Privacy Policy or Terms and Conditions, **Then** that page opens like Account Settings does, with a back button, whether or not the user is signed in.

---

### User Story 10 - Follow my suggestions in Suggestion History (Priority: P3)

A signed-in regular user opens Suggestion History from the Settings tab and sees every suggestion they made, grouped by day like the Dashboard's full history, each with a Pending, Approved, or Disapproved pill. A pinned date label jumps to any day, and a row opens its details with View in Map.

**Why this priority**: Users need to learn what became of their suggestions now that the User Suggested Locations list holds only pending ones. It needs the suggestion flow first.

**Independent Test**: As a regular user with pending, approved, and disapproved suggestions made on different days, open Suggestion History, check the days and pills, jump to a date, open a row, view it on the map and come back, and have an admin decide a pending one while the screen is open.

**Acceptance Scenarios**:

1. **Given** a signed-in regular user on Settings, **When** they tap Suggestion History, **Then** a new screen slides in with a back button, listing every suggestion they made, newest first, grouped by the day it was made.
2. **Given** the list, **When** it is shown, **Then** each row has a toilet icon, the location text cut off with an ellipsis if long, and a pill reading Pending, Approved, or Disapproved.
3. **Given** the list, **When** it scrolls, **Then** each day starts with a date label ("Today", "Yesterday", or the weekday and date), and the label of the day at the top stays pinned with a small down arrow.
4. **Given** the pinned label, **When** the user taps it, **Then** a jump to menu opens below it with "Last week", "Last month", and "First suggestion", and a month calendar with later days unavailable. Choosing one scrolls the list to that day, or to the nearest earlier day with a suggestion.
5. **Given** a row, **When** the user taps it, **Then** its details slide in from the right: the small map with its View in Map overlay, the bidet answer, floor number, nearby, other details, photos, and the same pill, with a back button that slides them out again.
6. **Given** those details, **When** the user taps View in Map, **Then** the Map tab opens with the map gliding to that location and showing its pin, with the other controls hidden, a Back button at the top left, and a handle at the bottom edge.
7. **Given** that view, **When** the user taps Back, presses the device's back button, or swipes up from the handle, **Then** the app returns to Suggestion History with the same details showing.
8. **Given** Suggestion History is open, **When** an admin approves or disapproves one of the user's suggestions, **Then** its pill changes within a couple of seconds without a refresh.
9. **Given** a user who has made no suggestions, **When** they open Suggestion History, **Then** it says they have no suggestions yet and points to the add button on the Map tab.

---

### Edge Cases

- No network on the Map tab: the map and shared locations cannot load. A banner at the top says so, with a retry action, and closes by itself after about 5 seconds. If loading fails again (on retry, or when the user moves the map), the banner shows again. The Dashboard keeps working with local data for regular and signed-out users.
- No network for an admin: the analytics and the review list cannot load. The admin sees a clear message and a retry action, and no decision is applied.
- Location permission is denied: the map opens on a default area and the user can still search and browse.
- A pin lands on or beside an existing location: the existing location is shown and the user may still add the new one.
- A user picks a specific range by tapping a later date first and an earlier one second: the range calendar takes the earlier date as the start, so the range is always valid. Picking only a start date leaves the card unchanged until an end date is picked.
- The full history drawer is opened while the user has entries on hundreds of days: the list still scrolls smoothly and jump to date lands on the chosen day.
- A user selects a date range that includes future dates: the future part simply holds no entries.
- Day boundaries: entries and activity belong to the day in the device's local time zone for tracking, and to one fixed time zone for admin analytics so that every admin sees the same numbers.
- A very large photo or too many photos are chosen: the user is told about the limit and can pick again, and the rest of the form stays filled.
- A location is removed while another user is viewing it: the viewer sees a message that it is no longer available and returns to the map or list.
- An admin confirms a decision while offline: the decision is not applied, and the admin is told it could not be saved.
- An admin signs out, or loses admin rights, while a confirmation dialog is open: the dialog closes and the decision is cancelled.
- The confirmation dialog loses focus, for example when the app goes to the background: the countdown continues, and if it runs out the action is cancelled.
- Suggestions are sent from two devices at the same moment and the user is at the limit: the one that goes over is rejected with the limit message, and the form keeps what the user entered.
- A user asks for a password reset while offline: the request is not sent and the user is told to try again with a network connection.
- A user confirms account deletion while offline: nothing is removed, and the user is told it could not be completed.
- A signed-in user deletes an entry that has not been sent to the account yet: it is removed from the device and never sent.
- A signed-in user signs out while some entries have not been sent: the app warns how many are waiting and lets the user cancel the sign-out.
- Sign-in fails because of wrong credentials: a clear error is shown and local entries are untouched.
- A user deletes their entries at a toilet one by one: the icon turns gray, and N goes down by one, only when the last one is gone. The count never goes below zero or counts one user twice.
- The admin taps check or X repeatedly: only one dialog opens at a time.
- A user opens Personal Info on the 60th day after changing their gender: the lock lasts until the same time of day 60 days later, and the note gives the date in the device's local time.
- A user saves Personal Info with no network: nothing is changed, the fields keep what was typed, and a message says it could not be saved.
- A birthdate in the future, before 1900, or making the user younger than 13 is refused with a message, at sign-up and in Personal Info.
- A suggestion is decided while its details are open in the User Suggested Locations list: the details stay until the user goes back, and the row is gone from the list when they do.
- A user taps a vote button several times quickly: the last state they chose is the one that counts, and they never have more than one vote on the suggestion.
- A suggestion is decided just as a user votes on it: the vote is refused, and the row leaves the list.
- A user votes with no network: the vote is not applied, the count goes back to what it was, and a banner says the vote could not be saved.
- A location shown with View in Map is decided or removed while the user is looking at it: the pin stays until they go back, and the details then show the new status, or the message that the location is no longer available.
- The details drawer is open and the user taps an empty part of the map: the drawer stays open. It closes by swiping it down, with the back button, or by tapping another toilet, which swaps it for that toilet's drawer (FR-033b).
- A toilet is tapped near the bottom of the screen, where the drawer will rise: the map glides it up into the visible part above the drawer, so it is never hidden behind it.
- A port the development stack needs is already in use on the developer's machine: the stack does not start that service and says which port is taken. The developer moves it with one setting and starts again (FR-082).
- Docker is installed but not running when the developer starts the stack: the command fails with Docker's own message, and nothing is half-created.
- The developer starts the stack again while it is already running: services that are up stay up with their data, and only what changed is rebuilt.

## Requirements *(mandatory)*

### Functional Requirements

**Navigation and appearance**

- **FR-001**: The app MUST be designed first for phone-sized screens and remain usable on larger ones.
- **FR-002**: The app MUST show a floating, pill-shaped tab bar at the bottom center with three tabs: Dashboard, Map, and Settings, and MUST highlight the active tab.
- **FR-003**: The app MUST use a monochrome visual theme with a light and a dark variant.
- **FR-004**: Screen changes, drawers, dialogs, toasts, and the hiding and showing of floating controls MUST use animations that last between 150 and 300 milliseconds.
- **FR-004a**: Banners, the short messages that float over a screen (for example "Sign in to add a toilet." or "Can't load toilets right now."), MUST appear at the top of the screen, below the search bar where there is one, never at the bottom.
- **FR-004b**: A banner MUST close by itself about 5 seconds after it appears, and MUST show a thin progress bar along its edge that empties over those 5 seconds. Its actions (such as Sign in or Try again) MUST work until it closes, and the user MUST be able to close it sooner. Showing the same banner again MUST start a fresh 5 seconds.
- **FR-004c**: Drawers MUST NOT have an X button for closing. A drawer MUST close by being swiped down by its handle, with the device's back button or gesture, with Escape on a keyboard, or through its own actions (such as Save entry or Add Location). X icons that do something else stay: the admin's disapprove button, the button that removes a chosen photo, and the button that closes a banner early.
- **FR-004d**: The empty state of every list (the Dashboard history, the User Suggested Locations list, and Suggestion History) MUST show a line drawing of the Poopal mascot above its message, shrugging in tall grass with a question mark beside it and an unsure look, drawn in the muted text color. In dark mode it MUST NOT be the lines inverted: the mascot MUST be a filled shape in that color with its lines cut out, so the eyes and lines stay dark as in light mode, while the grass, the question mark, and the motion lines around it stay as lines, and the gap between its feet stays empty. It MUST be decoration only, hidden from screen readers, since the message says the same.

**Dashboard for regular and signed-out users: tracking**

- **FR-005**: The Dashboard MUST show a Log new entry button directly below the summary card. Saving an entry through it MUST store the current date and time and the chosen place.
- **FR-006**: Users MUST be able to delete an entry from the history and from the full history drawer.
- **FR-007**: The Dashboard MUST show a card, first on the screen, with the number of entries inside the selected period. The card's label above the number MUST name the period in full ("Today", "This week", "This month", "This year", or the chosen dates for a range).
- **FR-008**: The period MUST be selectable from a period bar across the top of the card, above the count: one row of joined segments, like a button group or tabs (not separate pill buttons), reading Today, Week, Month, Year, and Range, with the selected segment highlighted. The bar MUST touch the card's top and side edges, with no padding between them, and the highlight MUST slide from the previous segment to the new one, like the tab bar's. The bar MUST fit the width of the smallest supported phone on one row. The period MUST change only the card's count.
- **FR-008a**: Range MUST open a floating range calendar anchored just below the period bar, over the content beneath it, instead of inside the card: one month view where the first tap sets the start date, the second sets the end date, and the days between are highlighted. Picking both dates MUST close it and apply the range. Tapping outside it, or Escape, MUST close it and keep the previous range. Reopening it MUST show the current range.
- **FR-008b**: The floating range calendar and the history's jump to menu (FR-009d) MUST animate in and out: they fade and grow slightly from their anchor when opening, and fade and shrink back when closing, within 150 to 300 milliseconds (FR-004). With the device's reduced motion setting on, they appear and disappear without motion.
- **FR-009**: The Dashboard MUST show a history of the user's 10 latest entries, newest first, below the Log new entry button, whatever period the card shows. Each row MUST show the date and time and the place: Home, Unpinned Location, or the name of the pinned toilet location.
- **FR-009a**: The history MUST always be as tall as 5 rows, whatever the number of entries. With more than 5 rows it MUST scroll inside itself. With fewer, the rows MUST sit at the top with blank space below them inside the same border, and with none, the empty message MUST be centered in it.
- **FR-009b**: When the user has more than 10 entries, the history MUST end with a View More button as its eleventh row. Tapping it MUST open a drawer from the bottom covering the whole screen that lists all of the user's entries, newest first, grouped by day, with the same row content and delete action as the history.
- **FR-009c**: In the full history drawer, each day MUST start with a date label: "Today", "Yesterday", or the weekday and date. The label of the day at the top of the list MUST stay pinned while scrolling, and MUST show a small down arrow.
- **FR-009d**: Tapping the pinned date label MUST open a jump to menu below it, animated as in FR-008b, with a "Jump to" section listing "Last week", "Last month", and "First entry", and a "Jump to a date" section with a month calendar that can move between months, highlights today, and does not allow later days. Choosing a shortcut or a day MUST close the menu and scroll the list to that day, or to the nearest earlier day with entries; "First entry" MUST scroll to the oldest entry.
- **FR-010**: The Dashboard MUST show a calendar below the history. A day with at least one entry MUST show a poop icon, and a day with more than one entry MUST also show a badge with the count.
- **FR-011**: Users MUST be able to move the calendar between months.
- **FR-012**: The Dashboard MUST show a line chart below the calendar with days on the horizontal axis and the number of poops per day on the vertical axis.
- **FR-013**: The chart MUST offer only weekly, monthly, and yearly views.

**Dashboard: logging an entry**

- **FR-014**: Tapping Log new entry MUST open a drawer from the bottom that covers the full screen, asks where the user is, can be closed without saving as described in FR-004c, and has a full-width Save entry button at the bottom.
- **FR-015**: The drawer's list MUST show Home as the first row and Unpinned Location as the second row at all times, followed by up to 10 of the nearest approved toilet locations, ordered from nearest to farthest.
- **FR-016**: Each pinned toilet row MUST show a toilet icon, the location text cut off with an ellipsis when it is too long, and its distance from the user.
- **FR-017**: Home and Unpinned Location MUST be placeholders. They MUST NOT be linked to any location record and MUST NOT count toward any toilet's "entered here" number or any location total.
- **FR-018**: Exactly one place MUST be chosen before saving. The Save entry button MUST be disabled until a place is chosen.
- **FR-019**: When the device's location is unavailable, no approved toilets are nearby, or there is no network, the list MUST show only Home and Unpinned Location with a short note, and saving MUST still work.
- **FR-020**: Saving MUST create one entry, close the drawer, and add the entry to the history and the card count. Repeated taps on Save entry MUST NOT create more than one entry.
- **FR-021**: After an entry is saved with Unpinned Location, the app MUST show a dialog asking whether to add and pin a location, with an Add button and a No Thanks button.
- **FR-022**: Tapping Add MUST open the Map tab and start the add flow exactly as if the add button had been tapped, unless the user is at the suggestion limit, in which case the add flow does not start and the grayed-out add button shows its tooltip. For a user who is not signed in, it MUST ask them to sign in instead. Tapping No Thanks MUST close the dialog and change nothing.
- **FR-023**: An entry saved as Unpinned Location MUST stay Unpinned Location. The system MUST NOT link it to a location suggested later.

**Dashboard: storage and accounts**

- **FR-024**: Entries made while signed out MUST be stored on the device and MUST remain available after the app restarts and without a network connection.
- **FR-025**: Entries made while signed in MUST be stored in the user's account and be available on any device where the user signs in. When there is no network, the entry MUST be saved on the device, shown in the history and counts immediately, and sent to the account automatically once the network returns, without losing or duplicating any.
- **FR-026**: When a user signs in or signs up on a device that holds locally stored entries, the system MUST add those entries to the account without losing or duplicating any.

**Roles**

- **FR-027**: Every account MUST have one of two roles: regular user or admin. Signed-out visitors act as regular users with no account.
- **FR-028**: Self sign-up MUST always create a regular user. Admin accounts MUST be created by the project team outside the app, and the app MUST NOT offer any way to become an admin.
- **FR-029**: The system MUST decide what an account may see and do from its role on the server side, so that a regular user cannot reach admin screens or actions by any means in the app.

**Map: browsing**

- **FR-030**: The Map tab MUST show a full-screen interactive map with a floating, pill-shaped, full-width search bar at the top and a search icon at its right inside.
- **FR-030a**: The search bar MUST be one even color across its whole surface, including the field the user types in, and MUST match the other floating map controls in both light and dark mode.
- **FR-031**: The map MUST show a toilet icon for each approved toilet location and MUST NOT show pending or disapproved ones. When no approved toilet is in view, the map MUST show no icons and no message about it.
- **FR-031a**: The map MUST follow the app's dark mode switch: its light style when the switch is off and its dark style when it is on, whatever the device's own appearance setting.
- **FR-032**: When toilets are close together at the current zoom level, the map MUST combine them into one toilet icon with a circular badge giving how many toilets it holds, and MUST split them again as the user zooms in.
- **FR-033**: Tapping a toilet icon MUST open a drawer from the bottom covering half the screen with the toilet's details: bidet availability, floor number, nearby landmarks, other details, and photos. At the same time the map MUST glide, with an animation, until the toilet sits in the middle of the part of the map visible above the drawer.
- **FR-033a**: While the details drawer is open, the map above it MUST NOT be dimmed or blurred and MUST stay usable: the user can drag and zoom it, and tap other toilet icons. Dragging or zooming MUST NOT close the drawer.
- **FR-033b**: Tapping another toilet icon while the details drawer is open MUST close the open drawer with its closing animation first, and only then open a new drawer with the new toilet's details, while the map glides to the new toilet as in FR-033.
- **FR-034**: The details drawer MUST show a toilet icon at the top right with the text "N have entered here", where N is the number of different users who have at least one entry linked to that toilet.
- **FR-035**: The icon MUST show as active for a user who has at least one entry linked to that toilet, and MUST be grayed out otherwise. This includes entries a signed-out user saved on the device, and it means the icon is always grayed out for an admin. The icon MUST NOT be a button, and entries MUST be created only through Log new entry.
- **FR-036**: The search bar MUST find places by name or address and approved toilet locations, and MUST glide the map to the chosen result at a zoom that fits it: an area such as a city or province MUST fit on the screen as a whole, and a street address or a toilet location MUST be shown at street level. A result MUST NOT be shown closer than street level.

**Map: suggesting locations**

- **FR-037**: Only signed-in users MUST be able to suggest a toilet location. A signed-out user who tries MUST be asked to sign in.
- **FR-038**: A regular user MUST NOT have more than 5 suggestions waiting for review at once. At the limit, the add button MUST be grayed out. Tapping it MUST show a tooltip that explains the limit and MUST NOT start the add flow. When one of the user's suggestions is decided, the button MUST return to normal without a refresh. Admins MUST NOT be limited. The server MUST enforce the limit, so that suggestions sent from two devices at once cannot exceed it.
- **FR-039**: A floating round button at the bottom right, showing a toilet with a small plus, MUST start the add flow. It MUST use the same colors as the other floating map controls: the background color with a dark icon and a border in light mode, and the inverse in dark mode.
- **FR-040**: When the add flow starts, the search bar, the locations button, the add button, and the tab bar MUST slide out of view, a Back button MUST appear at the top left, and a prompt in the center of the screen MUST read "Tap the map to pin a location".
- **FR-040a**: The prompt MUST fade out the first time the user touches the map during the flow, whether they drag it, zoom it, or tap it, and MUST NOT come back until the next time the flow starts.
- **FR-041**: The user MUST be able to place a pin by tapping the map and to move it by tapping elsewhere. Once a pin exists, a "Pin Location" button that spans the screen width, inside the side margins, MUST slide up into view at the bottom, and it MUST stay while the pin is moved.
- **FR-042**: Tapping Back, or the device's back button, MUST cancel the flow, discard the pin, slide the Pin Location button away, and restore all hidden controls.
- **FR-043**: Tapping Pin Location MUST open a full-screen drawer with a form containing: a has-bidet checkbox, a floor number, a nearby field, an other-details field, optional photos, and a full-width "Add Location" button at the bottom. Closing the form without submitting (FR-004c) MUST return to the pinning step with the pin where it was.
- **FR-044**: The pin MUST be the only required input. All form fields and photos MUST be optional.
- **FR-045**: On success, the system MUST save the location as a pending suggestion with its submitter's upvote already counted (FR-052a), close the drawer, show a toast from the top saying it was submitted for approval, and restore all hidden controls. A pending suggestion MUST NOT appear on the map.
- **FR-046**: A location submitted by an admin MUST be approved immediately.
- **FR-047**: On failure, the system MUST keep the drawer open with the user's input intact and show an error message.

**User Suggested Locations**

- **FR-048**: A floating round locations button at the bottom right, directly above the add button, MUST open a full-screen drawer titled "User Suggested Locations". It MUST show a toilet with a small person in place of the add button's plus, and MUST match the add button's size and colors.
- **FR-049**: For everyone, signed out, regular, or admin, the list MUST contain every pending suggestion from every user, newest first, and no approved or disapproved location. A suggestion that is decided MUST leave every open list.
- **FR-050**: Each row MUST show a toilet icon, the location text, and the vote count, and MUST truncate the text with an ellipsis when it is too long. Rows MUST NOT show a status label. A regular user's row and a signed-out visitor's row MUST also show an upvote button and a downvote button (FR-052a). For a signed-out visitor the buttons MUST look disabled, and tapping either one MUST show a tooltip next to it saying "Sign in to vote", send nothing, and close the tooltip when the visitor taps anywhere else. The list MUST NOT show a separate sign-in note.
- **FR-051**: Tapping a row MUST slide that location's details in from the right over the list, within the timing in FR-004: a map showing the pin, the has-bidet answer, floor number, nearby, other details, and photos, plus a back button. The back button MUST slide the details out to the right and show the list at the same scroll position.
- **FR-051a**: The details map MUST be covered by a light overlay with a "View in Map" button in the middle. Tapping it MUST close the drawer with its closing animation, glide the main map to the location, and show its pin there, even though the location is not on the map for everyone. That pin MUST be shown only to this user and only while viewing. While viewing, the search bar, the round buttons, and the tab bar MUST stay hidden, a Back button MUST show at the top left, and a handle MUST show at the bottom edge of the screen. The user MAY drag and zoom the map, and tapping toilet icons MUST do nothing.
- **FR-051b**: Tapping that Back button, pressing the device's back button, or swiping up from the bottom handle MUST reopen the drawer on the same location's details and remove the pin shown for the view.
- **FR-052**: New suggestions, decisions, and vote counts MUST appear on every open list, and status changes in Suggestion History, in real time, without a manual refresh.

**Votes**

- **FR-052a**: A signed-in regular user MUST be able to upvote or downvote any pending suggestion, their own included. A new suggestion MUST start with its submitter's upvote, which they MAY take back or switch like any vote. A user MUST have at most one vote on a suggestion: tapping their chosen button again MUST remove the vote, and tapping the other button MUST switch it. The user's current vote MUST show as chosen, and the count MUST be upvotes minus downvotes. The voter's own row MUST change right away.
- **FR-052b**: Voting MUST end when a suggestion is decided, and its count MUST stay as it was at that moment, unless an account that voted on it is deleted (FR-075).
- **FR-052c**: Admins MUST NOT vote. An admin's list MUST show each location's vote count with no vote buttons. Signed-out visitors MUST NOT be able to vote (FR-050). Votes MUST NOT approve or disapprove anything by themselves.
- **FR-052d**: The server MUST enforce the vote rules, so that no user can vote twice on a suggestion, vote on a decided location, or vote as an admin or signed-out visitor, by any means. A vote made with no network MUST NOT be applied, and the user MUST be told.

**Suggestion History**

- **FR-052e**: Settings MUST offer Suggestion History to signed-in regular users. It MUST open as a new screen, the way Account Settings does, listing every suggestion the user made, newest first, grouped by the day it was made in the device's local time. Each row MUST show a toilet icon, the location text cut off with an ellipsis when too long, and a pill reading Pending, Approved, or Disapproved.
- **FR-052f**: Suggestion History MUST label each day and offer the pinned label and jump to menu of the full history drawer (FR-009c, FR-009d, FR-008b), with "First suggestion" in place of "First entry".
- **FR-052g**: Tapping a row MUST slide in its details as in FR-051, with the pill and the View in Map overlay (FR-051a). View in Map MUST open the Map tab in the viewing mode of FR-051a, and returning from it (FR-051b) MUST open Suggestion History again on the same details.
- **FR-052h**: With no suggestions, Suggestion History MUST say so and point to the add button on the Map tab.

**Admin review**

- **FR-053**: In an admin's list, each pending suggestion MUST show its vote count (FR-052c), a check button, which approves it, and an X button, which disapproves it. No other role MUST see these buttons.
- **FR-054**: Tapping check or X MUST open a confirmation dialog that names the location, states whether it will be approved or disapproved, and has a Proceed button, a Cancel button, and a progress bar that counts down from 10 seconds.
- **FR-055**: Tapping Proceed before the countdown ends MUST apply the decision and close the dialog. Tapping Cancel MUST close the dialog and change nothing. When the countdown reaches zero, the dialog MUST close by itself and the action MUST be cancelled, with nothing changed.
- **FR-056**: Approving a suggestion MUST make the location visible on the map to everyone. Disapproving a suggestion MUST keep it off the map for good, and MUST leave it in its submitter's Suggestion History with a Disapproved status.
- **FR-057**: Only one admin decision MUST apply to a suggestion. If another admin decides first, a later confirmation MUST change nothing and tell the admin that it was already decided.
- **FR-058**: Only one confirmation dialog MUST be open at a time.

**Admin Dashboard**

- **FR-059**: When an admin is signed in, the Dashboard MUST show usage analytics in place of the poop count card, history, calendar, and personal chart.
- **FR-060**: The analytics MUST include a count of users active today, meaning different signed-in users who signed in, opened the app, or brought it back from the background since the start of today.
- **FR-061**: The analytics MUST include a count of new users registered today.
- **FR-062**: The analytics MUST include a count of total locations, meaning approved locations.
- **FR-063**: The analytics MUST include a count of current suggested locations, meaning locations still pending.
- **FR-064**: The analytics MUST include a line chart of the total number of registered users over time, with a per day, per month, and per year view.
- **FR-065**: The analytics MUST include a bar chart of the number of different active users, as defined in FR-060, with a per day, per month, and per year view.
- **FR-066**: The system MUST record, once per user per day, that a signed-in user signed in, opened the app, or brought it back from the background. If this happens with no network, the record MUST be kept for the day it happened and sent when the network returns.
- **FR-067**: The analytics MUST show totals and counts only and MUST NOT expose any individual user's activity or personal details.
- **FR-068**: The analytics figures MUST be no more than one minute out of date.

**Settings and accounts**

- **FR-069**: The Settings tab MUST list, in this order, Account Settings, Suggestion History (FR-052e), a dark mode switch, Privacy Policy, and Terms and Conditions, then a full-width Logout button. Signed-out visitors MUST see only the dark mode switch, Privacy Policy, and Terms and Conditions. Admins MUST NOT see Suggestion History.
- **FR-070**: When no user is signed in, the Logout button MUST be replaced by a full-width Sign in button with a full-width Sign up button stacked below it.
- **FR-071**: Turning on dark mode MUST change the whole app to the dark variant immediately, and the choice MUST persist across launches.
- **FR-072**: Users MUST be able to create an account, sign in, and sign out. Admins MUST use the same sign-in form as everyone else.
- **FR-072a**: The sign-up form MUST ask for First Name, Last Name, Display name, Gender, Birthdate, email, and password. First Name, Last Name, Gender, and Birthdate MUST be required. Display name MAY be left empty, in which case it MUST become the first and last name together.
- **FR-072b**: The sign-up form MUST have a checkbox reading "I agree to the Terms and Conditions and the Privacy Policy", where each name opens its page, and the Sign up button MUST stay disabled until it is ticked. The server MUST refuse a sign-up without the agreement and MUST record when it was given.
- **FR-073**: The sign-in form MUST offer a Forgot password link. It MUST email a single-use reset link to the address entered, and MUST show the same confirmation message whether or not an account exists for that address. Opening a valid link MUST let the user set a new password, and the old password MUST stop working. A used or expired link MUST be rejected with an offer to send a new one.
- **FR-074**: Account Settings MUST open as a new screen with a back button and two sections, each a title with a one-line description above a rounded card of rows with a chevron, divided by thin lines: Profile, with a Personal Info row, and Security, with a Change Password row and, for regular users, a Delete account row. Personal Info and Change Password MUST each open as a new screen in the same way, with a back button to Account Settings.
- **FR-074a**: Personal Info MUST show First Name, Last Name, Display name, Gender, and Birthdate, all editable. Names MUST be 1 to 50 characters after trimming. Birthdate MUST be a past date, not before 1900, giving an age of at least 13.
- **FR-074b**: Gender MUST be chosen from three buttons with icons: Male, with the men's restroom sign figure, Female, with the women's restroom sign figure, and Prefer not to say, with an eye crossed out.
- **FR-074c**: After a user changes their gender in Personal Info, it MUST NOT be changeable again for 60 days, and the same MUST hold for birthdate, each on its own. A locked field MUST say on which date it can be changed again. Setting them at sign-up MUST NOT start the lock. The server MUST enforce the lock.
- **FR-074d**: Change Password MUST ask for the current password, the new password, and the new password again, and MUST change the password only when the current one is right and the two new ones match.
- **FR-075**: Deleting an account MUST require a confirmation step. It MUST permanently remove the user's entries, votes, and personal details and sign them out, and MUST keep the locations they suggested with no name attached. Admin accounts MUST NOT offer this action in the app.
- **FR-076**: After sign-out, the device MUST show only entries that were stored locally while signed out.
- **FR-076a**: Privacy Policy and Terms and Conditions MUST each open as a page with a back button, from Settings and from the sign-up checkbox, signed in or not, and MUST work with no network. Their text MUST describe what the app really stores and does, and MUST carry the date it was last changed.

**Development environment**

- **FR-077**: A developer MUST be able to start the whole development stack with one standard Docker Compose command run from the repository root (`docker compose up`). The stack is every service the app needs (the shared database, file storage, the email catcher, and the backend) plus the app itself running in a browser. Docker MUST be the only thing the developer installs to run and try the app this way.
- **FR-078**: The first start, and the first start after a reset, MUST prepare everything without further commands: create the database structure, create the storage the photos go in, and load the sample data (a test regular account, a test admin account, a handful of approved toilet locations, and several pending suggestions), so every screen can be tried right away. Later starts MUST keep the developer's data and MUST NOT load the sample data again over it.
- **FR-079**: A developer MUST be able to stop the stack with one command, keeping its data, and reset it to the sample-data state with one command.
- **FR-080**: The steps to start, stop, and reset the stack, the address of each service, and the sample accounts MUST be written down in the project's README.
- **FR-081**: While the stack runs, a change the developer saves to the app or the backend MUST show up without restarting the stack: the app reloads in the browser, and the backend restarts on its own.
- **FR-082**: Every port the stack publishes on the developer's machine MUST have a default that can be changed with one setting, without editing the stack definition, so a port another program already uses does not stop the stack from starting.
- **FR-083**: The stack MUST start services in order and wait for each one to be ready before starting the ones that need it, and it MUST report a failed preparation step (for example, the database structure could not be created) instead of starting the app against a half-prepared environment.

### Key Entities

- **User account**: A person who signed up. Has a first name, last name, display name, gender (male, female, or prefer not to say), birthdate, sign-in credentials, a role of regular user or admin, when they last changed their gender and their birthdate in Personal Info, and when they agreed to the Terms and Conditions and the Privacy Policy. Owns their poop entries, suggested locations, and votes.
- **Poop entry**: One recorded poop. Has a date and time and belongs either to a signed-out device or to a user account. Has a place: Home, Unpinned Location, or a link to the approved toilet location where it happened.
- **Toilet location**: A pin on the map suggested by a user. Has coordinates, a readable location text, whether it has a bidet, a floor number, nearby landmarks, other details, optional photos, the user who suggested it (removed if that account is deleted), a status (Pending, Approved, or Disapproved), the admin who decided it and when, an "entered here" number, which is the count of different users with at least one entry linked to it, and a vote count, which is its upvotes minus its downvotes.
- **Vote**: One regular user's upvote or downvote on one pending suggestion. A user has at most one vote per suggestion, and can remove or switch it until the suggestion is decided.
- **Photo**: An image attached to a toilet location.
- **Activity record**: A record that one signed-in user signed in, opened the app, or returned to it on one day. It holds only the user and the day, and it feeds the active user figures.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A user can record a poop in no more than 3 taps from the Dashboard (Log new entry, choose a place, Save entry), and the new entry shows in the history and count in under 1 second.
- **SC-002**: 90% of first-time users record their first entry without any help or instructions.
- **SC-003**: A signed-out user's entries survive 100% of app restarts and work with no network connection.
- **SC-004**: After a user signs in or signs up, 100% of the entries made on that device while signed out appear in the account, with none duplicated.
- **SC-005**: A user can find a nearby toilet and read its details within 10 seconds of opening the Map tab.
- **SC-006**: A signed-in user can submit a new toilet suggestion in under 2 minutes, from tapping the add button to seeing the confirmation toast.
- **SC-007**: When an admin decides a suggestion, the new status shows in the submitter's open Suggestion History, the row leaves every open User Suggested Locations list, and an approved toilet shows on other users' maps, within 2 seconds.
- **SC-008**: The map keeps at least 30 frames per second while panning and zooming with 5,000 saved locations in the loaded area, and shows markers within 1 second of becoming visible.
- **SC-009**: Every screen is fully usable on a 360 pixel wide phone display without sideways scrolling.
- **SC-010**: The calendar and chart match the user's entries exactly for the same days, with zero mismatched counts.
- **SC-011**: A developer who has only Docker installed can go from a fresh checkout to the app open in a browser, signed in with a sample account and showing the sample data, in under 10 minutes, not counting the time to download images, by running one command.
- **SC-012**: An admin can review and decide a pending suggestion in under 30 seconds from opening the locations list, including the confirmation step.
- **SC-013**: 100% of approvals and disapprovals require a confirmation, and 0 decisions are applied when the dialog is cancelled or its 10 second countdown runs out.
- **SC-014**: Every figure and chart on the admin Dashboard matches the underlying records exactly, with zero mismatched counts.
- **SC-015**: The admin Dashboard shows all its figures within 3 seconds of opening.
- **SC-016**: In 100% of openings, the Log new entry drawer lists Home first and Unpinned Location second.
- **SC-017**: In 100% of openings, the pinned toilets in the drawer are ordered from nearest to farthest, with no ordering mistakes.
- **SC-018**: 0 regular or signed-out users can see admin analytics or apply a decision to a suggestion.
- **SC-019**: After a user confirms account deletion, 100% of their entries and personal details are gone, and 100% of the locations they suggested remain with no name attached.
- **SC-020**: A user who forgot their password can set a new one in under 3 minutes from tapping Forgot password, not counting email delivery time.
- **SC-021**: 0 regular users ever have more than 5 suggestions waiting for review at the same time.
- **SC-022**: 100% of entries a signed-in user saves with no network reach the account after the network returns, with none lost or duplicated.
- **SC-023**: A vote changes the voter's row at once and the count on every other open list within 2 seconds.
- **SC-024**: 0 suggestions ever count more than one vote from the same user or a vote cast after they were decided.
- **SC-025**: 0 genders or birthdates are ever changed twice within 60 days through Personal Info.
- **SC-026**: 100% of accounts created by sign-up have First Name, Last Name, Gender, Birthdate, and the agreement to both policies recorded.
- **SC-027**: A regular user can find out what became of any of their suggestions in under 15 seconds from opening the Settings tab.

## Assumptions

- The technology choices stated in the Input above (app framework, styling, component library, animation, map, shared database, and local database) are fixed constraints for the planning step. They are kept out of the requirements on purpose.
- Toilet locations enter the map only through user suggestions that an admin approves. The app ships with no pre-loaded toilet dataset.
- Admins decide every suggestion. Update 2 had removed the community vote from the original request, and Update 9 brings it back as advice for admins: regular users vote only on suggestions waiting for review, and the count never approves or disapproves anything by itself.
- Everyone, signed-out visitors included, can see every suggestion waiting for review in the User Suggested Locations list: its location text, details, photos, and count, with no submitter name. Nobody sees another user's disapproved suggestion, and approved toilets are found on the map, not in that list (Update 10).
- A submitter's own upvote counts like anyone's, so a new suggestion starts at 1. This replaces the Update 9 rule that a submitter could not vote on their own.
- The 60-day lock on gender and birthdate counts from the moment of the last change made in Personal Info. Existing accounts made before Update 10 have no first name, last name, gender, or birthdate yet. They fill them in through Personal Info, and the first time they set gender or birthdate starts the lock.
- The Privacy Policy and the Terms and Conditions ship as drafts written from how the app works, and need a review before launch.
- When an account is deleted, its votes are removed and every count it was part of goes down or up to match.
- There can be more than one admin, and any admin can decide any pending suggestion. Admin accounts are created by the project team outside the app.
- Decisions are final in this version. Check and X appear only on pending suggestions, and an approved or disapproved location cannot be changed in the app.
- Disapproving a suggestion gives no reason and sends no notification. The submitter sees the Disapproved status in Suggestion History. They can submit a new suggestion at any time.
- A location submitted by an admin is approved on the spot, since there is no one else to review it.
- An admin has no personal poop tracking in this version. The "entered here" icon is therefore always grayed out for an admin.
- "Total locations" means approved locations, and "current suggested locations" means pending ones.
- "Users registered" on the line chart means the running total of accounts over time, and it uses the same per day, per month, and per year choices as the bar chart. The per day view covers the last 30 days, the per month view covers the last 12 months, and the per year view covers every year since launch.
- A user counts as active on a day if they sign in, open the app, or bring it back from the background while signed in on that day, and each user counts once per day. Taking an action in the app is not required. Use by signed-out visitors is not counted, since they have no account.
- Admin analytics use one fixed time zone to decide where a day starts. The default is UTC until a different one is chosen.
- The limit of 5 counts only pending suggestions. Approved and disapproved ones do not count. The number is fixed in this version.
- The location text shown in the list comes from the pin's address or place name, and falls back to its coordinates when no address is found.
- Recording a poop through Log new entry uses the current date and time. Users can correct mistakes by deleting an entry.
- The Log new entry drawer has no place chosen at first, so each entry involves a deliberate choice. Home and Unpinned Location are always available, so a missing toilet never blocks logging.
- The drawer lists up to 10 nearest approved locations and measures distance from the device's current position. It needs no network to show Home and Unpinned Location, so signed-out logging still works offline.
- A user who is not signed in can pick a pinned toilet in the drawer. Such an entry counts toward that toilet's "entered here" number only once it belongs to an account, after sign-in.
- The "entered here" number counts different users with at least one linked entry. Removing the last linked entry of a user lowers it by one. An entry still waiting to be sent counts only after it reaches the account.
- The Add button in the Unpinned Location dialog leads to the sign-in prompt for signed-out users, since adding a location needs an account.
- When an account is deleted, its entries stop counting toward any toilet's "entered here" number, and the analytics count only accounts that still exist. Admin accounts are removed by the project team, not in the app.
- A location added after an Unpinned Location entry stays pending until an admin approves it, so it cannot be linked to the earlier entry.
- The history list is not filtered by the summary card's period. It always shows the latest entries (Update 7).
- The tracking chart shows one point per day for each period. A yearly chart therefore has a point for each day of the year.
- Weeks start on the first day used by the device's locale. Days in tracking views follow the device's local time zone.
- Anything that changes shared data (suggesting a location, voting on one, deciding a suggestion) needs a signed-in user. Reading approved shared data does not.
- Signing in uses an email address and password. Other sign-in methods are out of scope for this version.
- A password reset link works once and is valid for 1 hour. Email verification at sign-up is out of scope for this version.
- Photos are limited in number and size per location. The default is up to 5 photos per location.
- Dark mode is a manual switch. Following the device's appearance setting automatically is out of scope.
- Docker (with Docker Compose) is the standard way to run the development stack, following the pattern of an existing team project: one `docker compose up` starts every service and the app in a browser. The native app shell (desktop window, Android, iOS) and its mobile toolchains still run on the developer's own machine, since they need the host's windowing system and device tools, and they connect to the same stack. Running the automated tests also needs the project's toolchain on the machine, since tests are a developer task beyond trying the app. The local on-device database runs inside the app and needs no container.
- Docker covers local development only. How the app and its services are hosted in production is decided later.
- The Map, the locations list, the admin Dashboard, and all other shared data need a network connection. Only the tracking Dashboard works offline, for signed-out users and for signed-in users, whose entries are sent to the account once the network returns.
- Translations into other languages, push notifications, editing a location after it is added, reversing a decision, and reporting or removing other users' locations are out of scope for this version.
