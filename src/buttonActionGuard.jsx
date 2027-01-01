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
    queueMicrotask(() => {
      if (currentClick === action) currentClick = null;
      action.clickFinished = true;
      button.setAttribute("data-action-pending", "true");
      button.setAttribute("aria-disabled", "true");
      // Real disabled, not just aria. Applied after the click handlers ran
      // (microtask) so the action itself still fires. If the handler's own
      // state (e.g. saving) already disabled the button, that disabling
      // belongs to React and releaseIfReady must not undo it.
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
