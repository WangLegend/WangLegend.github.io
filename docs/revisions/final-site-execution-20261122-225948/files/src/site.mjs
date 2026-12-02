export const worlds=['spring','summer','autumn','winter'];
export const worldNames={spring:'未闻花名',summer:'夏日重现',autumn:'只有我不存在的城市',winter:'First Love'};
export function normalizeBase(value='/'){if(!/^\/(?:[a-zA-Z0-9_.-]+\/)*$/.test(value))throw new Error('PUBLIC_BASE must be / or /repository/');return value;}
export const base=normalizeBase(process.env.PUBLIC_BASE||'/');
export const site=process.env.PUBLIC_SITE||'http://localhost:4321';
export const pathFor=path=>base+path.replace(/^\//,'');
export const urlFor=path=>new URL(pathFor(path),site).href;
export const escapeXml=s=>String(s??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
