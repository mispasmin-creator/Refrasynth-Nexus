export function renderAvatar(element, account) {
 if (!element) return;
 const initial = String(account.name || 'U').charAt(0).toUpperCase();
 element.replaceChildren();
 if (!account.photo) {
  element.textContent = initial;
  return;
 }
 const image = document.createElement('img');
 image.alt = `${account.name || 'User'} profile photo`;
 image.style.cssText = 'display:block;width:100%;height:100%;object-fit:cover;border-radius:inherit';
 image.onerror = () => { if (image.parentElement === element) element.textContent = initial; };
 image.src = account.photo;
 element.append(image);
}
