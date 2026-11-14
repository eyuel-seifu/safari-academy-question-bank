export const get = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } };
export const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked */ } };
export const del = k => { try { localStorage.removeItem(k); } catch { /* ignore */ } };
export const sget = (k, d) => { try { const v = JSON.parse(sessionStorage.getItem(k)); return v ?? d; } catch { return d; } };
export const sput = (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } };
export const sdel = k => { try { sessionStorage.removeItem(k); } catch { /* ignore */ } };
