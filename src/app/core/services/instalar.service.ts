import { Injectable, computed, signal } from '@angular/core';

/** Evento do Chrome, fora dos tipos do DOM. */
interface PedidoDeInstalacao extends Event {
  prompt(): Promise<unknown>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export const CHAVE_DISPENSA = 'instalar-dispensado';
const DISPENSA_MS = 30 * 24 * 60 * 60 * 1000;

/** Só celular e tablet. O iPad se apresenta como Mac, mas tem tela de toque. */
export function aparelho(): 'android' | 'iphone' | 'computador' {
  const agente = navigator.userAgent;
  if (/Android/i.test(agente)) return 'android';
  if (/iPhone|iPad|iPod/.test(agente) || (/Macintosh/.test(agente) && navigator.maxTouchPoints > 1)) return 'iphone';
  return 'computador';
}

/** Navegador aberto dentro de outro app não tem "Adicionar à Tela de Início". */
const iphoneQueInstala = () => /Safari/.test(navigator.userAgent) && !/FBAN|FBAV|Instagram|Line\//.test(navigator.userAgent);

const abertoInstalado = () =>
  globalThis.matchMedia?.('(display-mode: standalone)').matches === true
  || (navigator as Navigator & { standalone?: boolean }).standalone === true;

function lerDispensa(): boolean {
  try {
    return Date.now() - Number(localStorage.getItem(CHAVE_DISPENSA) ?? 0) < DISPENSA_MS;
  } catch {
    return false;
  }
}

/** Instalar o site no celular como aplicativo. */
@Injectable({ providedIn: 'root' })
export class InstalarService {
  private readonly pedido = signal<PedidoDeInstalacao | null>(null);
  private readonly dispensado = signal(lerDispensa());
  private readonly jaInstalou = signal(false);

  /** Aberto como aplicativo. Instalar pelo navegador não muda a aba em que se está. */
  readonly instalado = signal(abertoInstalado()).asReadonly();
  /** Passo a passo do iPhone, que não tem janela de instalação. */
  readonly passosAbertos = signal(false);

  /** Como dá para instalar agora; `null` não mostra nada que não funcione. */
  readonly modo = computed<'sistema' | 'iphone' | null>(() => {
    if (this.instalado() || this.jaInstalou()) return null;
    if (this.pedido()) return 'sistema';
    return aparelho() === 'iphone' && iphoneQueInstala() ? 'iphone' : null;
  });

  readonly convidar = computed(() => this.modo() !== null && !this.dispensado());

  /** Na abertura do app: o navegador oferece a instalação uma vez, e cedo. */
  iniciar(): void {
    window.addEventListener('beforeinstallprompt', (evento) => {
      // No computador a oferta do navegador fica como está
      if (aparelho() === 'computador') return;
      evento.preventDefault();
      this.pedido.set(evento as PedidoDeInstalacao);
    });
    window.addEventListener('appinstalled', () => {
      this.pedido.set(null);
      this.jaInstalou.set(true);
    });
  }

  async instalar(): Promise<void> {
    const pedido = this.pedido();
    if (!pedido) {
      if (this.modo() === 'iphone') this.passosAbertos.set(true);
      return;
    }
    // Cada evento abre a janela uma vez só
    this.pedido.set(null);
    try {
      await pedido.prompt();
      if ((await pedido.userChoice).outcome === 'dismissed') this.dispensar();
    } catch {
      // O navegador recusou abrir: o convite some e volta quando ele oferecer de novo
    }
  }

  dispensar(): void {
    this.dispensado.set(true);
    try {
      localStorage.setItem(CHAVE_DISPENSA, String(Date.now()));
    } catch {
      // Sem armazenamento, a escolha vale até fechar o app
    }
  }
}
