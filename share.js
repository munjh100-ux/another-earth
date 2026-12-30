// 판 공유 코드: 시드와 개입 기록만 압축해 '세기:'로 시작하는 짧은 문자열로 만든다. 저장 시각과 제목은 넣지 않는다.
// 받는 쪽은 압축을 풀면서 크기를 제한하고, 기록 검사(validRecord)는 호출하는 쪽에서 한 번 더 한다.
(function () {
  const PREFIX = '세기:';
  const BUILD = 'war22';            // 밸런스가 바뀌면 올린다. 다르면 같은 코드도 결과가 다를 수 있다.
  const MAX_TEXT = 64 * 1024;       // 풀린 기록의 최대 크기
  const MAX_CODE = 400 * 1024;      // 받은 코드의 최대 길이

  const toB64u = bytes => {
    let s = ''; for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  const fromB64u = str => {
    const b = atob(str.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(str.length / 4) * 4, '='));
    const out = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
    return out;
  };
  const run = async (bytes, transforms) => {
    let s = new Blob([bytes]).stream();
    for (const t of transforms) s = s.pipeThrough(t);
    return new Uint8Array(await new Response(s).arrayBuffer());
  };

  async function encode(d) {
    const body = { v: 1, b: BUILD, seed: d.seed, year: d.year, actions: d.actions, ...(d.scenario ? { scenario: d.scenario } : {}) };
    const json = new TextEncoder().encode(JSON.stringify(body));
    return PREFIX + toB64u(await run(json, [new CompressionStream('deflate-raw')]));
  }

  // 받은 코드를 풀어 기록을 돌려준다. 형식이 틀리면 Error를 던진다.
  async function decode(text) {
    let code = String(text || '').trim();
    if (code.startsWith('#r=')) code = code.slice(3);
    try { code = decodeURIComponent(code); } catch (e) { /* 이미 풀린 문자열 */ }
    if (!code.startsWith(PREFIX)) throw new Error('세기 공유 코드가 아닙니다');
    const body = code.slice(PREFIX.length);
    if (!body || body.length > MAX_CODE) throw new Error('코드 길이가 맞지 않습니다');
    let total = 0;
    const limit = new TransformStream({
      transform(chunk, ctl) { total += chunk.byteLength; if (total > MAX_TEXT) ctl.error(new Error('코드 내용이 너무 큽니다')); else ctl.enqueue(chunk); }
    });
    let bytes;
    try { bytes = await run(fromB64u(body), [new DecompressionStream('deflate-raw'), limit]); }
    catch (e) { throw new Error(e.message && e.message.includes('너무') ? e.message : '코드를 풀 수 없습니다'); }
    let obj;
    try { obj = JSON.parse(new TextDecoder().decode(bytes)); } catch (e) { throw new Error('코드 내용을 읽을 수 없습니다'); }
    if (!obj || obj.v !== 1) throw new Error('지원하지 않는 코드입니다');
    return {
      record: { v: 1, seed: obj.seed, year: obj.year, actions: obj.actions, scenario: typeof obj.scenario === 'string' ? obj.scenario : undefined, title: '공유된 판' },
      sameBuild: obj.b === BUILD
    };
  }

  window.Share = { encode, decode, BUILD };
})();
