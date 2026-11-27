# Requirements Document

## Introduction

This document defines the requirements for the frontend web client of a Trello-like task management application. The frontend is a Next.js (App Router) application that consumes the backend API described in the `task-management-backend` spec, letting a user register and log in, manage boards and their members, organize work into ordered columns and cards, and enrich cards with labels, comments, and attachments. These requirements describe observable client behavior (what renders, what a user can do, how the UI reacts to API responses); implementation details (component structure, styling, state management) are defined separately in the approved `frontend.md` steering document. This spec is maintained independently of `task-management-backend`: it has its own requirements, design, tasks, and changelog, and does not duplicate or restate backend service-layer behavior beyond what the client must know to render and react to it correctly.

## Glossary

- **User**: An individual with a registered account, identified by email, who interacts with the application through a browser.
- **Session**: The client-side record of the authenticated User's identity and authentication token, held in `AuthContext` and persisted across page reloads until logout or token expiry.
- **Board**: A top-level container of work, owned and shared through membership, rendered as a page containing ordered Columns.
- **Role**: The authenticated User's permission level on a Board, one of `owner`, `member`, or `viewer`, as returned by the backend for that Board.
- **Column**: An ordered container of Cards belonging to one Board, rendered as a vertical list within the Board page.
- **Card**: An ordered unit of work belonging to one Column, rendered as a draggable item within its Column and expandable into a Card Detail View.
- **Label**: A named, colored tag defined on a Board and assignable to any Card on that Board, rendered as a colored chip on a Card and in the Card Detail View.
- **Comment**: A timestamped, authored text entry attached to a Card, rendered in the Card Detail View's comment thread.
- **Attachment**: A file reference attached to a Card, rendered as a downloadable entry in the Card Detail View.
- **Board Dashboard**: The page listing every Board the authenticated User has a membership on, with an action to create a new Board.
- **Card Detail View**: The modal or panel opened by selecting a Card, showing and allowing edits to the Card's title, description, due date, Labels, Comments, and Attachments.
- **Drag-and-Drop Reorder**: The user interaction of picking up a Column or Card and dropping it at a new position, either within the same list or into a different Column (Cards only), via mouse, touch, or an equivalent keyboard control, as scoped by Requirement 11.
- **Drop Placeholder**: The visual marker shown at the candidate insertion point while a Column or Card is being dragged, indicating where it will land if released there.
- **Optimistic Update**: A state update applied to the UI immediately upon a user action, before the corresponding API request resolves, which is rolled back if that request fails.
- **Staleness Indicator**: The visual badge and elapsed-time label shown on a Card using the `is_stale` and `days_in_column` fields returned by the backend.
- **Hover Zoom Effect**: The micro-interaction where a Column is scaled up slightly in place while a pointer rests over it and scaled back down when the pointer leaves, animated with a smooth CSS transition rather than applied as an instant, discrete change, in the manner of Pinterest/Trello-style card grids.
- **Toast**: A transient, non-blocking notification shown to report the outcome of an action (success or error).
- **Protected Route**: Any application route other than the login and registration pages, which requires an active Session to render.
- **Assignee**: The single Board member, if any, currently responsible for a Card, as returned by the backend's `assignee_id` field.
- **Notification**: A backend-persisted record of an event relevant to the current User (a Comment on a Card they're involved with, a Card assigned to them, a Board invitation, or a Card of theirs becoming due or Stale), distinct from a Toast: a Notification persists across page loads and sessions until the User marks it read, while a Toast is transient and tied to the action that triggered it.
- **Notification Bell**: The persistent top-bar icon that opens the Notification Panel and shows the current unread Notification count.
- **Notification Panel**: The list of the current User's Notifications opened from the Notification Bell.
- **Board Navigation Sidebar**: The persistent left-hand panel, rendered on every protected page (every `/boards/*` page, plus `/profile` and `/my-tasks`, as part of the shared app shell those pages all render), listing every Board the authenticated User has a membership on and highlighting the Board currently being viewed, if any.
- **Search Bar**: The persistent control in the top bar, rendered on every `/boards/*` page, that lets the User submit a text query searched across their own Boards, Columns, Cards, and Comments.
- **Search Result**: One matched Board, Column, Card, or Comment returned for a Search Bar query, together with the location — its Board and, where applicable, Column and Card — in which the match was found.
- **Filter Bar**: The control on a Board page that lets the User select one or more options within each of three independent categories — Member, Due Date, and Label — to narrow which Cards are rendered within their existing Columns.
- **Active Filter**: One selected option within the Filter Bar's Member, Due Date, or Label category.
- **Reminder Lead Time**: An optional, User-chosen whole number of days (1-90) before a Card's due date, selected from the Reminder control in the Card Detail View as a preset ("1 day before", "2 days before", "1 week before") or a custom value, at which the User wants to be notified ahead of that Card becoming due; mirrors the backend's `reminder_lead_time_days` field and is always cleared when the Card's due date is cleared.

## Requirements

### Requirement 1: User Registration

**User Story:** As a new visitor, I want to create an account from the web app, so that I can start using the task management application.

#### Acceptance Criteria

1. WHEN a visitor submits the registration form with a name, email, and password, THE frontend SHALL send a registration request to the backend and, on success, SHALL establish a Session for the newly created User and navigate to the Board Dashboard.
2. IF the registration form is submitted with an empty name, an empty or malformed email, or a password shorter than 8 characters, THEN THE frontend SHALL prevent the request from being sent and SHALL display an inline validation message next to each invalid field.
3. IF the backend rejects a registration request with a conflict error (email already registered), THEN THE frontend SHALL display an inline error on the email field indicating the email is already in use, without navigating away from the registration form.
4. IF the backend rejects a registration request with a validation error, THEN THE frontend SHALL display the returned field-level error messages next to the corresponding form fields.
5. WHILE a registration request is in flight, THE frontend SHALL disable the form's submit control and show a loading indicator on it.
6. THE frontend SHALL mask password input by default and SHALL provide a control to temporarily reveal it as plain text.

### Requirement 2: User Login and Session Persistence

**User Story:** As a registered user, I want to log in and stay logged in across page reloads, so that I don't have to re-authenticate every time I use the app.

#### Acceptance Criteria

1. WHEN a User submits the login form with an email and password that the backend accepts, THE frontend SHALL store the returned authentication token and User identity in Session state and navigate to the Board Dashboard.
2. IF the backend rejects a login request with an authentication error, THEN THE frontend SHALL display a single error message indicating the email or password is incorrect, without indicating which one.
3. IF the login form is submitted with an empty email, an empty password, or a malformed email, THEN THE frontend SHALL prevent the request from being sent and SHALL display an inline validation message next to each invalid field.
4. WHEN the application loads and a previously stored, unexpired authentication token is found, THE frontend SHALL restore the Session from that token without requiring the User to log in again.
5. IF a stored authentication token is absent, malformed, or has passed its 24-hour validity period, THEN THE frontend SHALL treat the User as unauthenticated and SHALL clear any stored token.
6. WHEN any API request made with an active Session's token receives an authentication-required error response, THE frontend SHALL clear the Session, discard the stored token, and navigate to the login page.
7. WHILE a login request is in flight, THE frontend SHALL disable the form's submit control and show a loading indicator on it.

### Requirement 3: Logout and Route Protection

**User Story:** As a logged-in user, I want to log out and have unauthenticated visitors kept out of my boards, so that my account and work stay private on a shared device.

#### Acceptance Criteria

1. WHEN a User activates the logout control, THE frontend SHALL clear the Session, discard the stored authentication token, and navigate to the login page.
2. WHEN an unauthenticated visitor requests a Protected Route, THE frontend SHALL navigate to the login page without rendering the requested route's content.
3. WHEN a User with an active Session requests the login or registration page, THE frontend SHALL navigate to the Board Dashboard instead of rendering the login or registration form.
4. THE frontend SHALL attach the Session's authentication token to every request it sends to a backend endpoint other than registration and login.

### Requirement 4: Board Dashboard

**User Story:** As a logged-in user, I want to see every board I belong to and create new ones, so that I have a starting point for organizing my work.

#### Acceptance Criteria

1. WHEN a User navigates to the Board Dashboard, THE frontend SHALL request the User's Board list from the backend and render each Board's name as a navigable entry.
2. IF the User has no Board membership, THEN THE frontend SHALL render an empty-state message on the Board Dashboard together with the create-Board action, instead of an empty list with no explanation.
3. WHILE the Board list request is in flight, THE frontend SHALL render a loading state in place of the Board list.
4. IF the Board list request fails, THEN THE frontend SHALL render an error state with a control to retry the request.
5. WHEN a User submits the create-Board form with a name from 1 to 100 characters, THE frontend SHALL send a create-Board request and, on success, SHALL add the new Board to the Board Dashboard and navigate to the new Board's page.
6. IF the create-Board form is submitted with an empty name, a whitespace-only name, or a name longer than 100 characters, THEN THE frontend SHALL prevent the request from being sent and SHALL display an inline validation message.

### Requirement 5: Board Page — Settings, Rename, and Delete

**User Story:** As a board owner, I want to rename or delete a board I own, so that I can keep my workspace organized and remove boards I no longer need.

#### Acceptance Criteria

1. WHEN a User with the `owner` Role on a Board renames it to a value from 1 to 100 characters, THE frontend SHALL send an update-Board request and, on success, SHALL reflect the new name on the Board page and the Board Dashboard.
2. IF a User with the `member` or `viewer` Role views the Board page, THEN THE frontend SHALL NOT render the rename or delete controls for that Board.
3. WHEN a User with the `owner` Role activates the delete-Board control, THE frontend SHALL show a confirmation prompt naming the Board before sending the delete request.
4. WHEN a Board delete request succeeds, THE frontend SHALL remove the Board from the Board Dashboard and navigate the User away from the deleted Board's page.
5. IF a rename or delete request fails, THEN THE frontend SHALL display a Toast describing the failure and SHALL leave the Board's displayed name and existence unchanged.

### Requirement 6: Board Membership Management

**User Story:** As a board owner, I want to invite collaborators and manage their roles from the board page, so that I can control who can view and edit my board.

#### Acceptance Criteria

1. WHEN a User with the `owner` Role opens the member management panel, THE frontend SHALL request and render the Board's member list with each member's name, email, and Role.
2. WHEN a User with the `owner` Role submits an invitation with an email and a Role of `member` or `viewer`, THE frontend SHALL send an invite request and, on success, SHALL add the invited member to the rendered member list.
3. IF the backend rejects an invitation with a not-found error (no matching registered User) or a conflict error (already a member), THEN THE frontend SHALL display an inline error on the invitation form describing the specific failure.
4. WHEN a User with the `owner` Role changes another member's Role, THE frontend SHALL send a role-change request and, on success, SHALL reflect the updated Role in the member list.
5. WHEN a User with the `owner` Role removes another member, THE frontend SHALL show a confirmation prompt naming the member before sending the removal request, and on success SHALL remove that member from the rendered list.
6. IF a role-change or removal request targets the Board's sole remaining `owner`, THEN THE frontend SHALL display the backend's conflict error as a Toast and SHALL leave the member list unchanged.
7. IF a User with the `member` or `viewer` Role views the Board page, THEN THE frontend SHALL NOT render the invite, role-change, or remove controls in the member list, and MAY still render the member list itself as read-only.

### Requirement 7: Column Management

**User Story:** As a board member, I want to add, rename, and delete columns on a board, so that I can define the workflow stages for my work.

#### Acceptance Criteria

1. WHEN a User with the `owner` or `member` Role submits the add-Column control with a name from 1 to 255 characters, THE frontend SHALL send a create-Column request and, on success, SHALL render the new Column at the end of the Board's column list.
2. WHEN a User with the `owner` or `member` Role edits a Column's name to a value from 1 to 255 characters, THE frontend SHALL send a rename request and, on success, SHALL reflect the new name on the Column.
3. WHEN a User with the `owner` or `member` Role deletes a Column, THE frontend SHALL show a confirmation prompt naming the Column and warning that its Cards will also be deleted, before sending the delete request.
4. IF a User with the `viewer` Role views the Board page, THEN THE frontend SHALL NOT render the add-Column, rename, or delete-Column controls.
5. IF a create or rename request is submitted with an empty, whitespace-only, or over-length name, THEN THE frontend SHALL prevent the request from being sent and SHALL display an inline validation message.
6. IF a Column create, rename, or delete request fails after being sent, THEN THE frontend SHALL display a Toast describing the failure and SHALL revert any Optimistic Update already applied to the Column list.
7. WHEN a User hovers a Column with a pointer device (mouse or trackpad), THE frontend SHALL apply a Hover Zoom Effect to that Column — a subtle scale-up (zoom-in) — and SHALL animate the scale change, and any accompanying shadow/elevation change, with a smooth CSS transition rather than an instant, discrete change; WHEN the pointer leaves the Column, THE frontend SHALL animate it back to its resting scale with the same transition. THE frontend SHALL NOT apply the Hover Zoom Effect while that Column is being dragged (Requirement 8) or on touch-only input, where no sustained pointer-hover state exists.

### Requirement 8: Column Reordering

**User Story:** As a board member, I want to drag columns into a new order, so that I can arrange workflow stages to match my process.

#### Acceptance Criteria

1. WHEN a User with the `owner` or `member` Role drags a Column to a new position among the Board's Columns, THE frontend SHALL apply an Optimistic Update showing the Column in its new position immediately, and SHALL send a reorder request for that target position.
2. IF the reorder request succeeds, THE frontend SHALL leave the Optimistically Updated order in place without re-fetching the full Board.
3. IF the reorder request fails, THEN THE frontend SHALL revert the Column list to its last confirmed order and SHALL display a Toast describing the failure.
4. IF a User with the `viewer` Role views the Board page, THEN THE frontend SHALL NOT render Columns as draggable.

### Requirement 9: Card Management

**User Story:** As a board member, I want to create, view, edit, and delete cards within a column, so that I can track individual units of work.

#### Acceptance Criteria

1. WHEN a User with the `owner` or `member` Role submits the add-Card control within a Column with a title from 1 to 255 characters, THE frontend SHALL send a create-Card request and, on success, SHALL render the new Card at the end of that Column.
2. WHEN a User selects a Card, THE frontend SHALL open the Card Detail View showing the Card's title, description, due date, Labels, comment count, and Staleness Indicator.
3. WHEN a User with the `owner` or `member` Role edits a Card's title, description, or due date in the Card Detail View, THE frontend SHALL send an update-Card request and, on success, SHALL reflect the updated fields on the Card and in the Card Detail View.
4. WHEN a User with the `owner` or `member` Role deletes a Card, THE frontend SHALL show a confirmation prompt naming the Card before sending the delete request, and on success SHALL remove the Card from its Column and close the Card Detail View if open.
5. IF a User with the `viewer` Role opens the Card Detail View, THEN THE frontend SHALL render the Card's fields, Labels, Comments, and Attachments as read-only and SHALL NOT render edit, delete, add-Comment, or add-Attachment controls.
6. IF a create or update request is submitted with an empty or over-length title, or an over-length description, THEN THE frontend SHALL prevent the request from being sent and SHALL display an inline validation message next to the invalid field.
7. IF a Card create, update, or delete request fails after being sent, THEN THE frontend SHALL display a Toast describing the failure and SHALL revert any Optimistic Update already applied.
8. WHEN a Card has a non-null due date, THE frontend SHALL render that due date as a label on that Card's entry in the Board view (the Column's Card list), so it is visible without opening the Card Detail View, consistent with how 12.10 renders Labels there; a Card with no due date SHALL render no such label.

### Requirement 10: Card Move and Reorder

**User Story:** As a board member, I want to drag a card within a column or into a different column, so that I can reflect progress on my work.

#### Acceptance Criteria

1. WHEN a User with the `owner` or `member` Role drags a Card to a new position within its current Column or into a different Column on the same Board, THE frontend SHALL apply an Optimistic Update showing the Card in its new Column and position immediately, and SHALL send a move request for that target Column and position.
2. IF the move request succeeds, THE frontend SHALL leave the Optimistically Updated position in place.
3. IF the move request fails, THEN THE frontend SHALL revert the Card to its last confirmed Column and position and SHALL display a Toast describing the failure.
4. WHEN a Card is moved to a different Column, THE frontend SHALL update that Card's displayed Staleness Indicator to reflect the backend's response for the moved Card.
5. IF a User with the `viewer` Role views the Board page, THEN THE frontend SHALL NOT render Cards as draggable.

### Requirement 11: Drag-and-Drop Interaction Scope

**User Story:** As a board member, I want dragging a column or card to feel responsive and work the same way whether I'm using a mouse, a touchscreen, or a keyboard, so that reordering is reliable and usable regardless of my device or ability.

#### Acceptance Criteria

1. THE frontend's Drag-and-Drop Reorder interaction SHALL apply only to Columns within their Board (Requirement 8) and Cards within or across Columns on the same Board (Requirement 10); the Board Dashboard's Board list, a Board's member list, and the ordering of Labels, Comments, and Attachments SHALL NOT be draggable.
2. THE frontend SHALL support starting a Drag-and-Drop Reorder with mouse pointer input and with touch input on a touchscreen, using the same drop targets and resulting order for both input types.
3. WHEN a Column or Card is picked up, THE frontend SHALL render a drag preview following the pointer or touch position and SHALL render a drop placeholder at the candidate insertion point, updating the placeholder's position as the dragged item moves over other Columns or Cards.
4. WHEN a Card is dragged over a Column other than its source Column, THE frontend SHALL render that Column as a valid drop target and SHALL show the drop placeholder among that Column's Cards rather than only within the source Column.
5. WHEN a drag gesture is released over a valid drop target, THE frontend SHALL treat it as a reorder/move action per Requirement 8 or Requirement 10; WHEN a drag gesture is released outside any valid drop target, or the User presses Escape while dragging, THE frontend SHALL cancel the drag, return the Column or Card to its last confirmed position, and SHALL NOT send a reorder or move request.
6. THE frontend SHALL provide a keyboard-operable alternative to mouse/touch dragging for reordering a Column or moving a Card — equivalent move-up/move-down (Columns) and move-up/move-down/move-to-adjacent-Column (Cards) controls reachable via keyboard focus — that produces the same reorder/move request described in Requirement 8 or Requirement 10.
7. WHEN a drag gesture nears the edge of a horizontally or vertically scrollable Column or Board area, THE frontend SHALL auto-scroll that area in the direction of the edge until the gesture moves away from it or is released.
8. THE frontend's Drag-and-Drop Reorder interaction SHALL be limited to moving a single Column or a single Card per gesture; multi-select or bulk dragging of several Cards at once is out of scope for this spec.
9. Dragging a file from the operating system onto the browser window to upload it as an Attachment is a distinct interaction from Drag-and-Drop Reorder and is out of scope for this spec; Attachment uploads follow Requirement 14's file-selection flow only.

### Requirement 12: Label Management and Assignment

**User Story:** As a board member, I want to define labels on a board and attach them to cards, so that I can categorize and visually filter work.

#### Acceptance Criteria

1. WHEN a User with the `owner` or `member` Role creates a Label with a name from 1 to 50 characters and a color chosen from the Board's predefined color set, THE frontend SHALL send a create-Label request and, on success, SHALL add the Label to the Board's available Label list.
2. WHEN a User with the `owner` or `member` Role deletes a Label, THE frontend SHALL show a confirmation prompt before sending the delete request, and on success SHALL remove the Label from the available Label list and from every Card currently displaying it.
3. WHEN a User with the `owner` or `member` Role toggles a Label on a Card in the Card Detail View, THE frontend SHALL send an assign or remove request matching the toggle's direction and SHALL reflect the resulting Label set on the Card and in the Card Detail View.
4. IF a Label create or rename/recolor request is submitted with an empty or over-length name, or a color outside the Board's predefined set, THEN THE frontend SHALL prevent the request from being sent and SHALL display an inline validation message.
5. IF a User with the `viewer` Role opens the Card Detail View, THEN THE frontend SHALL render that Card's assigned Labels as read-only chips and SHALL NOT render the Label popover's toggle, create, rename, or delete controls.
6. IF a Label assign, remove, create, rename/recolor, or delete request fails after being sent, THEN THE frontend SHALL display a Toast describing the failure and SHALL revert any Optimistic Update already applied to the Card's or Board's Label set.
7. WHEN a User opens a Board page, THE frontend SHALL request and render that Board's complete Label list from the backend, not only Labels created during the current browser session.
8. WHEN a User with the `owner` or `member` Role renames and/or recolors an existing Label from the Label popover's edit control, THE frontend SHALL send an update-Label request and, on success, SHALL reflect the updated name and color everywhere that Label is displayed — the Board's available Label list, the popover, and every Card currently displaying it.
9. THE frontend SHALL render Label management — a search filter over the Board's Labels, a per-Label assign/unassign toggle, a per-Label edit (rename/recolor) control, and a create-Label control — only inside a popover opened from the Card Detail View; THE frontend SHALL NOT render a separate board-level Label management surface.
10. THE frontend SHALL render each of a Card's assigned Labels as a compact colored indicator on that Card's entry in the Board view (the Column's Card list), so a Card's Labels are visible without opening the Card Detail View; this indicator SHALL update immediately whenever the Card's Label set changes, consistent with 12.3, 12.6, and 12.8.

### Requirement 13: Comment Management

**User Story:** As a board member, I want to add and read comments on a card, so that I can discuss work with my collaborators.

#### Acceptance Criteria

1. WHEN a User opens the Card Detail View, THE frontend SHALL request and render that Card's Comments in ascending order by creation time, each showing its author's name and creation time.
2. WHEN a User with the `owner` or `member` Role submits a Comment with text from 1 to 2000 non-whitespace-only characters, THE frontend SHALL send an add-Comment request and, on success, SHALL append the new Comment to the rendered comment thread and clear the input.
3. WHEN a User who authored a Comment, or who holds the `owner` Role on the Board, views that Comment, THE frontend SHALL render a delete control for it; for any other User, THE frontend SHALL NOT render a delete control on that Comment.
4. WHEN a User deletes a Comment they are permitted to delete, THE frontend SHALL show a confirmation prompt before sending the delete request, and on success SHALL remove the Comment from the rendered thread.
5. IF the add-Comment input is empty, whitespace-only, or exceeds 2000 characters, THEN THE frontend SHALL disable the submit control for the Comment form.
6. IF an add-Comment or delete-Comment request fails after being sent, THEN THE frontend SHALL display a Toast describing the failure and SHALL leave the rendered comment thread unchanged from its last confirmed state.

### Requirement 14: Attachment Management

**User Story:** As a board member, I want to attach files to a card and remove them, so that I can share supporting material relevant to the work.

#### Acceptance Criteria

1. WHEN a User opens the Card Detail View, THE frontend SHALL request and render that Card's Attachments ordered by upload time, each showing its filename and uploader.
2. WHEN a User with the `owner` or `member` Role selects a file of at most 10 MB, THE frontend SHALL send an add-Attachment request and, on success, SHALL append the new Attachment to the rendered list.
3. IF a User selects a file larger than 10 MB or with a filename longer than 255 characters, THEN THE frontend SHALL prevent the upload request from being sent and SHALL display an inline error describing the limit that was exceeded.
4. WHILE an add-Attachment request is in flight, THE frontend SHALL render an upload-progress indicator for that Attachment.
5. WHEN a User with the `owner` or `member` Role deletes an Attachment, THE frontend SHALL show a confirmation prompt before sending the delete request, and on success SHALL remove the Attachment from the rendered list.
6. IF an add-Attachment or delete-Attachment request fails after being sent, THEN THE frontend SHALL display a Toast describing the failure and SHALL leave the rendered Attachment list unchanged from its last confirmed state.

### Requirement 15: Card Staleness Indicator

**User Story:** As a board member, I want to see at a glance which cards have been sitting in the same column too long, so that I can spot work that may be stuck.

#### Acceptance Criteria

1. WHEN a Board's Columns and Cards are rendered, THE frontend SHALL show a Staleness Indicator badge on every Card whose `is_stale` field from the backend is `true`, and SHALL NOT show that badge on a Card whose `is_stale` field is `false`.
2. WHEN a User views a Card or its Card Detail View, THE frontend SHALL display the Card's `days_in_column` value from the backend as a human-readable elapsed-time label.
3. THE frontend SHALL treat `is_stale` and `days_in_column` as values computed and returned by the backend and SHALL NOT compute or override them on the client.
4. WHEN a Card is moved to a different Column or its Board data is re-fetched, THE frontend SHALL update the Card's Staleness Indicator and elapsed-time label to match the backend's latest returned values.

### Requirement 16: Role-Based UI Controls

**User Story:** As a board member, I want the interface to only show me actions I'm allowed to perform, so that I'm not confused by controls that will fail.

#### Acceptance Criteria

1. WHEN the frontend renders a Board page, THE frontend SHALL determine the current User's Role on that Board from the backend's response and SHALL use it to decide which mutating controls (create, rename, delete, move, invite, assign) are rendered, consistent with Requirements 5 through 14's per-Role rules.
2. IF the current User's Role on a Board changes while the Board page is open (e.g. after a role-change by an owner), THEN THE frontend SHALL reflect the updated Role's permitted controls the next time the Board's data is re-fetched.
3. IF a mutating request is rejected by the backend with a forbidden error despite the frontend's own Role check, THEN THE frontend SHALL display a Toast describing the permission failure and SHALL revert any Optimistic Update already applied.

### Requirement 17: Responsive Layout

**User Story:** As a user on a phone, tablet, or desktop browser, I want the board view to remain usable at my screen size, so that I can manage my work from any device.

#### Acceptance Criteria

1. WHEN the Board page is rendered on a viewport narrower than the tablet breakpoint, THE frontend SHALL stack Columns vertically with each Column's Cards scrollable within it.
2. WHEN the Board page is rendered on a viewport at or above the tablet breakpoint, THE frontend SHALL lay out Columns horizontally with the Column list scrollable as a row.
3. WHEN the Card Detail View is opened on a viewport narrower than the tablet breakpoint, THE frontend SHALL render it as a full-screen view; on a viewport at or above the tablet breakpoint, THE frontend SHALL render it as a centered modal.

### Requirement 18: Loading and Error Feedback

**User Story:** As a user, I want clear feedback while data is loading or when something goes wrong, so that I know whether to wait, retry, or that my action succeeded.

#### Acceptance Criteria

1. WHILE any data-fetching request for a page's primary content (Board Dashboard list, Board detail, Card Detail View) is in flight, THE frontend SHALL render a loading state in place of that content.
2. IF a data-fetching request for a page's primary content fails, THEN THE frontend SHALL render an error state with a control to retry the request, instead of rendering stale or partial content.
3. WHEN a mutating request (create, update, delete, move, assign) succeeds, THE frontend SHALL display a success Toast only when the action is not already visually confirmed by the resulting UI change (e.g. a new Card appearing); WHEN a mutating request fails, THE frontend SHALL always display an error Toast describing the failure.
4. THE frontend SHALL render a distinct, user-readable error message for each of the backend's error categories (validation, authentication-required, forbidden, not-found, conflict) rather than a single generic error message, except where a Requirement above specifies the exact wording or placement for a given category.

### Requirement 19: Account Menu and Password Change

**User Story:** As a logged-in user, I want to see my name and change my password from a menu, so that I can manage my account without leaving the page I'm on.

#### Acceptance Criteria

1. THE frontend SHALL display the Session's User name in the persistent top bar on every `/boards/*` page.
2. WHEN a User clicks their displayed name, THE frontend SHALL open an Account Menu containing a "Reset Password" control; WHEN the User clicks outside the Account Menu, presses Escape, or selects a control within it, THE frontend SHALL close the Account Menu.
3. WHEN a User selects "Reset Password" from the Account Menu, THE frontend SHALL open a form requesting the User's current password, a new password, and a confirmation of the new password.
4. WHEN a User submits the password change form with a current password, a new password (8-128 characters) that matches its confirmation, THE frontend SHALL send a password change request and, on success, SHALL close the form and display a confirmation Toast.
5. IF the password change request fails because the current password is incorrect, THEN THE frontend SHALL display that error inline on the current-password field without closing the form.
6. IF the new password and its confirmation do not match, THEN THE frontend SHALL prevent form submission and display a validation message, without sending a request.
7. IF the password change request fails validation (e.g. the new password is too short or too long), THEN THE frontend SHALL display the field-level error(s) inline, per Requirement 18.4.

### Requirement 20: Card Assignment

**User Story:** As a board member, I want to assign a card to a specific board member from the card detail view, so that it's clear who is responsible for that work.

#### Acceptance Criteria

1. WHEN a User with the `owner` or `member` Role opens the Card Detail View, THE frontend SHALL render an Assignee control listing the Board's members and an "Unassigned" option, showing the Card's current Assignee (if any) as selected.
2. WHEN a User with the `owner` or `member` Role selects a different member or "Unassigned" in the Assignee control, THE frontend SHALL apply an Optimistic Update showing the new Assignee immediately and SHALL send an assignment request.
3. IF the assignment request fails, THEN THE frontend SHALL revert the Card's displayed Assignee to its last confirmed value and SHALL display a Toast describing the failure.
4. WHEN a Card has an Assignee, THE frontend SHALL render that Assignee's name (or initials, on the Card Item) on both the Card Item and the Card Detail View.
5. IF a User with the `viewer` Role opens the Card Detail View, THEN THE frontend SHALL render the Card's Assignee as read-only and SHALL NOT render the Assignee control.

### Requirement 21: Notifications

**User Story:** As a logged-in user, I want to see a badge for unread notifications and open a list of them from anywhere in the app, so that I know when a comment, assignment, invitation, or due/stale card needs my attention without having to re-check every board.

#### Acceptance Criteria

1. WHILE a Session is active, THE frontend SHALL poll the backend's unread-Notification-count endpoint on a fixed interval (every 30 seconds) using a single recurring timer, starting that timer when the Session becomes active.
2. WHEN the component that owns the polling timer unmounts, or the Session ends (logout, token-expiry-triggered redirect, or any other transition to unauthenticated), THE frontend SHALL clear that polling timer so that no further poll request is sent on its account, before starting a new timer if a new Session becomes active.
3. THE frontend SHALL render a Notification Bell in the persistent top bar on every `/boards/*` page, showing a numeric badge equal to the most recently polled unread count whenever that count is greater than 0, and no badge when it is 0.
4. WHEN a User clicks the Notification Bell, THE frontend SHALL open the Notification Panel, request the current User's Notification list from the backend, and render each Notification's message, relative creation time, and read/unread visual state, ordered newest first.
5. WHEN a User clicks an unread Notification in the Notification Panel, THE frontend SHALL send a mark-as-read request for it, update its visual state to read, decrement the displayed unread count by one, and — when that Notification references a Board or Card the User can still access — navigate to it.
6. WHEN a User activates a "mark all as read" control in the Notification Panel, THE frontend SHALL send a mark-all-as-read request and, on success, SHALL update every rendered Notification's visual state to read and SHALL set the displayed unread count to 0.
7. IF a Notification references a Board or Card the User no longer has a BoardMembership on, THEN clicking it SHALL display a Toast explaining the content is no longer accessible instead of navigating.
8. IF a background poll of the unread-count endpoint fails, THEN THE frontend SHALL leave the last successfully polled count displayed, SHALL NOT display an error Toast for that failed poll, and SHALL retry on the next scheduled interval.
9. IF a request to open the Notification Panel or mark a Notification as read fails, THEN THE frontend SHALL display a Toast describing the failure and SHALL leave the Notification Panel's contents and the displayed unread count unchanged from their last confirmed state.

### Requirement 22: Board Navigation Sidebar

**User Story:** As a logged-in user, I want a persistent sidebar listing all my boards, so that I can jump between boards without returning to the Dashboard first.

#### Acceptance Criteria

1. THE frontend SHALL render the Board Navigation Sidebar on every protected page — every `/boards/*` page, `/profile` (Requirement 26), and `/my-tasks` (Requirement 27) — listing every Board the authenticated User has a membership on as a navigable entry showing the Board's name.
2. WHEN a User is viewing a Board page, THE frontend SHALL visually highlight that Board's entry in the Board Navigation Sidebar.
3. WHEN a User selects a Board entry in the Board Navigation Sidebar, THE frontend SHALL navigate to that Board's page.
4. WHILE the Board list request backing the Board Navigation Sidebar is in flight, THE frontend SHALL render a loading state in the Sidebar; IF that request fails, THEN THE frontend SHALL render an error state with a control to retry the request, in place of the Sidebar's list.
5. IF the User has no Board membership, THEN THE frontend SHALL render an empty-state message in the Board Navigation Sidebar together with a create-Board action, consistent with Requirement 4.2.
6. THE frontend SHALL render a create-Board action in the Board Navigation Sidebar that opens the same create-Board form described in Requirement 4.5 and 4.6.
7. WHEN a Board is created, renamed, or deleted (Requirements 4.5, 5.1, 5.4), THE frontend SHALL reflect the change in the Board Navigation Sidebar without requiring a page reload, from the same underlying Board list the Board Dashboard renders.
8. WHEN a `/boards/*` page is rendered on a viewport narrower than the tablet breakpoint, THE frontend SHALL render the Board Navigation Sidebar minimized (collapsed to a narrow icon rail, per 22.9) by default rather than expanded, consistent with Requirement 17's mobile-first layout; WHEN the viewport is at or above the tablet breakpoint, THE frontend SHALL render the Board Navigation Sidebar expanded by default.
9. THE frontend SHALL render a minimize control on the expanded Board Navigation Sidebar, and a restore control reachable while it is minimized, at every viewport size — not only below the tablet breakpoint — so a User on a desktop-sized viewport can also minimize it independently of the breakpoint-based default state in 22.8. Minimizing SHALL animate the Sidebar's own width down to a narrow icon rail that keeps each Board entry reachable (rendered as a compact per-Board icon) rather than removing the Sidebar from the layout, and restoring SHALL animate it back to full width.

### Requirement 23: Global Search

**User Story:** As a logged-in user, I want to search across my boards, columns, cards, and comments from a single search bar, so that I can jump straight to the item I'm looking for without browsing through every board by hand.

#### Acceptance Criteria

1. THE frontend SHALL render the Search Bar in the persistent top bar on every `/boards/*` page.
2. WHEN a User submits a non-empty, non-whitespace-only query of at most 100 characters in the Search Bar, THE frontend SHALL send a search request to the backend and render the returned Search Results grouped by resource type (Board, Column, Card, Comment).
3. THE frontend SHALL render, for every Search Result, the location in which it was found: a Board result shows the Board's own name; a Column result shows its Board's name; a Card result shows its Column's name and Board's name; a Comment result shows a snippet of the Comment's text together with its Card's title, Column's name, and Board's name.
4. WHEN a User selects a Search Result, THE frontend SHALL navigate to that result's containing Board, opening that Card's Detail View for a Card or Comment result.
5. IF the Search Bar's input is empty or whitespace-only, THEN THE frontend SHALL NOT send a search request and SHALL NOT render a Search Results panel.
6. WHILE a search request is in flight, THE frontend SHALL render a loading state in the Search Results panel.
7. IF a search request fails, THEN THE frontend SHALL render an error state with a control to retry the request, in place of the Search Results panel.
8. IF a search request returns no Search Results across every resource type, THEN THE frontend SHALL render an explicit "no results" message rather than an empty panel.
9. THE frontend SHALL debounce Search Bar input so that a search request is sent no more than once per 300 milliseconds of the User's typing, rather than sending one request per keystroke.
10. WHEN a User clicks outside the Search Results panel, or presses Escape while it is open, THE frontend SHALL close the Search Results panel without clearing the Search Bar's input.

### Requirement 24: Board Filtering

**User Story:** As a board member, I want to filter a board's cards by member, due date, and label, so that I can quickly focus on the work that matters to me right now without leaving the board.

#### Acceptance Criteria

1. THE frontend SHALL render a Filter Bar control in the Board page, reachable by every Role (`owner`, `member`, and `viewer`), offering three independent filter categories: Member, Due Date, and Label.
2. THE Filter Bar's Member category SHALL offer "No member" (Cards with no Assignee), "Assigned to me" (Cards whose Assignee is the current User), and one option per the Board's members (that member's name), each independently selectable.
3. THE Filter Bar's Due Date category SHALL offer "Overdue" (a due date earlier than the current date), "Due today", "Due this week" (a due date within the next 7 days inclusive of today), and "No due date", each independently selectable.
4. THE Filter Bar's Label category SHALL offer one option per the Board's Labels, each shown with that Label's name and colored swatch and independently selectable.
5. WHEN one or more options are selected within a category, THE frontend SHALL render only Cards matching at least one selected option in every category that has at least one selection, and SHALL impose no constraint from a category with no selection — so Active Filters within a category combine with OR and the three categories combine with AND.
6. WHEN a User changes any Active Filter, THE frontend SHALL update which Cards are rendered within their existing Columns immediately, without sending a request to the backend.
7. WHEN every Card in a Column is hidden by the current Active Filters while that Column itself has one or more Cards, THE frontend SHALL still render that Column and SHALL show a message indicating no Cards match the current filters, distinct from the message or empty state shown when the Column has no Cards at all.
8. THE frontend SHALL show a visible count of how many Active Filters are currently selected, and SHALL render a "Clear filters" control that, when activated, deselects every option across all three categories.
9. WHEN a User navigates from one Board to a different Board, THE frontend SHALL reset every Active Filter for the new Board rather than carrying the previous Board's selections forward.
10. A Card hidden by the current Active Filters SHALL NOT be rendered as draggable (Requirement 11); THE frontend SHALL NOT otherwise change Requirement 8's or Requirement 10's reorder/move behavior because of any Active Filter.

### Requirement 25: Due Date Reminder

**User Story:** As a board member, I want to set a reminder for a card's due date from a simple dropdown, so that I get notified with enough lead time instead of only finding out on the day it's due.

#### Acceptance Criteria

1. WHEN a User with the `owner` or `member` Role opens the Card Detail View for a Card that has a due date, THE frontend SHALL render a Reminder control offering "None", "1 day before", "2 days before", "1 week before", and "Custom…", pre-selected to that Card's current Reminder Lead Time (or "None" if unset).
2. IF a Card has no due date, THEN THE frontend SHALL render the Reminder control disabled with a message indicating a due date must be set first, and SHALL NOT send a request to set a Reminder Lead Time.
3. WHEN a User selects "1 day before", "2 days before", or "1 week before", THE frontend SHALL apply an Optimistic Update showing that selection immediately and SHALL send an update request setting the Card's Reminder Lead Time to 1, 2, or 7 days respectively.
4. WHEN a User selects "Custom…", THE frontend SHALL reveal a numeric input constrained to whole numbers from 1 to 90; WHEN the User submits a valid value from that input, THE frontend SHALL apply an Optimistic Update and send an update request setting the Card's Reminder Lead Time to that value.
5. IF the Custom input is submitted empty, non-numeric, or outside 1 to 90, THEN THE frontend SHALL prevent the request from being sent and SHALL display an inline validation message next to the input.
6. WHEN a User selects "None", THE frontend SHALL apply an Optimistic Update clearing the Card's Reminder Lead Time and SHALL send an update request clearing it.
7. IF a Reminder Lead Time update request fails, THEN THE frontend SHALL revert the Reminder control to its last confirmed selection and SHALL display a Toast describing the failure.
8. WHEN a User clears a Card's due date, THE frontend SHALL reset the Reminder control to "None" and SHALL disable it per Criterion 2, consistent with the backend's own cascade-clear rule, without requiring a separate confirmation.
9. IF a User with the `viewer` Role opens the Card Detail View, THEN THE frontend SHALL render the Card's current Reminder Lead Time (or nothing, if unset) as read-only text and SHALL NOT render the Reminder control.

### Requirement 26: User Profile Page

**User Story:** As a logged-in user, I want a dedicated page where I can view and update my name and email, so that I can keep my account information accurate without digging through a menu to find it.

#### Acceptance Criteria

1. WHEN an authenticated User navigates to `/profile`, THE frontend SHALL render a form with `name` and `email` fields pre-populated from the Session's current User (`AuthContext`).
2. WHEN a User submits the profile form with a name of 1-100 characters and an email in valid format, THE frontend SHALL send a profile update request and, on success, SHALL update the Session's User in `AuthContext` with the response and display a confirmation Toast.
3. IF the profile update request fails because the email is already registered to another user, THEN THE frontend SHALL display that error inline on the email field without navigating away.
4. IF the profile update request fails validation, THEN THE frontend SHALL display the field-level error(s) inline, per Requirement 18.4.
5. THE frontend SHALL NOT render a password field on the profile form; password changes remain available only through the existing Account Menu's "Reset Password" control (Requirement 19).
6. THE frontend SHALL provide a link to `/profile` from the Account Menu (Requirement 19), labeled distinctly from "Reset Password".
7. IF a User who is not authenticated navigates to `/profile`, THEN THE frontend SHALL treat it as a Protected Route (Requirement 3) and redirect to `/login`.

### Requirement 27: My Tasks Page

**User Story:** As a board member, I want a page listing every card assigned to me across all my boards, grouped by board, so that I can see my workload without opening each board separately.

#### Acceptance Criteria

1. WHEN an authenticated User navigates to `/my-tasks`, THE frontend SHALL fetch that User's assigned Cards and render them grouped by Board, each group headed by its Board's name.
2. WHILE the request is pending, THE frontend SHALL render the Loading state (Requirement 18.1); IF the request fails, THEN THE frontend SHALL render the Error state (Requirement 18.2).
3. WHEN a User selects a Card on `/my-tasks`, THE frontend SHALL navigate to that Card's Board with that Card's id, reusing the same navigation mechanism a Search Result already uses to open a Card's Detail View once the Board's data has loaded (Requirement 23.4).
4. THE frontend SHALL render each Card entry with its title, due date (if any), and Staleness Indicator (if stale), consistent with how a Card is rendered elsewhere (Requirement 15).
5. IF the requesting User has no assigned Cards, THEN THE frontend SHALL render an empty-state message rather than an empty page.
6. THE frontend SHALL provide a link to `/my-tasks` from the Board Navigation Sidebar (Requirement 22).
7. IF a User who is not authenticated navigates to `/my-tasks`, THEN THE frontend SHALL treat it as a Protected Route (Requirement 3) and redirect to `/login`.
