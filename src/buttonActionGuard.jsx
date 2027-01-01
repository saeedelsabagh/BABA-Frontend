const activeButtons = new WeakMap();
let currentClick = null;

function releaseIfReady(action) {
  if (!action.clickFinished || !action.minimumElapsed || action.requests > 0) return;
  const { button } = action;
  if (activeButtons.get(button) !== action) return;
  activeButtons.delete(button);
  button.removeAttribute("data-action-pending");
  button.removeAttribute("aria-disabled");
  // Only undo the disabling this guard itself applied. A button that was
  // already disabled before the click never starts an action (see below),
  // and a button React disabled itself (saving/busy state) is left for
  // React to re-enable, so we never revive a button disabled for another
  // reason.
  if (action.ownsDisabled && !action.wasDisabled) button.disabled = false;
}

export function installButtonActionGuard() {
  document.addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest("button") : null;
    if (!button || button.disabled) return;
    if (activeButtons.has(button)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }

    const action = {
      button,
      wasDisabled: button.disabled,
      ownsDisabled: false,
      clickFinished: false,
      minimumElapsed: false,
      requests: 0,
    };
    activeButtons.set(button, action);
    currentClick = action;
    // Defer to a macrotask, NOT a microtask: a submit button's form
    // submission (its activation behavior) runs after the click dispatch
    // finishes, and disabling the button in a microtask cancels that
    // submission before it starts, so the form never sends anything.
    // A zero timer runs after the submission has begun, and keeping
    // currentClick set until then lets the submit handler's request
    // register with this action via beginButtonRequest. Repeat clicks
    // in the meantime are already blocked by activeButtons above.
    setTimeout(() => {
      if (currentClick === action) currentClick = null;
      action.clickFinished = true;
      button.setAttribute("data-action-pending", "true");
      button.setAttribute("aria-disabled", "true");
      // Real disabled, not just aria. If the handler's own state (e.g.
      // saving) already disabled the button, that disabling belongs to
      // React and releaseIfReady must not undo it.
      if (!button.disabled) {
        button.disabled = true;
        action.ownsDisabled = true;
      }
      releaseIfReady(action);
    });
    setTimeout(() => {
      action.minimumElapsed = true;
      releaseIfReady(action);
    }, 600);
  }, true);
}

export function beginButtonRequest() {
  const action = currentClick;
  if (!action) return () => {};
  action.requests += 1;
  let finished = false;
  return () => {
    if (finished) return;
    finished = true;
    action.requests -= 1;
    releaseIfReady(action);
  };
}
