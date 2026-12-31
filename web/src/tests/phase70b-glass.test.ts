import test from "node:test";
import assert from "node:assert/strict";
import {
  CLICK_TRANSITION_MS,
  DRAG_SETTLE_MS,
  clickCurve,
  computeStageFrames,
  dragSpring,
  type GestureState,
} from "../components/glass/pageLink";
import { projectPoint, rimVector } from "../components/glass/optics";

test("Phase 7.0B click curve and drag spring boundaries", () => {
  assert.equal(clickCurve(0), 0);
  assert.ok(clickCurve(CLICK_TRANSITION_MS / 2) > 0.7 && clickCurve(CLICK_TRANSITION_MS / 2) < 0.98);
  assert.equal(clickCurve(CLICK_TRANSITION_MS), 1);
  assert.ok(CLICK_TRANSITION_MS >= 150 && CLICK_TRANSITION_MS <= 220);

  assert.equal(dragSpring(0), 0);
  const peak = Math.max(...Array.from({ length: DRAG_SETTLE_MS + 1 }, (_, t) => dragSpring(t)));
  assert.ok(peak > 1.06 && peak < 1.08);
  assert.equal(dragSpring(DRAG_SETTLE_MS), 1);
});

test("Phase 7.0B unified PageLink handles drag preview, reversal, drag commit and fast click transition", () => {
  const idleState: GestureState = {
    committedIndex: 0,
    previewIndex: 0,
    dragProgress: 0,
    phase: "idle",
    mode: "idle",
    lift: 0,
    commitFrom: null,
    commitTo: null,
    settleProgress: 1,
  };
  const idle = computeStageFrames(idleState, 4, 393);
  assert.equal(idle.contentOpacity, 1);
  assert.equal(idle.contentX, 0);
  assert.equal(idle.previewVisible, false);

  // Dragging across tabs reveals candidate icon preview and shifts/fades committed page
  const dragMid = computeStageFrames(
    { ...idleState, phase: "dragging", mode: "drag", dragProgress: 0.4, previewIndex: 0, lift: 1 },
    4,
    393,
  );
  assert.ok(dragMid.contentX < -20);
  assert.ok(dragMid.contentOpacity < 0.3);
  assert.equal(dragMid.previewVisible, true);
  assert.ok(dragMid.items[1].opacity > 0.3);

  // Drag commit starts at opacity 0 (prevents white/content flash) while target icon stays visible
  const dragCommit0 = computeStageFrames(
    {
      ...idleState,
      committedIndex: 2,
      previewIndex: 2,
      dragProgress: 1.8,
      phase: "released",
      mode: "drag",
      lift: 1,
      commitFrom: 0,
      commitTo: 2,
      settleProgress: 0,
    },
    4,
    393,
  );
  assert.equal(dragCommit0.contentOpacity, 0);
  assert.equal(dragCommit0.contentScale, 1);
  assert.equal(dragCommit0.previewVisible, true);
  assert.equal(dragCommit0.items[2].opacity, 1);
  assert.equal(dragCommit0.items[2].scale, 1);

  // Direct click transition uses pure fade-in: zero horizontal slide, zero scale, zero logo overlay
  const clickStart = computeStageFrames(
    {
      ...idleState,
      committedIndex: 3,
      previewIndex: 3,
      dragProgress: 0,
      phase: "clicking",
      mode: "click",
      lift: 0.3,
      commitFrom: 0,
      commitTo: 3,
      settleProgress: 0,
    },
    4,
    393,
  );
  assert.equal(clickStart.previewVisible, false);
  assert.ok(clickStart.contentOpacity >= 0.1 && clickStart.contentOpacity < 0.3);
  assert.equal(clickStart.contentScale, 1);
  assert.equal(clickStart.contentX, 0);

  const clickEnd = computeStageFrames(
    {
      ...idleState,
      committedIndex: 3,
      previewIndex: 3,
      dragProgress: 3,
      phase: "clicking",
      mode: "click",
      lift: 0,
      commitFrom: 0,
      commitTo: 3,
      settleProgress: 1,
    },
    4,
    393,
  );
  assert.equal(clickEnd.previewVisible, false);
  assert.equal(clickEnd.contentOpacity, 1);
  assert.equal(clickEnd.contentX, 0);
});

test("Phase 7.0B controlled rim optics stay centered with zero interior distortion", () => {
  assert.deepEqual(rimVector(38, 26, 76, 52), [0, 0]);
  assert.deepEqual(projectPoint(38, 26, 76, 52, 2.65), [38, 26]);
  assert.ok(projectPoint(38, 6, 76, 52, 2.65)[1] > 6);
  assert.ok(projectPoint(38, 46, 76, 52, 2.65)[1] < 46);
});
