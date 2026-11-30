# Requirements Document

## Introduction

This document defines the requirements for the backend API of a Kanban-style task management application. The backend exposes a REST API that allows users to register and authenticate, create and manage boards, organize work into ordered columns and cards, collaborate through board membership roles, and enrich cards with labels, comments, and attachments. These requirements describe observable API behavior; implementation details (frameworks, schema layout, file structure) are defined separately in the approved backend architecture guidelines.

## Glossary

- **User**: An individual with a registered account identified by a unique email address.
- **Board**: A top-level container of work, owned and shared through membership.
- **BoardMembership**: The association between a User and a Board, carrying a Role.
- **Role**: The permission level of a BoardMembership, one of `owner`, `member`, or `viewer`.
- **Column**: An ordered container of Cards belonging to exactly one Board.
- **Card**: An ordered unit of work belonging to exactly one Column, optionally associated with Labels, Comments, and Attachments.
- **Label**: A named, colored tag defined on a Board and assignable to any Card on that Board.
- **Comment**: A timestamped, authored text entry attached to a Card.
- **Attachment**: A file reference attached to a Card.
- **Position**: The relative order value of a Column within a Board, or a Card within a Column.
- **Column_Entered_At**: The timestamp recorded on a Card marking when it most recently entered its current Column; set to the creation timestamp when the Card is created and updated whenever the Card moves to a different Column.
- **Stale**: The status of a Card for which 120 or more hours (5 or more full days) have elapsed since its Column_Entered_At timestamp.
- **Auth_Service**: The backend component responsible for user registration, login, and token issuance/validation.
- **Board_Service**: The backend component responsible for Board CRUD operations.
- **Membership_Service**: The backend component responsible for BoardMembership invitations, role changes, and removal.
- **Column_Service**: The backend component responsible for Column CRUD and reordering operations.
- **Card_Service**: The backend component responsible for Card CRUD and move/reorder operations.
- **Label_Service**: The backend component responsible for Label CRUD and Card-Label assignment.
- **Comment_Service**: The backend component responsible for Comment CRUD operations on a Card.
- **Attachment_Service**: The backend component responsible for Attachment CRUD operations on a Card.
- **API**: The complete set of backend HTTP endpoints described by this document.
- **OpenAPI_Document**: The machine-readable specification describing the API's endpoints, generated from the Marshmallow schemas defined for each blueprint.
- **Swagger_UI**: The browsable web page that renders the OpenAPI_Document for interactive exploration of the API.
- **Assignee**: The single User, drawn from a Card's Board membership, currently responsible for that Card; a Card has at most one Assignee at a time, or none.
- **Notification**: A persisted, per-User record generated when an event relevant to that User occurs (a Comment added to a Card they are involved with, a Card assigned to them, a Board invitation, a Card of theirs becoming due or Stale, or a Card of theirs reaching its configured Reminder_Lead_Time before its due date), carrying a human-readable message captured at creation time and a read/unread state.
- **Notification_Service**: The backend component responsible for generating Notifications from other services' events, and for listing, counting, and marking a User's own Notifications as read.
- **Search_Service**: The backend component responsible for searching Boards, Columns, Cards, and Comments on behalf of a requesting User, restricted to Boards on which that User holds a BoardMembership, and returning each match together with the identifiers and names/titles of its containing Column, Board, and (for a Comment) Card.
- **Reminder_Lead_Time**: An optional, User-chosen number of whole days (1-90) before a Card's due date at which the Card_Service should surface a due-date reminder Notification to that Card's Assignee; unset by default, and automatically cleared whenever the Card's due date is cleared or removed.
- **Analytics_Service**: The backend component responsible for computing and returning a Board's analytics (per-Column Card counts, Cards completed This_Week, and per-Member activity) and for setting or clearing a Board's Done_Column.
- **Done_Column**: A Column, designated by a User with the `owner` or `member` Role, that represents completed work on its Board; a Board has at most one Done_Column at a time, or none.
- **This_Week**: The rolling period consisting of the 168 hours (7 x 24 hours) immediately preceding the current time, used uniformly by every "this week" statistic the Analytics_Service returns.

## Requirements

### Requirement 1: User Registration

**User Story:** As a new user, I want to register an account with my email and password, so that I can access the task management application.

#### Acceptance Criteria

1. WHEN a registration request is submitted with a unique email (1 to 254 characters, valid email format), a password (8 to 128 characters), and a name (1 to 100 characters), THE Auth_Service SHALL create a new User and return the created User's identifier, email, and name.
2. IF a registration request is submitted with an email that matches an existing User's email using a case-insensitive comparison, THEN THE Auth_Service SHALL reject the request with a conflict error and SHALL NOT create a duplicate User.
3. IF a registration request is submitted with a missing email, an email that does not match a valid email format, an email longer than 254 characters, a missing password, a password shorter than 8 characters or longer than 128 characters, a missing name, an empty name, or a name longer than 100 characters, THEN THE Auth_Service SHALL reject the request with a validation error identifying each invalid field.
4. THE Auth_Service SHALL persist each User's password only in a hashed form and SHALL NOT return the password or its hash in any response.

### Requirement 2: User Authentication

**User Story:** As a registered user, I want to log in with my email and password, so that I can obtain access to my boards.

#### Acceptance Criteria

1. WHEN a login request is submitted with an email and password matching an existing User's credentials, THE Auth_Service SHALL return an authentication token together with the User's identifier, email, and name.
2. THE Auth_Service SHALL issue authentication tokens with a validity period of 24 hours (86400 seconds) from the time of issuance, after which THE Auth_Service SHALL treat the token as expired.
3. IF a login request is submitted with a missing email, a missing password, or an email that does not match a valid email format, THEN THE Auth_Service SHALL reject the request with a validation error identifying each invalid field.
4. IF a login request is submitted with a well-formed email and a non-empty password, where the email does not match any existing User or the password does not match the stored credentials for that email, THEN THE Auth_Service SHALL reject the request with an authentication error without indicating which of the two was incorrect.
5. WHERE an endpoint is not `POST /api/auth/register` or `POST /api/auth/login`, THE API SHALL require a valid authentication token before executing the request.
6. IF a request to a protected endpoint is made without an authentication token, with a malformed token, or with an expired token, THEN THE API SHALL reject the request with an authentication-required error and SHALL NOT execute the underlying operation.

### Requirement 3: Board Management

**User Story:** As a user, I want to create, view, update, and delete boards, so that I can organize my work into separate projects.

#### Acceptance Criteria

1. WHEN an authenticated User submits a request to create a Board with a name of 1 to 100 characters, THE Board_Service SHALL create the Board, SHALL create a BoardMembership for the requesting User with the `owner` Role, and SHALL return the created Board.
2. WHEN an authenticated User requests the list of Boards, THE Board_Service SHALL return every Board for which the User has a BoardMembership, including an empty list when the User has no BoardMembership.
3. WHEN an authenticated User with any Role on a Board requests that Board's details, THE Board_Service SHALL return the Board together with its Columns ordered by Position and each Column's Cards ordered by Position.
4. IF a User without a BoardMembership on a Board requests that Board's details, update, or deletion, THEN THE Board_Service SHALL reject the request with a forbidden error.
5. WHEN a User with the `owner` Role submits a request to update a Board's name to a value of 1 to 100 characters, THE Board_Service SHALL update the Board and return the updated Board.
6. IF a User with the `member` or `viewer` Role submits a request to update or delete a Board, THEN THE Board_Service SHALL reject the request with a forbidden error.
7. WHEN a User with the `owner` Role submits a request to delete a Board, THE Board_Service SHALL delete the Board together with its Columns, Cards, Labels, Comments, Attachments, and BoardMemberships.
8. IF a request references a Board identifier that does not exist, THEN THE Board_Service SHALL reject the request with a not-found error.
9. IF a request to create or update a Board specifies a name that is missing, empty, consists only of whitespace, or exceeds 100 characters, THEN THE Board_Service SHALL reject the request with a validation error identifying the invalid field.
10. WHEN a User with any Role on a Board requests that Board's details (Criterion 3), THE Board_Service SHALL additionally include, on each nested Card, that Card's `due_date` and `assignee_id`, consistent with Requirement 7.4's and Requirement 16.3's Card-detail fields, so that a client can filter or render due-date and Assignee information directly from the Board's own response without a per-Card request.

### Requirement 4: Board Membership Management

**User Story:** As a board owner, I want to invite other users to my board and manage their roles, so that I can control who can view and edit my board's work.

#### Acceptance Criteria

1. WHEN a User with the `owner` Role submits a request to invite another registered User by email with a specified Role of `member` or `viewer`, THE Membership_Service SHALL create a BoardMembership for the invited User with the specified Role.
2. IF a User with the `owner` Role submits an invitation for an email that already has a BoardMembership on that Board, THEN THE Membership_Service SHALL reject the request with a conflict error.
3. IF a User with the `owner` Role submits an invitation for an email that does not match any registered User account, THEN THE Membership_Service SHALL reject the request with a not-found error.
4. IF a User with the `member` or `viewer` Role submits a request to invite another User, change another member's Role, or remove another member's BoardMembership, THEN THE Membership_Service SHALL reject the request with a forbidden error.
5. IF an invitation request or a Role-change request specifies a Role other than `member` or `viewer`, THEN THE Membership_Service SHALL reject the request with a validation error.
6. WHEN a User with the `owner` Role submits a request to change another member's Role to `member` or `viewer`, THE Membership_Service SHALL update the target BoardMembership's Role.
7. IF a User with the `owner` Role submits a request to change the Role of, or remove, a User who does not have a BoardMembership on that Board, THEN THE Membership_Service SHALL reject the request with a not-found error.
8. WHEN a User with the `owner` Role submits a request to remove another member's BoardMembership, THE Membership_Service SHALL delete the target BoardMembership.
9. IF a request would change the Role of, or remove, the sole remaining `owner` BoardMembership on a Board, THEN THE Membership_Service SHALL reject the request with a conflict error.
10. WHEN a User with any Role on a Board requests that Board's member list, THE Membership_Service SHALL return every BoardMembership's User identifier, name, email, and Role.
11. IF a User who does not have a BoardMembership on a Board requests that Board's member list, THEN THE Membership_Service SHALL reject the request with a forbidden error.

### Requirement 5: Column Management

**User Story:** As a board member, I want to create, view, rename, and delete columns on a board, so that I can define the workflow stages for my work.

#### Acceptance Criteria

1. WHEN a User with the `owner` or `member` Role submits a request to create a Column on a Board with a name from 1 to 255 characters, THE Column_Service SHALL create the Column, SHALL assign it a Position after the Board's existing Columns, and SHALL return the created Column.
2. WHEN a User with the `owner` or `member` Role submits a request to rename a Column with a name from 1 to 255 characters, THE Column_Service SHALL update the Column's name and return the updated Column.
3. WHEN a User with the `owner` or `member` Role submits a request to delete a Column, THE Column_Service SHALL delete the Column together with its Cards, and each deleted Card's Comments, Attachments, and Label associations.
4. IF a User with the `viewer` Role submits a request to create, rename, or delete a Column, THEN THE Column_Service SHALL reject the request with a forbidden error.
5. IF a request references a Column identifier that does not belong to the Board specified in the request path, THEN THE Column_Service SHALL reject the request with a not-found error.
6. IF a request to create or rename a Column specifies a name that is missing, empty, consists only of whitespace, or exceeds 255 characters, THEN THE Column_Service SHALL reject the request with a validation error and SHALL NOT create or modify the Column.

### Requirement 6: Column Reordering

**User Story:** As a board member, I want to reorder columns on a board, so that I can arrange workflow stages in the sequence that fits my process.

#### Acceptance Criteria

1. WHEN a User with the `owner` or `member` Role submits a request to move a Column to a target Position within its Board, THE Column_Service SHALL validate that the target Position is an integer from 0 to one less than the number of Columns currently on the Board, inclusive, and SHALL update the Column's Position so that the moved Column occupies that target Position, with the relative order of the Board's remaining Columns preserved except for the shift caused by the move.
2. WHEN a Column's Position is updated, THE Column_Service SHALL persist the Position change for the moved Column and every other Column on the Board whose relative order is affected, within a single atomic transaction.
3. IF a reorder request specifies a target Position that no longer corresponds to a valid insertion point because another User's concurrent reorder has changed the Board's Column order, THEN THE Column_Service SHALL reject the request with a conflict error and SHALL NOT apply a partial reorder.
4. IF a User with the `viewer` Role submits a request to reorder Columns, THEN THE Column_Service SHALL reject the request with a forbidden error.
5. IF a reorder request specifies a target Position that is missing, is not an integer, or falls outside the range of 0 to one less than the number of Columns currently on the Board, THEN THE Column_Service SHALL reject the request with a validation error and SHALL NOT update any Column's Position.

### Requirement 7: Card Management

**User Story:** As a board member, I want to create, view, update, and delete cards within a column, so that I can track individual units of work.

#### Acceptance Criteria

1. WHEN a User with the `owner` or `member` Role submits a request to create a Card in a Column with a title of 1 to 255 characters, THE Card_Service SHALL create the Card, SHALL assign it a Position after the Column's existing Cards, and SHALL return the created Card.
2. IF a creation or update request includes a title that is missing, empty, or exceeds 255 characters, a description that exceeds 10,000 characters, or a due date that is not in ISO 8601 date format, THEN THE Card_Service SHALL reject the request with a validation error identifying each invalid field, and SHALL NOT create or update the Card.
3. WHEN a User with the `owner` or `member` Role submits a request to update a Card's title, description, or due date, THE Card_Service SHALL update the Card and return the updated Card.
4. WHEN a User with any Role on a Board requests a Card's details, THE Card_Service SHALL return the Card together with its assigned Label identifiers and comment count.
5. WHEN a User with the `owner` or `member` Role submits a request to delete a Card, THE Card_Service SHALL delete the Card together with its Comments and Attachments.
6. IF a User with the `viewer` Role submits a request to create, update, or delete a Card, THEN THE Card_Service SHALL reject the request with a forbidden error.
7. IF a request references a Card identifier that does not belong to the Column or Board specified in the request path, THEN THE Card_Service SHALL reject the request with a not-found error.
8. IF a request to create a Card references a Column identifier that does not exist or does not belong to the Board specified in the request path, THEN THE Card_Service SHALL reject the request with a not-found error.

### Requirement 8: Card Move and Reorder

**User Story:** As a board member, I want to move cards within a column or to a different column, so that I can reflect progress on my work.

#### Acceptance Criteria

1. WHEN a User with the `owner` or `member` Role submits a request to move a Card to a target Column and target Position, THE Card_Service SHALL validate that the target Column belongs to the same Board as the Card's current Column and that the target Position is an integer between 0 and the number of Cards currently in the target Column inclusive, and SHALL update the Card's Column and Position accordingly, returning the moved Card with its updated Column and Position.
2. WHEN a Card is moved, THE Card_Service SHALL persist the Position change for the moved Card and every other Card in the source and target Columns whose relative order is affected, within a single atomic transaction.
3. IF a move request specifies a target Column that does not belong to the same Board as the Card, THEN THE Card_Service SHALL reject the request with a validation error.
4. IF a move request specifies a target Column identifier that does not exist, THEN THE Card_Service SHALL reject the request with a not-found error.
5. IF a move request specifies a target Position less than 0 or greater than the number of Cards currently in the target Column, THEN THE Card_Service SHALL reject the request with a validation error.
6. IF a move request specifies a target Position that no longer corresponds to a valid insertion point because another User's concurrent move has changed the target Column's Card order, THEN THE Card_Service SHALL reject the request with a conflict error and SHALL NOT apply a partial move.
7. IF a User with the `viewer` Role submits a request to move a Card, THEN THE Card_Service SHALL reject the request with a forbidden error.

### Requirement 9: Label Management and Assignment

**User Story:** As a board member, I want to define labels on a board and assign them to cards, so that I can categorize and filter work visually.

#### Acceptance Criteria

1. WHEN a User with the `owner` or `member` Role submits a request to create a Label on a Board with a name of 1 to 50 characters and a color selected from the Board's predefined set of allowed color values, THE Label_Service SHALL create the Label.
2. IF a request to create a Label specifies a name that is empty or exceeds 50 characters, or specifies a color that is not one of the Board's predefined set of allowed color values, THEN THE Label_Service SHALL reject the request with a validation error and SHALL NOT create the Label.
3. WHEN a User with the `owner` or `member` Role submits a request to delete a Label, THE Label_Service SHALL delete the Label and SHALL remove its assignment from every Card that referenced it.
4. WHEN a User with the `owner` or `member` Role submits a request to assign a Label to a Card, THE Label_Service SHALL validate that the Label belongs to the same Board as the Card, SHALL create the association if it does not already exist, and SHALL leave an existing association between that Label and Card unchanged without error.
5. IF a request attempts to assign a Label to a Card on a different Board than the Label, THEN THE Label_Service SHALL reject the request with a validation error.
6. WHEN a User with the `owner` or `member` Role submits a request to remove an existing Label-Card association, THE Label_Service SHALL delete the association without deleting the Label itself.
7. IF a request attempts to remove a Label from a Card for which no such association exists, THEN THE Label_Service SHALL reject the request with a not-found error.
8. IF a User with the `viewer` Role submits a request to create, rename, delete, assign, or remove a Label, THEN THE Label_Service SHALL reject the request with a forbidden error.
9. IF a request references a Label identifier that does not belong to the Board specified in the request path, THEN THE Label_Service SHALL reject the request with a not-found error.
10. WHEN a User with any Role on a Board requests that Board's Label list, THE Label_Service SHALL return every Label defined on that Board, including an empty list when the Board has no Labels.
11. WHEN a User with the `owner` or `member` Role submits a request to rename and/or recolor an existing Label with a name of 1 to 50 characters and a color selected from the Board's predefined set of allowed color values, THE Label_Service SHALL update the Label and return it.
12. IF a request to rename or recolor a Label specifies a name that is empty or exceeds 50 characters, or a color that is not one of the Board's predefined set of allowed color values, THEN THE Label_Service SHALL reject the request with a validation error and SHALL NOT modify the Label.

### Requirement 10: Comment Management

**User Story:** As a board member, I want to add, view, edit, and delete comments on a card, so that I can discuss work with my collaborators.

#### Acceptance Criteria

1. WHEN a User with the `owner` or `member` Role submits a request to add a Comment to a Card with text that is non-empty, non-whitespace-only, and no more than 2000 characters, THE Comment_Service SHALL create the Comment, SHALL associate it with the submitting User as its author, and SHALL record its creation timestamp.
2. WHEN a User with any Role on a Board requests a Card's Comments, THE Comment_Service SHALL return the Comments ordered by creation timestamp in ascending order (oldest first), together with each Comment's author identifier, author name, and creation timestamp.
3. WHEN a User who authored a Comment submits a request to delete it, THE Comment_Service SHALL delete the Comment.
4. IF a User who did not author a Comment, and does not hold the `owner` Role on the Board, submits a request to delete it, THEN THE Comment_Service SHALL reject the request with a forbidden error.
5. IF a request to add or edit a Comment contains text that is empty, whitespace-only, or exceeds 2000 characters, THEN THE Comment_Service SHALL reject the request with a validation error.
6. IF a User with the `viewer` Role submits a request to add, edit, or delete a Comment, THEN THE Comment_Service SHALL reject the request with a forbidden error.
7. IF a request references a Comment identifier that does not belong to the Card specified in the request path, THEN THE Comment_Service SHALL reject the request with a not-found error.
8. WHEN a User who authored a Comment submits a request to edit its text with a new value that is non-empty, non-whitespace-only, and no more than 2000 characters, THE Comment_Service SHALL update the Comment's text and SHALL record an updated timestamp.
9. IF a User who did not author a Comment submits a request to edit it, THEN THE Comment_Service SHALL reject the request with a forbidden error, regardless of whether that User holds the `owner` Role on the Board — unlike deletion (R10.4), editing is author-only with no owner override.

### Requirement 11: Attachment Management

**User Story:** As a board member, I want to attach files to a card and remove them, so that I can share supporting material relevant to the work.

#### Acceptance Criteria

1. WHEN a User with the `owner` or `member` Role submits a request to add an Attachment to a Card with a file of at most 10 MB and a filename of at most 255 characters, THE Attachment_Service SHALL store a reference to the uploaded file, SHALL associate it with the Card, and SHALL record the uploading User and upload timestamp.
2. WHEN a User with any Role on a Board requests a Card's Attachments, THE Attachment_Service SHALL return the Attachments ordered by upload timestamp, together with each Attachment's filename, uploader, and upload timestamp.
3. WHEN a User with the `owner` or `member` Role submits a request to delete an Attachment, THE Attachment_Service SHALL delete the Attachment and its stored file reference.
4. IF a User with the `viewer` Role submits a request to add or delete an Attachment, THEN THE Attachment_Service SHALL reject the request with a forbidden error.
5. IF a request references an Attachment identifier that does not belong to the Card specified in the request path, THEN THE Attachment_Service SHALL reject the request with a not-found error.
6. IF a request to add an Attachment contains no file, a file exceeding 10 MB, or a filename exceeding 255 characters, THEN THE Attachment_Service SHALL reject the request with a validation error and SHALL NOT create the Attachment.

### Requirement 12: Cross-Resource Authorization Consistency

**User Story:** As a board owner, I want every operation on my board's columns, cards, labels, comments, and attachments to be checked against the board's membership, so that users without access cannot read or modify my board's content through any resource.

#### Acceptance Criteria

1. WHEN a request operates on a Column, Card, Label, Comment, or Attachment, THE API SHALL derive the owning Board by following the resource's parent-child relationship as defined in the Glossary (a Column's or Label's own Board; a Card's Column's Board; a Comment's or Attachment's Card's Column's Board).
2. IF the identifier of a Column, Card, Label, Comment, or Attachment referenced in the request does not correspond to an existing resource, or does not belong to the parent resource or Board identifier specified elsewhere in the request path, THEN THE API SHALL reject the request with a not-found error without checking the requesting User's BoardMembership.
3. WHEN the owning Board is derived for a Column, Card, Label, Comment, or Attachment request, THE API SHALL check the requesting User's BoardMembership and Role against that derived Board before executing the requested operation.
4. IF the requesting User has no BoardMembership on the derived Board, THEN THE API SHALL reject the request with a forbidden error, regardless of any Board identifier supplied elsewhere in the request.

### Requirement 13: Card Staleness Indicator

**User Story:** As a board member, I want cards that have remained in the same column for an extended period to be flagged as stale, so that I can quickly identify work that may be stuck or forgotten.

#### Acceptance Criteria

1. WHEN a Card is created, THE Card_Service SHALL set the Card's Column_Entered_At timestamp to the creation timestamp.
2. WHEN a Card is moved to a Column different from its current Column, THE Card_Service SHALL update the Card's Column_Entered_At timestamp to the time the move is applied.
3. WHEN a Card is reordered to a different Position within its current Column, THE Card_Service SHALL preserve the Card's existing Column_Entered_At timestamp unchanged.
4. WHILE 120 or more hours (5 or more full days) have elapsed since a Card's Column_Entered_At timestamp, THE Card_Service SHALL set the Card's `is_stale` field to `true`.
5. WHEN a User with any Role on a Board requests a Card's details or a Column's list of Cards, THE Card_Service SHALL include in each returned Card an `is_stale` boolean field equal to `true` when 120 or more hours have elapsed since the Card's Column_Entered_At timestamp and `false` otherwise, and a `days_in_column` numeric field equal to the number of hours elapsed between the Card's Column_Entered_At timestamp and the current time at the moment of the request, divided by 24 and rounded down to 2 decimal places, with a minimum value of 0.
6. THE Card_Service SHALL compute each returned Card's `is_stale` and `days_in_column` fields synchronously at the time of the read request.
7. IF a request to create or update a Card includes a value for Column_Entered_At, `is_stale`, or `days_in_column`, THEN THE Card_Service SHALL ignore the supplied value and SHALL derive these fields solely from the Card's own Column_Entered_At timestamp.

### Requirement 14: API Documentation

**User Story:** As a developer integrating with the API, I want a machine-readable OpenAPI specification and a browsable interface for the API, so that I can discover available endpoints, their parameters, and response formats without reading the source code.

#### Acceptance Criteria

1. WHEN a GET request is submitted to `/api/openapi.json`, THE API SHALL return an OpenAPI_Document that conforms to the OpenAPI Specification format, in JSON format, describing every endpoint exposed by the Auth_Service, Board_Service, Membership_Service, Column_Service, Card_Service, Label_Service, Comment_Service, Attachment_Service, Notification_Service, Search_Service, and Analytics_Service.
2. WHEN a GET request is submitted to `/api/docs`, THE API SHALL return a Swagger_UI page that renders the OpenAPI_Document.
3. THE OpenAPI_Document SHALL describe, for each endpoint, the endpoint's path parameters, query parameters, request body schema, response schema, and the full set of HTTP status codes the endpoint may return, including one status code for the endpoint's success outcome and one status code for each error category (validation, authentication-required, forbidden, not-found, conflict) that applies to that endpoint as defined elsewhere in this document.
4. THE OpenAPI_Document SHALL derive each endpoint's request body schema and response schema from the Marshmallow schema defined for that endpoint, so that the OpenAPI_Document reflects the actual request and response fields accepted and returned by the API.
5. WHERE a request targets `GET /api/openapi.json` or `GET /api/docs`, THE API SHALL execute the request and return the requested document or page regardless of whether an authentication token is present, missing, malformed, or expired.
6. THE OpenAPI_Document SHALL define a security scheme describing the token-based authentication used by the API, enabling the Swagger_UI page to submit authenticated requests to protected endpoints.

### Requirement 15: Password Change

**User Story:** As a registered User, I want to change my password while logged in, so that I can keep my account secure without losing access to it.

#### Acceptance Criteria

1. WHEN an authenticated User submits a password change request with their correct current password and a new password (8 to 128 characters), THE Auth_Service SHALL update the User's stored password to the new password and SHALL return the User's identifier, email, and name.
2. IF a password change request is submitted with a current password that does not match the authenticated User's stored password, THEN THE Auth_Service SHALL reject the request with an authentication error and SHALL NOT modify the User's stored password.
3. IF a password change request is submitted with a missing current password, a missing new password, or a new password shorter than 8 characters or longer than 128 characters, THEN THE Auth_Service SHALL reject the request with a validation error identifying each invalid field, and SHALL NOT modify the User's stored password.
4. THE Auth_Service SHALL require a valid authentication token to change a password, per Requirement 2.5 and 2.6.
5. THE Auth_Service SHALL persist a changed password only in a hashed form and SHALL NOT return the password or its hash in any response.

### Requirement 16: Card Assignment

**User Story:** As a board member, I want to assign a card to a specific board member, so that it's clear who is responsible for that work.

#### Acceptance Criteria

1. WHEN a User with the `owner` or `member` Role submits a request to assign a Card to a User who holds a BoardMembership (any Role) on that Card's Board, THE Card_Service SHALL set the Card's Assignee to that User and return the updated Card.
2. WHEN a User with the `owner` or `member` Role submits a request to clear a Card's Assignee, THE Card_Service SHALL set the Card's Assignee to none and return the updated Card.
3. WHEN a User with any Role on a Board requests a Card's details or a Column's list of Cards, THE Card_Service SHALL include the Card's Assignee identifier, or `null` when unassigned, in the returned Card.
4. IF a request to assign a Card specifies a User who does not hold a BoardMembership on that Card's Board, THEN THE Card_Service SHALL reject the request with a validation error and SHALL NOT change the Card's Assignee.
5. IF a User with the `viewer` Role submits a request to assign or clear a Card's Assignee, THEN THE Card_Service SHALL reject the request with a forbidden error.
6. WHEN a User's BoardMembership on a Board is removed (Requirement 4.8), THE Card_Service SHALL clear that User as Assignee from every Card on that Board that was assigned to them.
7. A Card SHALL have at most one Assignee at a time; assigning a new User to an already-assigned Card SHALL replace the previous Assignee rather than add an additional one.

### Requirement 17: Notifications

**User Story:** As a board member, I want to be notified when a comment is added to a card I'm involved with, when a card is assigned to me, when I'm invited to a board, or when a card I'm responsible for is due or stale, so that I don't have to keep re-checking every board for updates.

#### Acceptance Criteria

1. WHEN a Comment is added to a Card (Requirement 10.1), THE Notification_Service SHALL create a Notification for every User who is that Card's Assignee or has authored an earlier Comment on that Card, excluding the Comment's own author.
2. WHEN a Card's Assignee is set to a User other than the User who made the assignment (Requirement 16.1), THE Notification_Service SHALL create a Notification for the newly assigned User.
3. WHEN a BoardMembership is created by an invitation (Requirement 4.1), THE Notification_Service SHALL create a Notification for the invited User.
4. WHILE a Card has an Assignee and that Card's `due_date` is today's date or earlier, THE Notification_Service SHALL create, at most once per calendar day for that Card, a Notification for the Card's Assignee.
5. WHILE a Card has an Assignee and that Card is Stale (Requirement 13.4), THE Notification_Service SHALL create, at most once per calendar day for that Card, a Notification for the Card's Assignee.
6. Each Notification created under Criteria 1-5 SHALL carry a human-readable message describing the event, generated and persisted at the time the Notification is created, together with the identifiers of the Board and, when applicable, the Card it refers to.
7. WHEN a User with an active Session requests their Notification list, THE Notification_Service SHALL return only that requesting User's own Notifications, ordered by creation timestamp descending, each with its message, type, read state, and referenced Board/Card identifiers.
8. WHEN a User with an active Session requests their unread Notification count, THE Notification_Service SHALL return the number of that User's own Notifications whose read state is unread.
9. WHEN a User with an active Session submits a request to mark one of their own Notifications, or all of their own Notifications, as read, THE Notification_Service SHALL update the read state of the targeted Notification(s) accordingly.
10. IF a request to mark a Notification as read references a Notification that does not exist or does not belong to the requesting User, THEN THE Notification_Service SHALL reject the request with a not-found error.
11. IF the Board, Card, or Comment a Notification refers to is later deleted, THEN THE Notification_Service SHALL continue to return that Notification with its originally persisted message, rather than removing it or returning an error.
12. WHEN a User with an active Session requests their Notification list with optional `page` and `per_page` query parameters, THE Notification_Service SHALL return that page of the requesting User's own Notifications, ordered as in Criterion 7, together with pagination metadata (`page`, `per_page`, `total`, `total_pages`), defaulting to `page=1` and `per_page=20` when either parameter is omitted.
13. IF a request's `page` or `per_page` query parameter is present but is not a positive integer, or if `per_page` exceeds 100, THEN THE Notification_Service SHALL reject the request with a validation error.

### Requirement 18: Global Search

**User Story:** As a board member, I want to search across my boards' columns, cards, and comments by keyword, so that I can quickly locate a specific piece of work without browsing through every board and column by hand.

#### Acceptance Criteria

1. WHEN an authenticated User submits a search request with a query string from 1 to 100 characters after trimming leading and trailing whitespace, THE Search_Service SHALL return every Board, Column, Card, and Comment whose name, title, or text, respectively, contains that query as a case-insensitive substring.
2. WHEN returning a matched Column, THE Search_Service SHALL include that Column's Board identifier and name.
3. WHEN returning a matched Card, THE Search_Service SHALL include that Card's Column identifier and name together with that Column's Board identifier and name.
4. WHEN returning a matched Comment, THE Search_Service SHALL include that Comment's identifier and a text snippet together with its Card's identifier and title, that Card's Column identifier and name, and that Column's Board identifier and name.
5. THE Search_Service SHALL restrict every returned Board, Column, Card, and Comment to one belonging to a Board on which the requesting User holds a BoardMembership of any Role, and SHALL exclude a match belonging to any other Board regardless of whether its name, title, or text matches the query.
6. THE Search_Service SHALL return at most 20 results per resource type (Board, Column, Card, Comment) per request, ordered by creation timestamp descending within each type.
7. IF a search request is submitted with a missing query, a query that is empty or whitespace-only after trimming, or a query exceeding 100 characters, THEN THE Search_Service SHALL reject the request with a validation error.
8. THE Search_Service SHALL match a Board only against its name, a Column only against its name, a Card only against its title, and a Comment only against its text; a Card's description and an Attachment's filename are out of scope for this Requirement's matching.
9. IF a search request matches no Board, Column, Card, or Comment, THEN THE Search_Service SHALL return an empty list for each resource type rather than an error.

### Requirement 19: Due Date Reminder

**User Story:** As a board member, I want to choose how long before a card's due date I get reminded, so that I have enough lead time to act instead of only finding out on or after the day it's due.

#### Acceptance Criteria

1. WHEN a User with the `owner` or `member` Role submits a request to set a Card's Reminder_Lead_Time to a whole number of days from 1 to 90, THE Card_Service SHALL update the Card's Reminder_Lead_Time and return the updated Card.
2. IF a request sets a Card's Reminder_Lead_Time while that Card's `due_date` is null, both in the Card's current stored state and in the same request, THEN THE Card_Service SHALL reject the request with a validation error and SHALL NOT update the Card.
3. IF a request sets a Card's Reminder_Lead_Time to a value that is not a whole number, or is less than 1 or greater than 90, THEN THE Card_Service SHALL reject the request with a validation error and SHALL NOT update the Card.
4. WHEN a request clears a Card's `due_date` (sets it to null), THE Card_Service SHALL also clear that Card's Reminder_Lead_Time in the same update, regardless of whether the request itself mentions Reminder_Lead_Time.
5. WHEN a User with the `owner` or `member` Role submits a request to clear a Card's Reminder_Lead_Time (sets it to null) without changing its `due_date`, THE Card_Service SHALL update the Card accordingly.
6. WHEN a User with any Role on a Board requests a Card's details, or that Board's details (Requirement 3.10), THE Card_Service SHALL include that Card's current Reminder_Lead_Time (or null, when unset).
7. WHILE a Card has an Assignee, a non-null `due_date`, and a non-null Reminder_Lead_Time, and the current date is on or after `due_date` minus Reminder_Lead_Time days and strictly before `due_date`, THE Notification_Service SHALL create, at most once per calendar day for that Card, a due-date-reminder Notification for the Card's Assignee, distinct from the Notification created under Requirement 17.4 for the day the Card is actually due or overdue.
8. IF a User with the `viewer` Role submits a request to set or clear a Card's Reminder_Lead_Time, THEN THE Card_Service SHALL reject the request with a forbidden error.

### Requirement 20: Board Analytics

**User Story:** As a board owner, I want to see total cards per column, how many cards were completed this week, and each member's recent activity, so that I can gauge my team's progress and workload at a glance.

#### Acceptance Criteria

1. WHEN a User with any Role on a Board requests that Board's analytics, THE Analytics_Service SHALL return, for every Column on the Board, that Column's identifier, name, and total Card count.
2. WHEN a User with any Role on a Board requests that Board's analytics, THE Analytics_Service SHALL return the count of Cards on the Board whose current Column is the Board's Done_Column and whose Column_Entered_At timestamp falls within This_Week.
3. IF a Board has no Done_Column, THEN THE Analytics_Service SHALL return a "cards completed this week" count of 0 for that Board rather than an error.
4. WHEN a User with any Role on a Board requests that Board's analytics, THE Analytics_Service SHALL return, for every User holding a BoardMembership on that Board, that User's identifier and name together with: the count of Cards on that Board that User created during This_Week; the count of Cards on that Board that User most recently updated, including a Column move, during This_Week; and the count of Comments that User authored on that Board during This_Week.
5. THE Analytics_Service SHALL include every Board member in the member-activity list returned under Criterion 4, including a member whose created/updated/comment counts are all 0, so that the list reflects the Board's full current membership rather than only its active members.
6. IF a User without a BoardMembership on a Board requests that Board's analytics, THEN THE Analytics_Service SHALL reject the request with a forbidden error.
7. IF a request references a Board identifier that does not exist, THEN THE Analytics_Service SHALL reject the request with a not-found error.
8. WHEN a User with the `owner` or `member` Role submits a request designating one of a Board's Columns as that Board's Done_Column, THE Analytics_Service SHALL set the designated Column as the Board's Done_Column and SHALL clear the Done_Column designation from whichever Column on that Board previously held it, so that a Board has at most one Done_Column at a time.
9. WHEN a User with the `owner` or `member` Role submits a request to clear a Board's Done_Column designation without designating a replacement, THE Analytics_Service SHALL leave the Board with no Done_Column.
10. IF a User with the `viewer` Role submits a request to set or clear a Board's Done_Column designation, THEN THE Analytics_Service SHALL reject the request with a forbidden error.
11. IF a request to set a Board's Done_Column designation references a Column identifier that does not belong to the Board specified in the request path, THEN THE Analytics_Service SHALL reject the request with a not-found error.
12. THE Analytics_Service SHALL compute every value returned by a Board's analytics request synchronously, at the time of the request, by deriving it via SQLAlchemy joins against the Board's existing Columns, Cards, Comments, and BoardMemberships, rather than from a separately maintained or cached aggregate.

### Requirement 21: User Profile Management

**User Story:** As a registered User, I want to view and update my own name and email, so that I can keep my account information accurate without a board owner or administrator having to do it for me.

#### Acceptance Criteria

1. WHEN an authenticated User requests their own profile, THE Auth_Service SHALL return that User's identifier, email, and name, excluding the password and password hash.
2. WHEN an authenticated User submits a request to update their profile with a name of 1 to 100 characters and an email of 1 to 254 characters in valid email format, THE Auth_Service SHALL update the User's name and email and return the updated User's identifier, email, and name.
3. IF a profile update request specifies an email that matches, using a case-insensitive comparison, an existing User's email other than the requesting User's own current email, THEN THE Auth_Service SHALL reject the request with a conflict error and SHALL NOT modify the User.
4. IF a profile update request specifies a missing name, an empty or whitespace-only name, a name longer than 100 characters, a missing email, or an email that does not match a valid email format or exceeds 254 characters, THEN THE Auth_Service SHALL reject the request with a validation error identifying each invalid field, and SHALL NOT modify the User.
5. THE Auth_Service SHALL NOT change a User's stored password as a result of a profile update request, regardless of any password-related field present in the request body.
6. THE Auth_Service SHALL require a valid authentication token to view or update a profile, per Requirement 2.5 and 2.6.

### Requirement 22: My Tasks Listing

**User Story:** As a board member, I want to list every Card assigned to me across all my Boards, so that I can see my workload without opening each Board separately.

#### Acceptance Criteria

1. WHEN an authenticated User requests their assigned Cards ("My Tasks"), THE Card_Service SHALL return every Card, across every Board on which the User holds a BoardMembership of any Role, whose Assignee is that User.
2. THE Card_Service SHALL include, for each returned Card, that Card's Board identifier and Board name together with the same per-Card fields a Board-detail response's nested Card summary already includes (title, due_date, `is_stale`, `days_in_column`, `label_ids`, `comment_count`, `assignee_id`, `version`).
3. THE Card_Service SHALL order returned Cards by `due_date` ascending, with every Card whose `due_date` is null ordered after every Card that has one.
4. IF the requesting User has no Cards assigned to them on any Board, THEN THE Card_Service SHALL return an empty list rather than an error.
5. THE Card_Service SHALL require a valid authentication token to request My Tasks, per Requirement 2.5 and 2.6.
