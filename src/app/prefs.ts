// この端末だけの好み。名前・かぶり物・音
const KEY = 'michizure-ennichi.me';
export interface Prefs {
  name: string;
  hat: number;
  /** 音を出すか */
  sound: boolean;
}
export const prefs: Prefs = { name: '', hat: 0, sound: true };
try {
  const x = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Prefs> | null;
  if (typeof x?.name === 'string') prefs.name = x.name.slice(0, 8);
  if (Number.isInteger(x?.hat) && x!.hat! >= 0 && x!.hat! < 20) prefs.hat = x!.hat!;
  if (typeof x?.sound === 'boolean') prefs.sound = x.sound;
} catch {
  // 保存が使えない設定
}
export function savePrefs(p: Partial<Prefs>): void {
  Object.assign(prefs, p);
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // 保存が使えない設定
  }
}
