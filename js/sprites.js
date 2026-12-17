// Imagens prontas em memória: o que não muda de frame para frame (painéis, brilhos, sombras
// desfocadas, títulos, botões) é desenhado uma vez num canvas escondido e depois só se copia.
// Copiar uma imagem é muito mais barato do que voltar a calcular sombras e gradientes.

const cache = new Map();
const BUDGET = 64 * 1024 * 1024; // ~64 MB de píxeis no máximo; se passar, saem as imagens usadas há mais tempo
let bytes = 0;

/** Devolve o canvas guardado com esta chave, ou desenha-o agora com paint(g) em coordenadas locais.
 *  opaque = imagem sem transparência (copia-se mais depressa; usar só se pintar o retângulo todo). */
export function sprite(key, w, h, pad, paint, opaque = false) {
  let c = cache.get(key);
  if (c) { // vai para o fim da fila (= usada agora)
    cache.delete(key);
    cache.set(key, c);
    return c;
  }
  c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w + pad * 2));
  c.height = Math.max(1, Math.ceil(h + pad * 2));
  const size = c.width * c.height * 4;
  for (const [k, old] of cache) { // tira as mais antigas até caber
    if (bytes + size <= BUDGET) break;
    cache.delete(k);
    bytes -= old.width * old.height * 4;
  }
  const g = c.getContext('2d', { alpha: !opaque });
  g.translate(pad, pad);
  paint(g);
  c.pad = pad;
  cache.set(key, c);
  bytes += size;
  return c;
}

/** Copia o sprite para o ecrã com o canto (x, y) da parte útil no sítio certo. */
export function blit(ctx, c, x, y) {
  ctx.drawImage(c, Math.round(x) - c.pad, Math.round(y) - c.pad);
}

/** Só a sombra/brilho de uma forma (sem a forma por cima): para fazer brilhos que pulsam com globalAlpha. */
export function glowOnly(g, color, blur, shape) {
  g.save();
  g.shadowColor = color;
  g.shadowBlur = blur;
  g.shadowOffsetX = 10000;
  g.translate(-10000, 0);
  shape(g);
  g.restore();
}

/** Copia só a moldura de um sprite (as margens com o brilho), para quando o meio fica tapado por um painel. */
export function blitRing(ctx, c, x, y, inset) {
  const p = c.pad;
  const cw = c.width;
  const ch = c.height;
  const t = p + inset;
  const dx = Math.round(x) - p;
  const dy = Math.round(y) - p;
  const part = (sx, sy, sw, sh) => ctx.drawImage(c, sx, sy, sw, sh, dx + sx, dy + sy, sw, sh);
  part(0, 0, cw, t);
  part(0, ch - t, cw, t);
  part(0, t, t, ch - 2 * t);
  part(cw - t, t, t, ch - 2 * t);
}

/** Para depuração: quantas imagens estão guardadas e quanta memória ocupam. */
export const spriteStats = () => ({ count: cache.size, mb: +(bytes / 1048576).toFixed(1) });
