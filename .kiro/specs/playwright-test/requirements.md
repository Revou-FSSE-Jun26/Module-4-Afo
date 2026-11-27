# Requirements Document

## Introduction

This document defines the requirements for an end-to-end (E2E) test suite, built with Playwright, that exercises the `task-management-frontend` web application against a running `task-management-backend` instance through a real browser. Each Requirement below describes one **Journey**: a sequence of real user actions that a test automates, together with the observable outcomes the test must assert. Every Journey other than the reusable AUTH precondition (Requirement 1) is built on top of it, so this spec treats AUTH as a shared building block rather than restating it in every Journey.

This spec is maintained independently of `task-management-frontend` and `task-management-backend`: it has its own requirements, design, tasks, and changelog. It does not restate those specs' acceptance criteria; it references the Requirement each Journey verifies, so the two stay traceable to each other without duplicating their wording. Journeys not yet covered by this document (e.g. Account Menu/password change, Board Navigation Sidebar, responsive layout, Column/Card reordering beyond Requirement 7's move) are out of scope for this version and are added as later changelog versions per `change-management.md`, not folded in silently. Due Date Reminder (`task-management-frontend` Requirement 25) is deliberately excluded rather than merely deferred: as of this version it is unimplemented in both `task-management-backend` and `task-management-frontend` (no `reminder_lead_time_days` field, no Reminder control anywhere in the code) — it exists only as written requirements, so there is no behavior yet for a Journey to exercise. It is added back once that feature is actually built.

## Glossary

- **E2E Test Suite**: The Playwright test project defined by this spec, run against a live frontend (Next.js dev/build server) and backend (Flask) instance.
- **Journey**: One user-facing scenario covered by this spec (e.g. "Owner renames and deletes a board"), implemented as one or more Playwright test cases that share a common setup.
- **Owner Test User**: The seeded account identified by `TEST_USER_EMAIL`/`TEST_USER_PASSWORD` in `.env.test`, used by every Journey in this version as the Board owner.
- **Member Test User**: The seeded account identified by `TEST_MEMBER_EMAIL`/`TEST_MEMBER_PASSWORD` in `.env.test`, used by Journeys that require a second Board member distinct from the Owner Test User (Requirements 3, 4, 5).
- **Viewer Test User**: The seeded account identified by `TEST_VIEWER_EMAIL`/`TEST_VIEWER_PASSWORD` in `.env.test`, used by Requirement 8 to exercise the `viewer` Role's restricted controls.
- **Newly Registered Test User**: An account with a uniquely generated email and a fixed test password, created at runtime by Requirement 10's registration Journey rather than pre-seeded in `.env.test`.
- **Test File**: A small fixture file, checked into the test suite or generated at runtime, used by Requirement 16's attachment-upload assertions.
- **AUTH Precondition**: The reusable login-and-verify step defined by Requirement 1: submitting the login form for a given Test User and confirming the Board Dashboard renders. Every other Journey begins by completing it.
- **Test Board**: A Board created by a Journey for its own exclusive use, with a uniquely generated name, so the Journey can run repeatedly without colliding with or depending on another Journey's data.
- **Journey Fixture**: The Playwright fixture/helper code that performs the AUTH Precondition and any shared setup (e.g. creating a Test Board, inviting the Member Test User) on a Journey's behalf.
- **Trace**: The Playwright trace file (`trace.zip`) and screenshot captured for a failed test run, used to diagnose the failure without re-running it.

## Requirements

### Requirement 1: Reusable Authentication Precondition (AUTH)

**User Story:** As an E2E test author, I want a single reusable login-and-verify step, so that every Journey can start from an authenticated, confirmed-loaded state without duplicating login logic in each test file.

#### Acceptance Criteria

1. WHEN a Journey begins, THE E2E Test Suite SHALL perform the AUTH Precondition for the Test User the Journey specifies: submit the login form with that user's email and password, and assert that the Board Dashboard renders.
2. THE AUTH Precondition SHALL be implemented once, as a shared Journey Fixture, and reused by every Journey in this spec rather than duplicated inline in each test file.
3. THE AUTH Precondition SHALL support authenticating as the Owner Test User, the Member Test User, or the Viewer Test User, selected by the calling Journey, so a multi-actor Journey (Requirements 5, 6, 8) can authenticate as each actor in turn within the same test run.
4. IF submitting the login form does not result in the Board Dashboard rendering within the suite's configured timeout, THEN THE E2E Test Suite SHALL fail the test with an error that identifies the AUTH step, distinguishing an AUTH failure from a failure in the Journey's own steps.
5. THE E2E Test Suite SHALL read `TEST_USER_EMAIL`, `TEST_USER_PASSWORD`, `TEST_MEMBER_EMAIL`, `TEST_MEMBER_PASSWORD`, `TEST_VIEWER_EMAIL`, and `TEST_VIEWER_PASSWORD` from the `.env.test` file (or equivalent CI-provided environment variables), and SHALL fail fast, before any browser is launched, with an error naming the missing variable, if any of the six is unset or empty. `TEST_VIEWER_EMAIL`/`TEST_VIEWER_PASSWORD` identify a plain registered account with no pre-existing Board membership, since Requirement 8 grants it the `viewer` Role itself.

### Requirement 2: Owner Journey — Board Rename and Delete

**User Story:** As the board owner, I want an E2E test that renames and then deletes a board I own, so that a regression in `task-management-frontend` Requirement 5 (Board Page — Settings, Rename, and Delete) is caught automatically.

#### Acceptance Criteria

1. WHEN this Journey runs, THE E2E Test Suite SHALL complete the AUTH Precondition as the Owner Test User, create a Test Board with a uniquely generated name, and assert that name appears on the Board Dashboard.
2. WHEN the Journey renames the Test Board to a new, uniquely generated name, THE E2E Test Suite SHALL assert the new name is reflected both on the Board page and on the Board Dashboard.
3. WHEN the Journey submits the rename control with an empty or whitespace-only name, THE E2E Test Suite SHALL assert the frontend blocks submission, shows an inline validation message, and leaves the Test Board's displayed name unchanged.
4. WHEN the Journey activates the delete control for the Test Board, THE E2E Test Suite SHALL assert a confirmation prompt naming the Test Board appears before the delete request is sent.
5. WHEN the Journey confirms deletion, THE E2E Test Suite SHALL assert the Test Board no longer appears on the Board Dashboard and that navigating directly to its previous URL no longer renders its content.
6. THE Journey SHALL create and operate only on its own Test Board, never reusing or mutating a Board created by another Journey or left over from a prior run, so it can be re-run without manual cleanup.

### Requirement 3: Owner Journey — Card Assignee Management

**User Story:** As the board owner, I want an E2E test that assigns and unassigns a card to a board member, so that a regression in `task-management-frontend` Requirement 20 (Card Assignment) is caught automatically.

#### Acceptance Criteria

1. WHEN this Journey runs, THE E2E Test Suite SHALL complete the AUTH Precondition as the Owner Test User, create a Test Board, invite the Member Test User to it, create a Column and a Card on the Test Board, and open that Card's Card Detail View.
2. WHEN the Journey selects the Member Test User in the Card's Assignee control, THE E2E Test Suite SHALL assert the Assignee control shows the Member Test User as selected and that the Card's rendering outside the Card Detail View shows the Member Test User's name or initials.
3. WHEN the Journey selects "Unassigned" in the Assignee control, THE E2E Test Suite SHALL assert the Card no longer renders an Assignee anywhere it is shown.
4. THE Journey SHALL create and operate only on its own Test Board, Column, and Card, never relying on state left over from another Journey.

### Requirement 4: Owner Journey — Board Filtering

**User Story:** As the board owner, I want an E2E test that filters a board's cards by member, due date, and label, so that a regression in `task-management-frontend` Requirement 24 (Board Filtering) is caught automatically.

#### Acceptance Criteria

1. WHEN this Journey runs, THE E2E Test Suite SHALL complete the AUTH Precondition as the Owner Test User and set up a Test Board containing, at minimum: one Card assigned to the Owner Test User, one unassigned Card, one Card with a due date in the past, and one Card carrying a Label.
2. WHEN the Journey selects "Assigned to me" in the Filter Bar's Member category, THE E2E Test Suite SHALL assert only the Card(s) assigned to the Owner Test User remain visible.
3. WHEN the Journey selects "Overdue" in the Filter Bar's Due Date category, THE E2E Test Suite SHALL assert only the Card(s) with a past due date remain visible.
4. WHEN the Journey selects the Label option matching the labeled Card, THE E2E Test Suite SHALL assert only Card(s) carrying that Label remain visible.
5. WHEN the Journey activates the "Clear filters" control, THE E2E Test Suite SHALL assert every previously hidden Card becomes visible again and the displayed Active Filter count returns to zero.
6. THE Journey SHALL create and operate only on its own Test Board, never relying on Cards left over from another Journey.

### Requirement 5: Multi-Actor Journey — Notifications

**User Story:** As the board owner, I want an E2E test that confirms I receive and can read a notification triggered by another member's action, so that a regression in `task-management-frontend` Requirement 21 (Notifications) is caught automatically.

#### Acceptance Criteria

1. WHEN this Journey runs, THE E2E Test Suite SHALL open two independent browser contexts, complete the AUTH Precondition as the Owner Test User in one and as the Member Test User in the other, and set up a Test Board both are members of with at least one Card.
2. WHEN the Member Test User's context assigns that Card to the Owner Test User (or adds a Comment on it), THE E2E Test Suite SHALL, acting in the Owner Test User's context, assert the Notification Bell's unread badge count increases.
3. WHEN the Owner Test User's context opens the Notification Panel, THE E2E Test Suite SHALL assert the triggering Notification is listed with its message text.
4. WHEN the Owner Test User's context clicks that unread Notification, THE E2E Test Suite SHALL assert it is marked read, the unread badge count decrements accordingly, and the browser navigates to the Board or Card the Notification references.
5. THE Journey SHALL keep the two Test Users' browser contexts independent throughout (two separate authenticated sessions), rather than logging one Test User out to log the other in, so neither context's Session state leaks into the other's.

### Requirement 6: Multi-Actor Journey — Card Assignment Notification

**User Story:** As the board owner, I want an E2E test that confirms a board member is notified when I assign a card to them, so that a regression in `task-management-frontend` Requirement 21 (Notifications)'s card-assignment trigger is caught automatically, independently of the comment-triggered notification covered by Requirement 5.

#### Acceptance Criteria

1. WHEN this Journey runs, THE E2E Test Suite SHALL open two independent browser contexts, complete the AUTH Precondition as the Owner Test User in one and as the Member Test User in the other, and, in the Owner Test User's context, set up a Test Board both are members of with at least one Card.
2. WHEN the Owner Test User's context assigns that Card to the Member Test User (Requirement 3), THE E2E Test Suite SHALL, acting in the Member Test User's context, assert the Notification Bell's unread badge count increases without that context reloading the page.
3. WHEN the Member Test User's context opens the Notification Panel, THE E2E Test Suite SHALL assert the triggering Notification is listed, its message identifies the Card, and its visual state is unread.
4. WHEN the Member Test User's context clicks that unread Notification, THE E2E Test Suite SHALL assert it is marked read, the unread badge count decrements accordingly, and the browser navigates to the Card the Notification references, opening its Card Detail View.
5. THE Journey SHALL keep the two Test Users' browser contexts independent throughout, consistent with Requirement 5.5, and SHALL create its own Test Board and Card rather than reusing Requirement 5's.

### Requirement 7: Owner Journey — Card Move Across Columns and Refresh Persistence

**User Story:** As the board owner, I want an E2E test that moves a card into a different column and confirms the new column survives a page refresh, so that a regression in `task-management-frontend` Requirement 10 (Card Move and Reorder) — specifically a move that only applies optimistically but never actually persists to the backend — is caught automatically.

#### Acceptance Criteria

1. WHEN this Journey runs, THE E2E Test Suite SHALL complete the AUTH Precondition as the Owner Test User, create a Test Board with at least two Columns, and create a Card in the first Column.
2. WHEN the Journey moves that Card from its source Column into the second Column, THE E2E Test Suite SHALL assert the Card renders inside the second Column and no longer inside the first Column.
3. WHEN the Journey reloads the Board page after the move, THE E2E Test Suite SHALL assert the Card still renders inside the second Column and not inside the first Column, confirming the move was persisted by the backend rather than only applied as an Optimistic Update that a refresh would silently undo.
4. IF the move request fails, THEN THE E2E Test Suite SHALL assert the Card reverts to its original Column before the refresh step runs, so the Journey does not mistake a failed move for a persistence bug.
5. THE Journey SHALL create and operate only on its own Test Board, Columns, and Card, never relying on state left over from another Journey.

### Requirement 8: Viewer Journey — Role-Based Access Control

**User Story:** As a board owner, I want an E2E test that confirms a Viewer cannot see or trigger controls meant for the Owner or Member, so that a regression in `task-management-frontend` Requirement 16 (Role-Based UI Controls) — and the per-Role rules in Requirements 5, 7, 8, 9, 10, 12, and 13 it ties together — is caught automatically.

#### Acceptance Criteria

1. WHEN this Journey runs, THE E2E Test Suite SHALL complete the AUTH Precondition as the Owner Test User, create a Test Board with a Column and a Card carrying a Label, invite the Viewer Test User to it with the `viewer` Role, then complete the AUTH Precondition as the Viewer Test User in a separate browser context.
2. WHEN the Viewer Test User's context views the Test Board page, THE E2E Test Suite SHALL assert the rename, delete, add-Column, and add-Card controls are not rendered, and that the Column and Card are not rendered as draggable.
3. WHEN the Viewer Test User's context opens the Card Detail View, THE E2E Test Suite SHALL assert the Label popover's toggle/create/delete controls, the Comment form, the Assignee control, and the Reminder control are not rendered, while the Card's existing Labels, Comments, Assignee, and Reminder Lead Time are still rendered read-only.
4. THE E2E Test Suite SHALL read `TEST_VIEWER_EMAIL` and `TEST_VIEWER_PASSWORD` from `.env.test` for the Viewer Test User, consistent with Requirement 1.5, and SHALL fail fast if either is missing.
5. THE Journey SHALL create and operate only on its own Test Board, Column, Card, and Label, never relying on state left over from another Journey.

### Requirement 9: Logout and Route Protection

**User Story:** As a logged-in user, I want an E2E test that confirms logging out clears my session and that protected pages stay out of reach without one, so that a regression in `task-management-frontend` Requirement 3 (Logout and Route Protection) is caught automatically.

#### Acceptance Criteria

1. WHEN this Journey runs, THE E2E Test Suite SHALL complete the AUTH Precondition as the Owner Test User and then navigate directly to the login page's URL, asserting the frontend redirects back to the Board Dashboard instead of rendering the login form.
2. WHEN the Journey activates the logout control, THE E2E Test Suite SHALL assert the frontend navigates to the login page and that the stored authentication token is cleared.
3. WHEN, after logging out, the Journey navigates directly to a Protected Route's URL (e.g. the Board Dashboard or a Board page), THE E2E Test Suite SHALL assert the frontend redirects to the login page without rendering that route's content.
4. THE Journey SHALL NOT rely on any Test Board or other fixture surviving between its logged-in and logged-out steps, since it tests the transition itself rather than data created during it.

### Requirement 10: Registration and First Login

**User Story:** As a new visitor, I want an E2E test that completes registration and lands me on the Board Dashboard, so that a regression in `task-management-frontend` Requirement 1 (User Registration) and Requirement 2 (User Login and Session Persistence) is caught automatically.

#### Acceptance Criteria

1. WHEN this Journey runs, THE E2E Test Suite SHALL generate a Newly Registered Test User with a unique email and a fixed test password, submit the registration form with it, and assert the frontend establishes a Session and navigates to the Board Dashboard without a separate login step.
2. WHEN the Journey submits the registration form with an empty name, a malformed email, or a password shorter than 8 characters, THE E2E Test Suite SHALL assert the frontend blocks submission and shows an inline validation message next to each invalid field.
3. WHEN the Journey reloads the Board Dashboard after registering, THE E2E Test Suite SHALL assert the Session is restored from the stored token without requiring the Newly Registered Test User to log in again, verifying Requirement 2.4 for a brand-new account rather than only a seeded one.
4. THE Journey SHALL NOT reuse a Newly Registered Test User's email across runs or across other Journeys, since the backend rejects a second registration with the same email.

### Requirement 11: Comment Add and Delete with Refresh Persistence

**User Story:** As a board member, I want an E2E test that adds and deletes a comment and confirms both survive a page refresh, so that a regression in `task-management-frontend` Requirement 13 (Comment Management) — including one where a comment change only applies optimistically — is caught automatically.

#### Acceptance Criteria

1. WHEN this Journey runs, THE E2E Test Suite SHALL complete the AUTH Precondition as the Owner Test User, create a Test Board, Column, and Card, and open that Card's Card Detail View.
2. WHEN the Journey submits a Comment with non-empty text, THE E2E Test Suite SHALL assert the Comment appears in the comment thread with the Owner Test User's name; WHEN the Journey reloads the Board page and reopens the Card Detail View, THE E2E Test Suite SHALL assert the Comment still appears, confirming it was persisted rather than only applied as an Optimistic Update.
3. WHEN the Journey deletes that Comment, THE E2E Test Suite SHALL assert a confirmation prompt appears before the delete request is sent and that the Comment is removed from the thread on confirmation; WHEN the Journey reloads the Board page and reopens the Card Detail View, THE E2E Test Suite SHALL assert the Comment does not reappear.
4. THE Journey SHALL create and operate only on its own Test Board, Column, Card, and Comment, never relying on state left over from another Journey.

### Requirement 12: Column Management (Create, Rename, Delete)

**User Story:** As a board owner, I want an E2E test that creates, renames, and deletes a column, so that a regression in `task-management-frontend` Requirement 7 (Column Management) is caught automatically.

#### Acceptance Criteria

1. WHEN this Journey runs, THE E2E Test Suite SHALL complete the AUTH Precondition as the Owner Test User, create a Test Board, and add a Column with a uniquely generated name, asserting it renders at the end of the Board's column list.
2. WHEN the Journey renames that Column to a new, uniquely generated name, THE E2E Test Suite SHALL assert the new name is reflected on the Column.
3. WHEN the Journey submits the add-Column or rename control with an empty or whitespace-only name, THE E2E Test Suite SHALL assert the frontend blocks submission and shows an inline validation message.
4. WHEN the Journey creates a Card inside the Column and then deletes the Column, THE E2E Test Suite SHALL assert a confirmation prompt warning that the Column's Cards will also be deleted appears before the delete request is sent, and that both the Column and its Card are gone after confirming.
5. THE Journey SHALL create and operate only on its own Test Board and Column, never relying on state left over from another Journey.

### Requirement 13: Label Management and Assignment

**User Story:** As a board member, I want an E2E test that creates a label, assigns it to a card, and removes it, so that a regression in `task-management-frontend` Requirement 12 (Label Management and Assignment) is caught automatically.

#### Acceptance Criteria

1. WHEN this Journey runs, THE E2E Test Suite SHALL complete the AUTH Precondition as the Owner Test User, create a Test Board, Column, and Card, and create a Label with a uniquely generated name and a color from the Board's predefined set.
2. WHEN the Journey toggles that Label on in the Card Detail View, THE E2E Test Suite SHALL assert the Label appears on the Card in both the Card Detail View and the Column's Card list.
3. WHEN the Journey toggles that Label off, THE E2E Test Suite SHALL assert it no longer appears on the Card in either location.
4. WHEN the Journey deletes the Label, THE E2E Test Suite SHALL assert a confirmation prompt appears before the delete request is sent, and that the Label is gone from the Board's available Label list and from any Card that displayed it.
5. THE Journey SHALL create and operate only on its own Test Board, Column, Card, and Label, never relying on state left over from another Journey.

### Requirement 14: Board Membership Management

**User Story:** As a board owner, I want an E2E test that invites a member, changes their role, and removes them, so that a regression in `task-management-frontend` Requirement 6 (Board Membership Management) is caught automatically.

#### Acceptance Criteria

1. WHEN this Journey runs, THE E2E Test Suite SHALL complete the AUTH Precondition as the Owner Test User, create a Test Board, and invite the Member Test User with the `member` Role, asserting the Member Test User appears in the rendered member list with that Role.
2. WHEN the Journey submits an invitation for an email with no matching registered account, THE E2E Test Suite SHALL assert the frontend shows an inline not-found error on the invitation form rather than adding anyone to the member list.
3. WHEN the Journey changes the Member Test User's Role to `viewer`, THE E2E Test Suite SHALL assert the updated Role is reflected in the member list.
4. WHEN the Journey removes the Member Test User, THE E2E Test Suite SHALL assert a confirmation prompt naming them appears before the removal request is sent, and that they no longer appear in the member list on confirmation.
5. WHEN the Journey attempts to change the Role of, or remove, the Test Board's sole remaining owner (the Owner Test User itself), THE E2E Test Suite SHALL assert the frontend surfaces the backend's conflict error as a Toast and leaves the member list unchanged.
6. THE Journey SHALL create and operate only on its own Test Board, never relying on membership state left over from another Journey.

### Requirement 15: Global Search

**User Story:** As a logged-in user, I want an E2E test that searches across my boards, cards, and comments, so that a regression in `task-management-frontend` Requirement 23 (Global Search) is caught automatically.

#### Acceptance Criteria

1. WHEN this Journey runs, THE E2E Test Suite SHALL complete the AUTH Precondition as the Owner Test User and create a Test Board containing a Column, a Card with a uniquely generated title, and a Comment with uniquely generated text on that Card.
2. WHEN the Journey submits the Card's unique title in the Search Bar, THE E2E Test Suite SHALL assert the Search Results include that Card, showing its Column's and Board's names.
3. WHEN the Journey submits the Comment's unique text in the Search Bar, THE E2E Test Suite SHALL assert the Search Results include that Comment, and that selecting it navigates to the Card's Board and opens the Card Detail View.
4. WHEN the Journey submits a query matching nothing, THE E2E Test Suite SHALL assert the frontend renders an explicit "no results" message rather than an empty panel.
5. THE Journey SHALL create and operate only on its own Test Board, Card, and Comment, so its search queries cannot incidentally match another Journey's data.

### Requirement 16: Attachment Management

**User Story:** As a board member, I want an E2E test that uploads and deletes a file attachment on a card, so that a regression in `task-management-frontend` Requirement 14 (Attachment Management) is caught automatically.

#### Acceptance Criteria

1. WHEN this Journey runs, THE E2E Test Suite SHALL complete the AUTH Precondition as the Owner Test User, create a Test Board, Column, and Card, and open that Card's Card Detail View.
2. WHEN the Journey uploads a Test File under 10 MB, THE E2E Test Suite SHALL assert an upload-progress indicator appears while the request is in flight and that the Attachment appears in the rendered list, showing its filename and uploader, once it completes.
3. WHEN the Journey attempts to upload a file larger than 10 MB, THE E2E Test Suite SHALL assert the frontend blocks the upload and shows an inline error describing the size limit, without adding an Attachment to the list.
4. WHEN the Journey deletes the uploaded Attachment, THE E2E Test Suite SHALL assert a confirmation prompt appears before the delete request is sent, and that the Attachment is gone from the list on confirmation.
5. THE Journey SHALL create and operate only on its own Test Board, Column, Card, and Attachment, never relying on state left over from another Journey.

### Requirement 17: User Profile Page and My Tasks Page

**User Story:** As a logged-in user, I want an E2E test that updates my profile and sees my assigned cards listed on a dedicated page, so that a regression in `task-management-frontend` Requirement 26 (User Profile Page) or Requirement 27 (My Tasks Page) is caught automatically.

#### Acceptance Criteria

1. WHEN this Journey runs, THE E2E Test Suite SHALL complete the AUTH Precondition as the Owner Test User and navigate to `/profile`, asserting the form is pre-populated with the Owner Test User's current name and email.
2. WHEN the Journey submits the profile form with a new, uniquely generated name, THE E2E Test Suite SHALL assert a confirmation Toast appears and the new name is reflected wherever the Session's User name is displayed; the Journey SHALL restore the Owner Test User's original name before finishing, so later runs are unaffected.
3. WHEN the Journey creates a Test Board and Card and assigns that Card to the Owner Test User (Requirement 3), then navigates to `/my-tasks`, THE E2E Test Suite SHALL assert the Card appears grouped under its Test Board's name, showing its title and due date (if any).
4. WHEN the Journey selects that Card on `/my-tasks`, THE E2E Test Suite SHALL assert the frontend navigates to the Card's Board and opens its Card Detail View.
5. THE Journey SHALL create and operate only on its own Test Board and Card for its My Tasks assertions, and SHALL leave the Owner Test User's profile fields unchanged by the end of the run (per Criterion 2).

### Requirement 18: Test Execution and Isolation

**User Story:** As a developer running this suite locally or in CI, I want every Journey to be independently runnable and easy to diagnose on failure, so that the suite stays trustworthy as it grows.

#### Acceptance Criteria

1. THE E2E Test Suite SHALL read the frontend's base URL and the backend's API base URL from environment variables, defaulting to the project's local dev server addresses, rather than hardcoding either.
2. EVERY Journey SHALL create its own uniquely named fixtures (Test Boards, and any Columns/Cards/Labels it needs) rather than asserting against, or depending on, the full list of Boards or Cards visible to a Test User, so unrelated data from other Journeys or prior runs does not cause a false failure.
3. WHEN a Journey's test fails, THE E2E Test Suite SHALL capture a screenshot and a Trace for that failure, so it can be diagnosed without re-running it.
4. THE E2E Test Suite SHALL run headless by default and SHALL support running headed, and in Playwright's debug/step mode, via a documented local command.
