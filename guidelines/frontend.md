---
inclusion: fileMatch
fileMatchPattern: "{app,components,hooks}/**/*"
---

# Frontend Steering — Kanban-Style Task Management App

**Domain model:** The UI mirrors the backend hierarchy: a **Board** contains ordered **Columns** (lists), each Column contains ordered **Cards**. A Card can carry **Labels**, **Comments**, and an **assignee**. Component and hook names below follow this vocabulary (`Board`, `Column`, `Card`) — not generic names like `Task` or `Item` — so the UI layer stays legible against the backend's own `Board`/`Column`/`Card` resources.

## Violation Reporting Conventions

- **Rule**: Any automated or manual review against this document (e.g. a Kiro violation report) must cite the exact section and rule number it applies — `frontend.md § <Section> > <N>. <Rule name>` — and pair every finding with a concrete fix: the specific line(s) to change and what the corrected code looks like, not just a description of what's wrong.
- **Rationale**: A finding that says "styling issue" or "component issue" without a section reference can't be traced back to a specific, agreed-upon rule, and can't be confirmed as fixed without re-reading the whole file; a precise citation plus a concrete diff lets the fix be verified against the exact rule it satisfies.
- **Example**: `frontend.md § Styling Standards > 1. No inline styles — CardTitleField.tsx:14 uses style={{ marginTop: 12 }}; replace with className="mt-3".` rather than `"inline style found in CardTitleField.tsx"`.
- **Process**: When a violation report is produced against real component files, each finding is fixed, the diff applied, and the specific rule it now satisfies is confirmed against the fixed code — the loop does not end at "found," it ends at "fixed and confirmed against the cited rule."

## Component Structure

### 1. TypeScript functional components
- **Rule**: Write every component as a TypeScript function component (`function` declaration or `const` + arrow function); never use class components.
- **Rationale**: Function components with hooks are the modern React pattern, avoid class lifecycle boilerplate, and let TypeScript infer prop and return types directly.
- **Example**:
```tsx
export function CardItem({ title }: CardItemProps) {
  return <div>{title}</div>;
}
```

### 2. Component anatomy
- **Rule**: Order each component file the same way: imports, then the `Props` type/interface, then the component function, then its export.
- **Rationale**: A consistent anatomy lets any contributor scan an unfamiliar component file and find props, logic, and markup in the same place every time.
- **Example**:
```tsx
import { useState } from "react";
import { BaseButton } from "@/components/shared/BaseButton";

interface CardItemProps {
  title: string;
  labels: Label[];
}

export function CardItem({ title, labels }: CardItemProps) {
  return (
    <div>
      {title}
      {labels.map((label) => (
        <span key={label.id}>{label.name}</span>
      ))}
      <BaseButton>Open card</BaseButton>
    </div>
  );
}
```

### 3. Single responsibility
- **Rule**: Keep each component focused on one concern; split a component when it renders more than one distinct piece of UI or mixes data-fetching with presentation.
- **Rationale**: Small, focused components are easier to test, reuse, and reason about than components that do multiple jobs.
- **Example**:
```tsx
// BoardColumn.tsx renders one column and its droppable area only;
// CardItem.tsx renders a single card. Neither fetches data itself.
export function BoardColumn({ column }: BoardColumnProps) {
  return (
    <div>
      <h3>{column.title}</h3>
      <ul>
        {column.cards.map((card) => (
          <CardItem key={card.id} card={card} />
        ))}
      </ul>
    </div>
  );
}
```

### 4. Server vs. Client components
- **Rule**: Default to Server Components in the App Router; add the `"use client"` directive only to the components that actually need state, effects, event handlers, drag-and-drop, or browser-only APIs, and keep that boundary as low in the tree as possible.
- **Rationale**: Minimizing client components keeps the JS bundle small and data fetching close to the server, matching Next.js App Router's rendering model.
- **Example**:
```tsx
// app/boards/[boardId]/page.tsx — Server Component, fetches the board
export default async function BoardPage({ params }: { params: { boardId: string } }) {
  const board = await getBoard(params.boardId);
  return <BoardView board={board} />;
}
```
```tsx
// components/board/BoardView.tsx — Client Component, owns drag-and-drop state
"use client";

export function BoardView({ board }: BoardViewProps) {
  const { columns, moveCard } = useBoardDnd(board);
  return (
    <div className="flex">
      {columns.map((column) => (
        <BoardColumn key={column.id} column={column} onCardDrop={moveCard} />
      ))}
    </div>
  );
}
```
- **Note**: The whole `BoardView` subtree is a client boundary because drag-and-drop needs pointer events and local reorder state on every column and card inside it — don't try to push `"use client"` down past the draggable container, or the drag library loses access to the DOM nodes it needs to wire up.
- **Classification reference** (cite this rule as `frontend.md § Component Structure > 4. Server vs. Client components` when flagging a violation):
  - `AddCardForm` **must** be a Client Component. It holds the in-progress title/description in local state and handles `onSubmit`, so it needs `"use client"` — flag it as a violation if it's missing the directive while using `useState`/`onChange`/`onSubmit`.
  - `BoardCard` (a.k.a. `CardItem`) **can** be a Server Component as long as it only receives card data as props and renders it — no `useState`, no event handlers, no browser APIs inside it. If it's doing nothing but rendering, flag a `"use client"` directive on it as an unnecessary-client-boundary violation, not a missing one; the fix is to remove the directive and lift any interactive bits (e.g. a drag handle) into a small client child instead.
  - General test for the classifier: a component earns `"use client"` only if its own body calls a hook that needs the browser (`useState`, `useEffect`, `useContext` for interactive state, event handler props it invokes itself) or a browser-only API. A component that only destructures props and returns JSX is a Server Component by default, regardless of how deep it sits under a client boundary.

### 5. Hooks usage
- **Rule**: Call hooks only at the top level of a component or another hook — never inside conditions, loops, or after an early `return`.
- **Rationale**: React relies on hooks being called in the same order on every render; breaking that order causes state to mismatch or React to throw.
- **Example**:
```tsx
export function CardItem({ card }: CardItemProps) {
  const [expanded, setExpanded] = useState(false); // hook first

  if (!card) return null; // early return after hooks is safe

  return <div onClick={() => setExpanded(!expanded)}>{card.title}</div>;
}
```

### 6. Extract logic into custom hooks
- **Rule**: A component's own body must contain no `useState`, `useEffect`, `useCallback`, `useMemo`, or `useReducer` calls, and no validation or event-handler function bodies beyond a one-line call into a value returned by a hook. Move all data-fetching, side effects, business logic, local-only UI state (form drafts, edit-mode toggles, delete-confirmation flags — see State Management #1), and validation into that component's own custom hook (`hooks/use<Feature>.ts`, named for the feature it backs, e.g. `useBoardSettings` for `BoardHeader`); the component calls that hook once and renders from its returned values. A component may still call a shared Context hook (`useAuth`, `useBoard`, `useToast`) directly, but only to read an already-derived value for a rendering decision — e.g. `canEditContent(myRole)` to decide which controls to show — never to drive its own `useState`/`useEffect`.
- **Exception**: A shared primitive in `components/shared/` (e.g. `BaseModal`, `UserMenu`, `ConfirmDialog`) whose entire body already is one thin, non-reusable interaction concern is exempt from this rule — extracting its one internal `useState`/`useEffect` into a same-named hook file would add a file with no reuse value and leave nothing behind to "render". This exception never applies to a feature component (anything outside `components/shared/`), regardless of how small that component looks.
- **Rationale**: Separating logic from presentation lets the same logic be reused or tested independently of any particular UI, and keeps components readable. Local UI state is exactly as much "logic" as a data fetch — a form's draft values, its validation, and its submit handler all need to be read and changed in lockstep, and leaving that in the component body is what let 13 components in this app drift into holding their own state/validation/handlers directly, undetected, before this rule was tightened.
- **Example** (data-fetching + mutation logic):
```tsx
// useBoardDnd.ts holds the drag-and-drop + optimistic-update logic
export function useBoardDnd(board: Board) {
  const [columns, setColumns] = useState(board.columns);

  const moveCard = (cardId: string, toColumnId: string, toPosition: number) => {
    setColumns((prev) => optimisticallyReorder(prev, cardId, toColumnId, toPosition));
    moveCardRequest(cardId, toColumnId, toPosition).catch(() => setColumns(board.columns));
  };

  return { columns, moveCard };
}

// BoardView.tsx only renders
export function BoardView({ board }: BoardViewProps) {
  const { columns, moveCard } = useBoardDnd(board);
  return (
    <div className="flex">
      {columns.map((column) => (
        <BoardColumn key={column.id} column={column} onCardDrop={moveCard} />
      ))}
    </div>
  );
}
```
- **Example** (local-only UI state — no network call involved, still belongs in a hook):
```tsx
// useBoardRenameForm.ts holds the edit-mode toggle, draft value, and validation
export function useBoardRenameForm(initialName: string, onRename: (name: string) => void) {
  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string | undefined>(undefined);

  function startEditing() {
    setName(initialName);
    setError(undefined);
    setIsEditing(true);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setError("Name is required.");
      return;
    }
    onRename(name.trim());
    setIsEditing(false);
  }

  return { isEditing, name, setName, error, startEditing, handleSubmit };
}

// BoardHeader.tsx only renders
export function BoardHeader({ initialName, onRename }: BoardHeaderProps) {
  const { isEditing, name, setName, error, startEditing, handleSubmit } =
    useBoardRenameForm(initialName, onRename);
  return isEditing ? (
    <form onSubmit={handleSubmit}>
      <BaseInput value={name} onChange={(e) => setName(e.target.value)} error={error} />
    </form>
  ) : (
    <h1 onClick={startEditing}>{initialName}</h1>
  );
}
```

### 7. Directory structure
- **Rule**: Organize source files by role: `components/` for UI components, `app/` for routes, `hooks/` for custom hooks, `context/` for shared state, `types/` for TypeScript types, `utils/` for helpers.
- **Rationale**: A predictable file location per role lets contributors find and place code without guessing, and keeps unrelated concerns from mixing in one folder.
- **Example**:
```
components/
  shared/
    BaseButton.tsx
  board/
    BoardView.tsx
  board-column/
    BoardColumn.tsx
  card-item/
    CardItem.tsx
  card-detail/
    CardDetailModal.tsx
hooks/
  useBoard.ts
  useBoardDnd.ts
  useCardDetail.ts
context/
  BoardContext.tsx
  AuthContext.tsx
types/
  board.ts
  column.ts
  card.ts
  label.ts
```

### 8. Shared vs. feature components
- **Rule**: Place generic, reusable primitives in `components/shared/`; keep components tied to a specific feature or page next to where they're used.
- **Rationale**: Separating shared primitives from feature-specific components prevents one-off UI from being imported as if it were a stable shared API, and avoids unnecessary prop drilling across unrelated features.
- **Example**:
```
components/
  shared/
    BaseButton.tsx   // used across features
    BaseModal.tsx    // used by card detail, invite dialog, etc.
  card-item/
    CardItem.tsx      // specific to rendering a card on the board
  card-detail/
    CardDetailModal.tsx  // specific to the card-detail feature
```

### 9. Explicit props contract is mandatory
- **Rule**: Every component that receives data or callbacks must declare an explicit `Props` interface/type for them (see Naming Conventions #3 for the naming rule) — inline-typing props in the function signature (`{ title }: { title: string }`), accepting untyped/`any` props, or omitting a type and letting TypeScript infer `props: any` are all violations. A component that genuinely takes no props (e.g. `AddColumnButton`) is exempt and needs no empty `Props` interface.
- **Rationale**: An explicit, named `Props` type is the component's public contract — without it, a reviewer or a violation report has nothing stable to check prop names, optionality, or event-handler signatures against, and a consumer has no autocomplete or type-checking when passing props.
- **Violation example** (flag this):
```tsx
// Violation: no named Props type — frontend.md § Component Structure > 9
export function CardItem({ title, labels }) {
  return <div>{title}</div>;
}
```
- **Fix**:
```tsx
interface CardItemProps {
  title: string;
  labels: Label[];
}

export function CardItem({ title, labels }: CardItemProps) {
  return <div>{title}</div>;
}
```

## Naming Conventions

### 1. Component files
- **Rule**: Use PascalCase and the `.tsx` extension for component files.
- **Rationale**: Distinguishes component files from non-component files (utils, hooks, types) and matches the name of the exported React component.
- **Example**:
```tsx
// CardItem.tsx
export function CardItem() {
  return <div>Card</div>;
}
```

### 2. Custom hooks
- **Rule**: Use camelCase with a `use` prefix.
- **Rationale**: The `use` prefix lets React's linter enforce the Rules of Hooks and makes it clear the function is a hook.
- **Example**:
```tsx
// useBoard.ts
export function useBoard(boardId: string) {
  const [board, setBoard] = useState<Board | null>(null);
  return { board, setBoard };
}
```

### 3. Props interfaces
- **Rule**: Interface names must use the `Props` suffix.
- **Rationale**: Makes it easy to identify a type as a component's props contract, separating it from domain data types.
- **Example**:
```tsx
interface CardItemProps {
  card: Card;
  isDragging: boolean;
}

export function CardItem({ card, isDragging }: CardItemProps) {
  return <div>{card.title}</div>;
}
```

### 4. Event props
- **Rule**: Event prop names must start with `on`.
- **Rationale**: Matches React's native event handler convention (`onClick`, `onChange`), making event props easy to distinguish from plain data props.
- **Example**:
```tsx
interface BoardColumnProps {
  column: Column;
  onCardDrop: (cardId: string, toColumnId: string, toPosition: number) => void;
  onCardClick: (cardId: string) => void;
}
```

### 5. Next.js pages
- **Rule**: Use `page.tsx` inside a route folder (App Router).
- **Rationale**: Follows the Next.js App Router file-based routing convention so routes are recognized by the framework without extra configuration.
- **Example**:
```
app/
  boards/
    page.tsx              // board list
    [boardId]/
      page.tsx             // single board view
```
```tsx
// app/boards/[boardId]/page.tsx
export default async function BoardPage({ params }: { params: { boardId: string } }) {
  const board = await getBoard(params.boardId);
  return <BoardView board={board} />;
}
```

### 6. Boolean props
- **Rule**: Use the `is`, `has`, or `can` prefix.
- **Rationale**: Makes boolean values readable as yes/no questions, improving readability at the call site.
- **Example**:
```tsx
interface CardItemProps {
  isDragging: boolean;
  hasDueDate: boolean;
  canEdit: boolean;
}
```

### 7. Shared components
- **Rule**: Use the `Base` prefix for shared primitives in `components/shared/`.
- **Rationale**: Distinguishes generic, unstyled-by-default primitives used across features from components specific to a single page or domain.
- **Example**:
```tsx
// components/shared/BaseButton.tsx
export function BaseButton({ children }: { children: React.ReactNode }) {
  return <button>{children}</button>;
}
```

### 8. Folder structure
- **Rule**: Component folder names use kebab-case.
- **Rationale**: Matches the folder naming convention in the Next.js/URL routing ecosystem and avoids case-sensitivity issues across file systems.
- **Example**:
```
components/
  board-column/
    BoardColumn.tsx
    BoardColumn.module.css
  card-item/
    CardItem.tsx
```

## Styling Standards

### 1. No inline styles
- **Rule**: Style elements with Tailwind utility classes; do not use the `style` prop. Every occurrence of `style={{ ... }}` on a JSX element, with no exceptions carved out elsewhere in this document, is a flaggable violation of this rule — cite it as `frontend.md § Styling Standards > 1. No inline styles`.
- **Rationale**: Inline styles bypass the design system's tokens and can't use Tailwind's responsive or state variants, so they drift from the rest of the UI.
- **Violation example** (flag this):
```tsx
<div style={{ marginTop: "12px" }}>...</div>
```
- **Fix**:
```tsx
<div className="mt-3">...</div>
```

### 2. No magic numbers
- **Rule**: Use Tailwind's spacing/sizing scale instead of arbitrary pixel values.
- **Rationale**: Arbitrary one-off values produce inconsistent spacing across screens and make it harder to keep layouts aligned to a shared scale.
- **Example**:
```tsx
// Avoid
<div className="mt-[13px] w-[247px]">...</div>

// Prefer
<div className="mt-3 w-64">...</div>
```
- **Exception**: A column's fixed card-drop-zone width may need an exact pixel value to match the drag library's measurement logic — when that's the case, name the value in a constant (e.g. `COLUMN_WIDTH_PX`) rather than inlining a raw arbitrary class.

### 3. Semantic color roles
- **Rule**: Reference colors through semantic tokens (`primary`, `destructive`, `success`, `muted`) rather than raw palette classes like `bg-red-500`. Label colors (user-assigned card tags) are the one exception, since each label's color is user-chosen data, not a UI state — render it from a fixed label-color enum/token set, not from Tailwind's full palette.
- **Rationale**: Semantic roles let a color change propagate from one token definition, and keep priority/status indicators (e.g. "overdue", "blocked") consistent with the neutral-foundation, accent-sparingly direction in the design system. Label swatches are deliberately exempt because they represent the user's own color choice, not a system status.
- **Example**:
```tsx
// Avoid
<span className="text-red-500">Overdue</span>

// Prefer
<span className="text-destructive">Overdue</span>

// Label swatch — from the fixed LABEL_COLORS token map, not raw Tailwind palette
<span className={LABEL_COLORS[label.color]}>{label.name}</span>
```

### 4. Mobile-first breakpoints
- **Rule**: Write base classes for the mobile layout first, then layer tablet/desktop adjustments with `md:`/`lg:` breakpoint prefixes.
- **Rationale**: Matches the project's mobile → tablet → desktop responsive guidelines and avoids overriding a desktop-first layout back down to mobile.
- **Example**:
```tsx
// Board columns stack vertically on mobile, scroll horizontally from tablet up
<div className="flex flex-col md:flex-row lg:gap-6 md:overflow-x-auto">...</div>
```

### 5. Shared base components
- **Rule**: Style a primitive once in a shared `Base*` component (e.g. `BaseButton`, `BaseInput`, `BaseModal`) and reuse it everywhere that primitive appears, instead of repeating its Tailwind classes per instance.
- **Rationale**: Centralizes visual consistency and interaction-state handling in one place, so a style or accessibility fix only needs to happen once.
- **Example**:
```tsx
// components/shared/BaseButton.tsx
export function BaseButton({ children }: { children: React.ReactNode }) {
  return (
    <button className="rounded-md px-4 py-2 bg-primary text-white hover:bg-primary/90 focus-visible:ring-2 disabled:opacity-50">
      {children}
    </button>
  );
}

// Usage elsewhere
<BaseButton>Save card</BaseButton>
```

### 6. No one-off reimplementations of shared primitives
- **Rule**: A raw `<button>` (or `<div role="button">`) that reproduces `BaseButton`'s own styling or interaction states, or a hand-rolled overlay/portal that reproduces `BaseModal`'s own open/close and backdrop behavior, is a flaggable violation — cite it as `frontend.md § Styling Standards > 6. No one-off reimplementations of shared primitives`. This applies even when the one-off markup is visually close to the shared component, not just when it's an exact duplicate.
- **Rationale**: A one-off `<button>` or modal drifts from the shared primitive's focus, disabled, and hover states the moment either one changes, and duplicated modal logic (focus trap, escape-to-close, backdrop click) is exactly the kind of accessibility behavior that's easy to get right once in `BaseModal` and easy to get wrong when reimplemented ad hoc.
- **Violation example** (flag this):
```tsx
// Violation: reimplements BaseButton's own classes instead of using it
<button className="rounded-md px-4 py-2 bg-primary text-white hover:bg-primary/90">
  Save card
</button>
```
- **Fix**:
```tsx
<BaseButton>Save card</BaseButton>
```
- **Violation example** (modal):
```tsx
// Violation: hand-rolled overlay instead of BaseModal
{isOpen && (
  <div className="fixed inset-0 bg-black/50 flex items-center justify-center">
    <div className="bg-white rounded-lg p-6">{children}</div>
  </div>
)}
```
- **Fix**:
```tsx
<BaseModal isOpen={isOpen} onClose={onClose}>
  {children}
</BaseModal>
```

## State Management

### 1. Local UI state
- **Rule**: State that only affects a single component's rendering (input values, toggles, open/closed flags, which card-detail modal is open) still uses `useState` — but that `useState` call lives in the component's own custom hook, not in the component body, per `frontend.md` Component Structure #6. The one exception is the same shared-primitive exception Component Structure #6 defines.
- **Rationale**: Local state keeps UI-only concerns out of shared state, reducing unnecessary re-renders of unrelated components — but "local" describes the state's scope (this component's rendering only), not where the `useState` call may live; keeping that call in a hook is what keeps the component itself render-only.
- **Example**:
```tsx
// useCardTitleField.ts
export function useCardTitleField(initialTitle: string) {
  const [title, setTitle] = useState(initialTitle);
  return { title, setTitle };
}

// CardTitleField.tsx only renders
export function CardTitleField({ initialTitle }: CardTitleFieldProps) {
  const { title, setTitle } = useCardTitleField(initialTitle);
  return <input value={title} onChange={(e) => setTitle(e.target.value)} />;
}
```

### 2. Board-scoped state
- **Rule**: Keep the current board's columns and cards in a `BoardContext` (or the board's own custom hook, e.g. `useBoardDnd`), scoped to that board's page tree — not in the global `AuthContext` and not re-fetched independently by every `CardItem`.
- **Rationale**: Multiple components (columns, cards, the card-detail modal) need to read and optimistically update the same board data during drag-and-drop; a single board-scoped source of truth keeps column/card positions consistent across all of them without prop-drilling the whole board through every level.
- **Example**:
```tsx
const BoardContext = createContext<BoardContextValue | null>(null);

export function BoardProvider({ board, children }: BoardProviderProps) {
  const { columns, moveCard } = useBoardDnd(board);
  return (
    <BoardContext.Provider value={{ columns, moveCard }}>
      {children}
    </BoardContext.Provider>
  );
}
```

### 3. Global state via Context
- **Rule**: Use React Context for state shared app-wide, such as `AuthContext` holding the authenticated user and JWT.
- **Rationale**: Context covers app-wide sharing (like auth) without a dedicated state-management dependency, and keeps the logged-in user and token available to any component that needs them.
- **Example**:
```tsx
interface AuthContextValue {
  user: User | null;
  token: string | null;
  login: (user: User, token: string) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);

  const login = (user: User, token: string) => {
    setUser(user);
    setToken(token);
  };
  const logout = () => {
    setUser(null);
    setToken(null);
  };

  return (
    <AuthContext.Provider value={{ user, token, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
```

### 4. Optimistic updates for drag-and-drop
- **Rule**: When a card or column is reordered, update local/board-scoped state immediately (optimistic update), fire the request to persist it, and roll the state back to the last confirmed server state only if the request fails.
- **Rationale**: Drag-and-drop feels broken if the UI waits for a round-trip before showing the card in its new position; optimistic updates keep the interaction instant while still reconciling with the backend's authoritative position on failure.
- **Example**:
```tsx
const moveCard = (cardId: string, toColumnId: string, toPosition: number) => {
  const previous = columns;
  setColumns((prev) => optimisticallyReorder(prev, cardId, toColumnId, toPosition));
  moveCardRequest(cardId, toColumnId, toPosition).catch(() => setColumns(previous));
};
```

### 5. No third-party state library
- **Rule**: Do not add Redux, Zustand, Jotai, or similar state-management libraries; `useState` plus Context must cover the app's state needs.
- **Rationale**: The app's state (local UI state, board-scoped state, and auth) fits Context and `useState`, so an extra dependency would add setup and bundle cost without solving a problem those tools don't already handle.
- **Example**:
```tsx
// Avoid
import { create } from "zustand";

// Prefer: existing BoardContext / AuthContext / useState from the rules above
```