// Safari and the Home Screen icon keep separate data (SPEC.md section 10),
// so the site warns when it wasn't opened from the icon.
export function openModeMessage(isStandalone) {
  return isStandalone
    ? ''
    : 'You opened this in a browser, which keeps its own separate data. On your iPhone, open the site from its Home Screen icon. No icon yet? In Safari, tap Share, then Add to Home Screen.';
}
