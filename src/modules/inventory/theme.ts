import type { Role } from './model';

export function themeKey(role: Role) {
  return `storageviewr:theme:nordverk:${role}`;
}

export function themeScript(role: Role) {
  return `try{var t=localStorage.getItem(${JSON.stringify(themeKey(role))});if(t==='light'||t==='dark')document.documentElement.dataset.theme=t;else delete document.documentElement.dataset.theme}catch{}`;
}
