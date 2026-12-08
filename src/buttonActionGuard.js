const activeButtons = new WeakMap();
let currentClick = null;

function releaseIfReady(action) {
  if (!action.clickFinished || !action.minimumElapsed || action.requests > 0) return;
  const { button } = action;
  if (activeButtons.get(button) !== action) return;
  activeButtons.delete(button);
  button.removeAttribute("data-action-pending");
  button.removeAttribute("aria-disabled");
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

    const action = { button, clickFinished: false, minimumElapsed: false, requests: 0 };
    activeButtons.set(button, action);
    currentClick = action;
    queueMicrotask(() => {
      if (currentClick === action) currentClick = null;
      action.clickFinished = true;
      button.setAttribute("data-action-pending", "true");
      button.setAttribute("aria-disabled", "true");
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
