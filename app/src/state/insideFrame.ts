/** True inside the preview's own frame, so the preview doesn't offer a preview of itself. */
export const insideFrame = (): boolean => {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
};
