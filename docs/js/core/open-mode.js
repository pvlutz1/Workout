// Safari and the Home Screen icon keep separate data (SPEC.md section 10),
// so the site always says which one it was opened from.
export function openModeMessage(isStandalone) {
  return isStandalone
    ? 'Opened from your Home Screen icon.'
    : 'Opened in a browser. Add this page to your Home Screen, then open it from the icon.';
}
