// Mede contraste nas telas reais, em 1440 e 390, claro e escuro. Só leitura: toda escrita na API é bloqueada.
//
//   node scripts/qa/contraste.mjs                      todas as telas (cerca de 1 minuto)
//   node scripts/qa/contraste.mjs --grupo ficha        um grupo: jogador, ficha, mestre, config, dialogos, admin, falha, foco
//   node scripts/qa/contraste.mjs --base http://localhost:4212 --saida /tmp/contraste --prints
//   node scripts/qa/contraste.mjs --login mestre --rota "/mestre/fichas/55>>tab:8"   uma tela, com passos
//
// Passos depois de ">>": tab:N (aba, a partir de 0), btn:regex, mnu:regex (item de menu), css:seletor.
// O nome do botão começa com o caractere do ícone: não use ^ em btn.
// Mínimos: texto 4,5; texto grande, ícone, borda de campo e foco 3. Desligado aparece no relatório, mas não reprova.
// Sai com 1 se algo reprovou e com 2 se a medição não vale (tela que não abriu, passo que falhou, limite da API).
//
// Precisa do app, da API e do Google falso no ar, e do Playwright: PLAYWRIGHT=<pasta do playwright-core>,
// ou o que o npx já baixou. CHROME=<executável> se o navegador da versão não estiver instalado.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const opcao = (nome, padrao) => (args.includes('--' + nome) ? args[args.indexOf('--' + nome) + 1] : padrao);
const BASE = opcao('base', 'http://localhost:4211');
const API = opcao('api', 'http://localhost:8091');
const JOGO = opcao('jogo', '12');
const SAIDA = opcao('saida', path.join(os.tmpdir(), 'contraste'));
const PRINTS = args.includes('--prints');
for (const u of [BASE, API]) if (new URL(u).hostname !== 'localhost') throw new Error('Só roda em localhost: ' + u);

const C = '/mestre/config/';
const [FICHA, NPC, RASCUNHO, MORTA] = opcao('fichas', '61,55,54,56').split(',');
const GRUPOS = {
  jogador: ['jogador2', ['/jogador/fichas', '/jogador/jogos', '/jogador/habilidades', '/profile', `/jogador/fichas/${RASCUNHO}`, `/jogador/fichas/${RASCUNHO}/edit`, '/jogador/fichas/criar', '/404', '/unauthorized', '/indisponivel']],
  ficha: ['jogador2', [0, 1, 2, 3, 4, 5, 6, 7, 8].map(n => `/jogador/fichas/${FICHA}>>tab:${n}`)],
  mestre: ['mestre', ['/mestre/dashboard', '/mestre/jogos', '/mestre/jogos/novo', `/mestre/jogos/${JOGO}`, `/mestre/jogos/${JOGO}>>tab:1`, `/mestre/jogos/${JOGO}>>tab:2`, `/mestre/jogos/${JOGO}/edit`, '/mestre/npcs', '/mestre/prospeccao-pendentes', `/mestre/fichas/${NPC}`, `/mestre/fichas/${NPC}>>tab:8`, `/mestre/fichas/${MORTA}`, '/login']],
  config: ['mestre', ['atributos', 'aptidoes', 'niveis', 'pontos-vantagem', 'categorias-vantagem', 'tipos-aptidao', 'classes', 'vantagens', 'racas', 'prospeccao', 'presencas', 'generos', 'indoles', 'membros-corpo', 'bonus', 'raridades-item', 'tipos-item', 'itens', 'habilidades'].map(r => C + r)],
  dialogos: ['mestre', [`${C}atributos>>btn:Novo>>btn:(Criar|Salvar) atributo|Salvar$`, `${C}vantagens>>btn:Nova`, `${C}itens>>btn:Novo`, `${C}raridades-item>>btn:Nova`, `${C}categorias-vantagem>>btn:Nova`, '/mestre/npcs>>btn:Novo', `${C}atributos>>btn:Ações>>mnu:Excluir`, `/mestre/fichas/${NPC}>>btn:Conceder XP`]],
  admin: ['admin', ['/admin/usuarios', '/profile']],
  falha: ['mestre', ['/mestre/dashboard', '/mestre/npcs', `${C}atributos`, `/mestre/jogos/${JOGO}`]],
  foco: ['mestre', [`/mestre/jogos/${JOGO}`, `${C}atributos>>btn:Novo`, '/mestre/dashboard', `/mestre/fichas/${NPC}`]],
};

function acharPlaywright() {
  const npx = path.join(os.homedir(), '.npm/_npx');
  const pastas = [process.env.PLAYWRIGHT, ...(fs.existsSync(npx) ? fs.readdirSync(npx).map(d => path.join(npx, d, 'node_modules/playwright-core')) : [])];
  const pasta = pastas.find(p => p && fs.existsSync(path.join(p, 'package.json')));
  if (!pasta) throw new Error('Playwright não encontrado. Rode "npx playwright --version" ou defina PLAYWRIGHT.');
  return createRequire(path.join(pasta, 'package.json'))(pasta);
}

// Vai inteiro para dentro da página, por isso não usa nada de fora.
function instalar() {
  const cor = s => {
    const partes = t => t.split(/[ ,/]+/).filter(Boolean).map(Number);
    const rgb = s.match(/rgba?\(([^)]+)\)/), srgb = s.match(/color\(srgb ([^)]+)\)/);
    if (rgb) { const v = partes(rgb[1]); return [v[0], v[1], v[2], v[3] ?? 1]; }
    if (srgb) { const v = partes(srgb[1]); return [v[0] * 255, v[1] * 255, v[2] * 255, v[3] ?? 1]; }
    return [0, 0, 0, 0];
  };
  const sobre = (f, g) => [0, 1, 2].map(i => f[i] * f[3] + g[i] * (1 - f[3])).concat(1);
  const lum = c => { const [r, g, b] = c.slice(0, 3).map(v => v / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const razao = (a, b) => { const x = lum(a), y = lum(b); return Math.floor(((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)) * 100) / 100; };
  const hex = c => '#' + c.slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
  const estilo = (e, p) => getComputedStyle(e, p);
  const opacidade = el => { let o = 1; for (let e = el; e; e = e.parentElement) o *= +estilo(e).opacity; return o; };
  // Cor que se vê atrás: soma os fundos, do body até o elemento.
  const fundo = el => {
    const pais = []; for (let e = el; e; e = e.parentElement) pais.unshift(e);
    return pais.reduce((c, e) => { const g = cor(estilo(e).backgroundColor); g[3] *= opacidade(e); return g[3] ? sobre(g, c) : c; }, [255, 255, 255, 1]);
  };
  const letra = (el, pseudo) => { const g = fundo(el), c = cor(estilo(el, pseudo).color); c[3] *= opacidade(el); const f = sobre(c, g); return { r: razao(f, g), cor: hex(f), fundo: hex(g) }; };
  const visivel = el => { const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1 && el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && !el.closest('.cdk-visually-hidden,.sr-only,.p-hidden-accessible'); };
  const desligado = el => !!el.closest('[disabled],.p-disabled,[aria-disabled=true]');
  const onde = el => {
    const alvo = el.closest('p-tag,p-badge,button,a,p-message,p-select,input,label,h1,h2,h3,small,th,td') || el;
    let tela = el; while (tela && !/^APP-/.test(tela.tagName)) tela = tela.parentElement;
    return (tela ? tela.tagName.toLowerCase() + ' ' : '') + alvo.tagName.toLowerCase() + [...alvo.classList].filter(c => !/^ng-|^p-ripple$|^p-component$/.test(c)).slice(0, 4).map(c => '.' + c).join('');
  };
  const rotulo = e => (e.innerText || e.getAttribute('aria-label') || e.id || e.placeholder || '').replace(/\s+/g, ' ').trim().slice(0, 32);

  const tudo = () => {
    const achados = [], etiquetas = [], vistos = new Set(); let lidos = 0;
    const junta = (tipo, minimo, t, m, el) => { lidos++; if (m.r < minimo) { const o = { tipo, t, ...m, minimo, desligado: desligado(el), onde: onde(el) }, k = JSON.stringify(o); if (!vistos.has(k)) { vistos.add(k); achados.push(o); } } };
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
      const t = w.currentNode.data.trim(), el = w.currentNode.parentElement;
      if (!t || !el || /^(SCRIPT|STYLE|OPTION)$/.test(el.tagName) || !visivel(el)) continue;
      const s = estilo(el), px = parseFloat(s.fontSize), grande = px >= 24 || (px >= 18.66 && +s.fontWeight >= 700), m = letra(el);
      const etiqueta = el.closest('.p-tag,.p-badge');
      if (etiqueta) etiquetas.push({ t: t.slice(0, 32), sentido: String(etiqueta.className).match(/p-(?:tag|badge)-(secondary|info|warn|success|danger|contrast)/)?.[1] ?? 'padrao', ...m });
      junta('texto', grande ? 3 : 4.5, t.slice(0, 40), m, el);
    }
    for (const el of document.querySelectorAll('.pi')) if (visivel(el)) junta('icone', 3, [...el.classList].find(c => /^pi-/.test(c)) ?? 'pi', letra(el), el);
    for (const el of document.querySelectorAll('input[placeholder],textarea[placeholder]')) if (visivel(el) && !el.value) junta('dica', 4.5, el.placeholder.slice(0, 30), letra(el, '::placeholder'), el);
    for (const el of document.querySelectorAll('.p-inputtext,.p-select,.p-multiselect,.p-textarea,.p-checkbox-box,.p-radiobutton-box,.p-toggleswitch-slider')) {
      if (!visivel(el) || el.parentElement.closest('.p-select,.p-multiselect')) continue;
      const s = estilo(el), fora = fundo(el.parentElement), dentro = fundo(el), borda = sobre(cor(s.borderTopColor), fora);
      const r = Math.max(parseFloat(s.borderTopWidth) ? razao(borda, fora) : 1, razao(dentro, fora));
      junta('borda', 3, [...el.classList].find(c => /^p-(inputtext|select|multiselect|textarea|checkbox-box|radiobutton-box|toggleswitch-slider)$/.test(c)), { r, cor: hex(borda), fundo: hex(fora) }, el);
    }
    return { achados, etiquetas, lidos };
  };
  const foco = () => {
    const e = document.activeElement; if (!e || e === document.body) return null;
    const alvo = e.closest('.p-select,.p-checkbox,.p-toggleswitch,.p-radiobutton') || e;
    const dentro = alvo.querySelector('.p-checkbox-box,.p-toggleswitch-slider,.p-radiobutton-box') || alvo, fora = fundo(alvo.parentElement);
    const marca = [e, alvo, dentro].map(x => estilo(x)).find(s => s.outlineStyle !== 'none' && parseFloat(s.outlineWidth));
    // Campo sem contorno usa a borda como marca de foco.
    const c = sobre(cor(marca ? marca.outlineColor : estilo(dentro).borderTopColor), fora);
    return { tipo: 'foco', t: rotulo(e), r: razao(c, fora), cor: hex(c), fundo: hex(fora), minimo: 3, desligado: false, onde: onde(e) };
  };
  const apertado = el => ({ tipo: 'apertado', t: rotulo(el), ...letra(el), minimo: 4.5, desligado: false, onde: onde(el) });
  window.__contraste = { tudo, foco, apertado };
}

const { chromium } = acharPlaywright();
const modoNaPagina = m => { document.documentElement.classList.toggle('app-dark', m === 'escuro'); document.activeElement?.blur(); };

async function abrir(login, falhar) {
  const navegador = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const ctx = await navegador.newContext({ viewport: { width: 1440, height: 900 }, baseURL: BASE });
  await ctx.addInitScript(j => localStorage.setItem('currentGameId', j), JOGO);
  await ctx.addInitScript(instalar);
  const problemas = [], guardadas = new Map();
  const p = await ctx.newPage();
  await p.goto(API + '/oauth2/authorization/google', { waitUntil: 'commit' });
  await p.goto(p.url() + '&login=' + login);
  await p.waitForURL(u => !/oauth2|callback/.test(u.pathname) && u.port !== new URL(API).port, { timeout: 15000 });
  const eu = await ctx.request.get(BASE + '/api/v1/usuarios/me');
  if (!eu.ok()) throw new Error(`login "${login}" não entrou: ${eu.status()}`);
  await p.close();
  await ctx.route(u => u.pathname.startsWith('/api/'), async rota => {
    const q = rota.request(), url = q.url();
    if (q.method() !== 'GET') return rota.abort();
    if (/text\/event-stream/.test(q.headers().accept ?? '')) return rota.continue();
    if (falhar && !/usuarios\/me|\/jogos(\/meus)?(\?|$)/.test(url)) return rota.fulfill({ status: 500, contentType: 'application/json', body: '{}' });
    if (guardadas.has(url)) return rota.fulfill(guardadas.get(url));
    try {
      const s = await rota.fetch(), r = { status: s.status(), headers: s.headers(), body: await s.body() };
      if (r.status === 429) problemas.push('limite de chamadas da API: ' + url); else if (r.status < 400) guardadas.set(url, r);
      await rota.fulfill(r);
    } catch { await rota.abort().catch(() => {}); }
  });
  return { navegador, ctx, problemas };
}

async function ir(p, tela, problemas) {
  const [url, ...passos] = tela.split('>>');
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.goto(url, { waitUntil: 'load' });
  await p.waitForFunction(() => document.body.innerText.length > 60 && !document.querySelector('[aria-busy=true],.p-skeleton,.p-progressspinner'), null, { timeout: 10000 }).catch(() => problemas.push('não terminou de carregar: ' + tela));
  await p.waitForTimeout(400);
  if (new URL(p.url()).pathname !== url.split('?')[0]) problemas.push(`${tela} abriu ${new URL(p.url()).pathname}`);
  for (const passo of passos) {
    const tipo = passo.slice(0, 3), v = passo.slice(4);
    const alvo = tipo === 'tab' ? p.getByRole('tab').nth(+v) : tipo === 'css' ? p.locator(v).first() : p.getByRole(tipo === 'mnu' ? 'menuitem' : 'button', { name: new RegExp(v, 'i') }).locator('visible=true').first();
    await alvo.click({ timeout: 5000 }).catch(() => problemas.push(`passo falhou: ${tela} (${passo})`));
    await p.waitForTimeout(700);
  }
}

async function medirGrupo(nome, login, telas) {
  const { navegador, ctx, problemas } = await abrir(login, nome === 'falha');
  const leituras = [], fila = [...telas];
  const guardar = (tela, larg, modo, r) => leituras.push({ grupo: nome, tela, larg, modo, ...r });
  const trabalhar = async () => {
    const p = await ctx.newPage();
    for (let tela = fila.shift(); tela; tela = fila.shift()) {
      try {
        await ir(p, tela, problemas);
        // Sem isto a leitura pega a cor no meio da troca de claro para escuro.
        await p.addStyleTag({ content: '*, *::before, *::after { transition: none !important; }' });
        for (const larg of nome === 'foco' ? [1440] : [1440, 390]) for (const modo of ['claro', 'escuro']) {
          await p.setViewportSize({ width: larg, height: larg === 390 ? 844 : 900 });
          await p.evaluate(modoNaPagina, modo);
          await p.waitForTimeout(300);
          guardar(tela, larg, modo, nome === 'foco' ? await focoEToque(p) : await p.evaluate(() => window.__contraste.tudo()));
          if (PRINTS) await p.screenshot({ path: path.join(SAIDA, `${nome}${tela.replace(/\W+/g, '_').slice(0, 90)}-${larg}-${modo}.png`), fullPage: true });
        }
      } catch (e) { problemas.push(`${tela}: ${String(e).split('\n')[0]}`); }
    }
  };
  // Só uma página por navegador tem o foco de verdade.
  await Promise.all(nome === 'foco' ? [trabalhar()] : [trabalhar(), trabalhar()]);
  await navegador.close();
  return { leituras, problemas };
}

async function focoEToque(p) {
  const achados = [], vistos = new Set(); let lidos = 0;
  const junta = o => { if (!o) return; const k = o.tipo + o.onde + o.fundo; if (vistos.has(k)) return; vistos.add(k); lidos++; if (o.r < o.minimo) achados.push(o); };
  for (let i = 0; i < 30; i++) { await p.keyboard.press('Tab'); await p.waitForTimeout(220); junta(await p.evaluate(() => window.__contraste.foco())); }
  const classes = new Set();
  for (const b of await p.$$('button.p-button')) {
    const classe = await b.evaluate(e => (e.closest('app-faixa,app-header') ? 'verde ' : '') + e.className);
    if (classes.has(classe) || !(await b.isVisible()) || !(await b.isEnabled())) continue;
    classes.add(classe);
    if (!(await b.hover({ timeout: 700 }).then(() => true, () => false))) continue;
    await p.mouse.down(); await p.waitForTimeout(350);
    junta(await b.evaluate(e => window.__contraste.apertado(e)));
    await p.mouse.move(2, 890); await p.mouse.up(); // solta fora: não aciona o botão
  }
  return { achados, etiquetas: [], lidos };
}

fs.mkdirSync(SAIDA, { recursive: true });
const rotas = args.flatMap((a, i) => (a === '--rota' ? [args[i + 1]] : []));
const grupo = opcao('grupo');
if (grupo && !GRUPOS[grupo]) throw new Error(`Grupo "${grupo}" não existe. Use: ${Object.keys(GRUPOS).join(', ')}`);
// Foco usa um navegador por tela; os outros grupos vão em lotes de até 10 telas. Os mais demorados primeiro.
const lotes = (nome, telas, n = nome === 'foco' ? 1 : 10) => Array.from({ length: Math.ceil(telas.length / n) }, (_, i) => telas.slice(i * n, (i + 1) * n));
const pedidos = rotas.length
  ? [['avulso', [opcao('login', 'mestre'), rotas]]]
  : Object.entries(GRUPOS).filter(([n]) => !grupo || n === grupo).flatMap(([n, [login, telas]]) => lotes(n, telas).map(l => [n, [login, l]])).sort(([a], [b]) => (b === 'foco') - (a === 'foco'));
const inicio = Date.now(), leituras = [], problemas = [];
// Cinco navegadores por vez, para não pesar na máquina nem no limite da API.
await Promise.all([0, 1, 2, 3, 4].map(async () => {
  for (let g = pedidos.shift(); g; g = pedidos.shift()) {
    const [nome, [login, telas]] = g;
    try { const r = await medirGrupo(nome, login, telas); leituras.push(...r.leituras); problemas.push(...r.problemas.map(x => `[${nome}] ${x}`)); } catch (e) { problemas.push(`[${nome}] ${String(e).split('\n')[0]}`); }
  }
}));

const juntar = filtro => {
  const m = new Map();
  for (const l of leituras) for (const a of l.achados.filter(filtro)) {
    const k = [l.modo, a.tipo, a.cor, a.fundo, a.tipo === 'borda' ? '' : a.onde].join('|'), g = m.get(k) ?? { modo: l.modo, ...a, textos: new Set(), telas: new Set() };
    g.textos.add(a.t); g.telas.add(l.tela); m.set(k, g);
  }
  return [...m.values()].sort((a, b) => a.r - b.r);
};
const linha = g => `${g.r.toFixed(2).padStart(5)} (mín. ${g.minimo}) ${g.modo.padEnd(6)} ${g.tipo.padEnd(8)} ${g.cor} em ${g.fundo}  ${g.onde}  «${[...g.textos].slice(0, 3).join('» «')}»  ${[...g.telas].slice(0, 2).join(' ')}${g.telas.size > 2 ? ` e mais ${g.telas.size - 2}` : ''}`;
const reprovados = juntar(a => !a.desligado), desligados = juntar(a => a.desligado);
const etiquetas = new Map();
for (const l of leituras) for (const e of l.etiquetas) { const k = `${l.modo.padEnd(6)} ${e.sentido.padEnd(9)} ${e.cor} em ${e.fundo} ${e.r.toFixed(2)}`; etiquetas.set(k, (etiquetas.get(k) ?? new Set()).add(e.t)); }

fs.writeFileSync(path.join(SAIDA, 'contraste.json'), JSON.stringify(leituras, null, 1));
const bloco = (t, l) => `\n${t} (${l.length})\n${l.join('\n') || 'nenhum'}`;
console.log(bloco('REPROVADOS', reprovados.map(linha)));
console.log(bloco('DESLIGADOS, só informação', desligados.map(linha)));
console.log(bloco('ETIQUETAS', [...etiquetas].sort().map(([k, t]) => `${k}  ${[...t].slice(0, 8).join(', ')}`)));
console.log(bloco('PROBLEMAS DA MEDIÇÃO', problemas));
console.log(`\n${leituras.length} leituras de tela, ${leituras.reduce((s, l) => s + l.lidos, 0)} itens, ${Math.round((Date.now() - inicio) / 1000)} s. Detalhe: ${path.join(SAIDA, 'contraste.json')}`);
process.exitCode = problemas.length || !leituras.length ? 2 : reprovados.length ? 1 : 0;
