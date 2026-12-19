/* Pikafish chạy trong Web Worker (dựa theo worker.js của dự án pikafish-wasm, GPL v3).
 * init: { type: 'init', jsUrl, wasmUrl, net: ArrayBuffer } — mạng NNUE do trang chính đọc từ bộ nhớ đệm và chuyển sang.
 * command: { type: 'command', command } — một dòng lệnh UCI. Kết quả gửi về dạng { type: 'line', line }.
 * Các luồng phụ (pthread) của Emscripten tải lại chính pikafish.js qua mainScriptUrlOrBlob. */
let command = null;

self.addEventListener('message', async (event) => {
  const m = event.data;
  if (m && m.type === 'init') {
    try {
      importScripts(m.jsUrl);
      const module = await self.Pikafish({
        locateFile: (file) => (file.endsWith('.wasm') ? m.wasmUrl : file),
        mainScriptUrlOrBlob: m.jsUrl,
        print: (line) => self.postMessage({ type: 'line', line: String(line) }),
        printErr: (line) => self.postMessage({ type: 'stderr', line: String(line) }),
      });
      module.FS.writeFile('/pikafish.nnue', new Uint8Array(m.net));
      const initialize = module.cwrap('pikafish_initialize', null, []);
      command = module.cwrap('pikafish_command', null, ['string']);
      initialize();
      self.postMessage({ type: 'ready' });
    } catch (e) {
      self.postMessage({ type: 'error', error: e instanceof Error ? e.message : String(e) });
    }
    return;
  }
  if (m && m.type === 'command' && typeof m.command === 'string') {
    if (!command) return self.postMessage({ type: 'error', error: 'Pikafish chưa sẵn sàng' });
    command(m.command);
  }
});
