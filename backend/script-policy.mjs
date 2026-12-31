// Yoga, used by Store's PDF renderer, compiles WebAssembly locally.
// Allow that capability only on Store pages, without enabling JavaScript eval.
export function scriptPolicy({source=false,nonce='',path=''}={}) {
 const wasm = /^\/store(?:\/|$)/.test(path) ? " 'wasm-unsafe-eval'" : '';
 return " script-src 'self'" + (source ? " 'nonce-" + nonce + "'" : '') + wasm + ';';
}
