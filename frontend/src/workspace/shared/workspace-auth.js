function workspaceHost() {
 const frame=window.frameElement;
 return window.parent!==window && frame?.workspaceContext ? window.parent : null;
}

export function requestWorkspaceSignIn() {
 const host=workspaceHost();
 if (host) host.dispatchEvent(new Event('workspace:session-expired'));
 else window.location.replace('/');
}

export function logoutWorkspace() {
 const logout=workspaceHost()?.document.getElementById('logout');
 // Preserve the shell's Back to Admin flow for user-view sessions.
 if (logout && !logout.hidden) logout.click();
 else requestWorkspaceSignIn();
}
