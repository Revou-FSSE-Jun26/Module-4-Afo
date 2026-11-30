/**
 * A real mouse-drag gesture for `@dnd-kit`'s `PointerSensor`, shared by
 * every Journey that drives a drag with the mouse rather than the
 * keyboard sensor (design.md's documented fallback for cross-Column
 * moves).
 *
 * `Locator.dragTo()` does not work here: it moves the mouse to the
 * target in a single jump, so the `PointerSensor`'s `activationConstraint`
 * (a 4px move before a drag is recognized, `useBoardViewController.ts`)
 * never sees an intermediate `pointermove` to activate on, and the drag
 * never starts — confirmed directly against this app (dragTo leaves the
 * Card in its original Column). Driving `page.mouse` by hand instead,
 * with an explicit small nudge past the activation distance followed by
 * a multi-step move to the target, produces the same `pointermove`
 * sequence a real drag would, which `PointerSensor` does pick up.
 */

import type { Page } from "@playwright/test";

export async function dragElementTo(
  page: Page,
  sourceTestId: string,
  targetTestId: string
): Promise<void> {
  const source = page.getByTestId(sourceTestId);
  const target = page.getByTestId(targetTestId);

  const sourceBox = await source.boundingBox();
  const targetBox = await target.boundingBox();
  if (!sourceBox || !targetBox) {
    throw new Error(
      `dragElementTo: missing bounding box for "${sourceTestId}" or "${targetTestId}"`
    );
  }

  const startX = sourceBox.x + sourceBox.width / 2;
  const startY = sourceBox.y + sourceBox.height / 2;
  const endX = targetBox.x + targetBox.width / 2;
  const endY = targetBox.y + targetBox.height / 2;

  await page.mouse.move(startX, startY);
  await page.mouse.down();
  // Past the 4px activation distance first, then on to the target in
  // several steps, so `PointerSensor` sees the intermediate positions.
  await page.mouse.move(startX + 10, startY + 10, { steps: 5 });
  await page.mouse.move(endX, endY, { steps: 10 });
  await page.mouse.up();
}
