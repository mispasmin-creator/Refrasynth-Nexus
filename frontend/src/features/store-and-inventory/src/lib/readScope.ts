// A reused workspace iframe changes routes while async readers can still be
// paginating. Stop the old reader before it sends another page's requests.
export function captureReadScope(getPage = () => {
    if (typeof window === 'undefined' || !(window as Window & { workspaceUser?: unknown }).workspaceUser) return null;
    return window.location.hash.split('?')[0];
}) {
    const page = getPage();
    return () => {
        if (page !== null && getPage() !== page) {
            throw new DOMException('Page changed; previous data load cancelled.', 'AbortError');
        }
    };
}
