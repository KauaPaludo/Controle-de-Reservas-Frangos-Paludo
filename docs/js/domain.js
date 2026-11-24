// js/domain.js
// Regras de negócio do PWA. As validações espelham util/Entrada.java e o formato
// salvo é o mesmo de antes (chave "pedidos-v1"), para não perder os pedidos que já
// estão no tablet nem invalidar os backups antigos.

export const CHAVE = 'pedidos-v1'
export const OBS_PADRAO = 'Sem observações'
export const TIPOS = {
  F: { id: 'F', rotulo: 'Frango', unidade: 'un', curto: 'Frango' },
  C: { id: 'C', rotulo: 'Carne assada', unidade: 'kg', curto: 'Carne' },
}

// ------------------------------------------------------------------ datas

/** Data de hoje no fuso local, em aaaa-mm-dd (não usa toISOString, que é UTC). */
export function hojeISO(base = new Date()) {
  const ano = base.getFullYear()
  const mes = String(base.getMonth() + 1).padStart(2, '0')
  const dia = String(base.getDate()).padStart(2, '0')
  return `${ano}-${mes}-${dia}`
}

/** Converte aaaa-mm-dd em Date local (evita o deslocamento de fuso do ISO). */
export function dataLocal(iso) {
  const [ano, mes, dia] = iso.split('-').map(Number)
  return new Date(ano, mes - 1, dia)
}

export function paraBR(iso) {
  return iso ? iso.split('-').reverse().join('/') : ''
}

const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']

/** "ter, 25/11" — ajuda a conferir a data de relance no tablet. */
export function dataCurta(iso) {
  if (!iso) return ''
  return `${DIAS[dataLocal(iso).getDay()]}, ${iso.slice(8, 10)}/${iso.slice(5, 7)}`
}

export function dataPorExtenso(iso) {
  return iso ? `${DIAS[dataLocal(iso).getDay()]}, ${paraBR(iso)}` : 'todos os dias'
}

// ------------------------------------------------------------------ formatação

export function formatarQuantidade(tipo, quantidade) {
  if (tipo === 'C') {
    return `${Number(quantidade).toLocaleString('pt-BR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} kg`
  }
  return `${Number(quantidade).toLocaleString('pt-BR', {
    maximumFractionDigits: 1,
  })} un`
}

export function formatarTelefone(digitos) {
  if (!digitos) return ''
  const m = String(digitos).match(/^(\d{2})(\d{4,5})(\d{4})$/)
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : String(digitos)
}

/** Remove acentos e caixa para a busca ("joao" encontra "João"). */
export function normalizar(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

export function novoId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
}

/** "1 pedido" / "3 pedidos" — evita o "(s)" que aparece no meio das frases. */
export function contar(quantidade, singular, plural = `${singular}s`) {
  return `${quantidade} ${quantidade === 1 ? singular : plural}`
}

// ------------------------------------------------------------------ validação

function falhar(mensagem) {
  throw new Error(mensagem)
}

export function validarNome(valor) {
  const nome = String(valor ?? '').trim()
  if (!nome) falhar('Informe o nome do cliente.')
  if (nome.length > 80) falhar('O nome deve ter no máximo 80 caracteres.')
  return nome
}

export function validarTelefone(valor) {
  const digitos = String(valor ?? '').replace(/\D/g, '')
  if (digitos && digitos.length !== 10 && digitos.length !== 11) {
    falhar('Telefone inválido. Use DDD + número (10 ou 11 dígitos) ou deixe em branco.')
  }
  return digitos
}

function numero(valor, mensagem) {
  const texto = String(valor ?? '').trim().replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(texto)) falhar(mensagem)
  const n = Number(texto)
  if (!(n > 0) || n > 999) falhar(mensagem)
  return n
}

export function validarPeso(valor) {
  return numero(valor, 'Peso inválido. Digite o peso em kg, por exemplo 1,5.')
}

export function validarUnidades(valor) {
  const n = numero(valor, 'Quantidade inválida. Use números inteiros ou meios, por exemplo 1, 1,5 ou 2.')
  if ((n * 2) % 1 !== 0) {
    falhar('Quantidade inválida. Use números inteiros ou meios, por exemplo 1, 1,5 ou 2.')
  }
  return n
}

export function validarData(valor) {
  const iso = String(valor ?? '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) falhar('Informe a data de retirada.')
  const [ano, mes, dia] = iso.split('-').map(Number)
  const data = new Date(ano, mes - 1, dia)
  const existe =
    data.getFullYear() === ano && data.getMonth() === mes - 1 && data.getDate() === dia
  if (!existe) falhar('Data inválida.')
  return iso
}

export function validarHora(valor) {
  const hora = String(valor ?? '').trim()
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) {
    falhar('Informe o horário de retirada (HH:mm).')
  }
  return hora
}

export function validarObservacao(valor) {
  const obs = String(valor ?? '').trim()
  if (obs.length > 300) falhar('A observação deve ter no máximo 300 caracteres.')
  return obs || OBS_PADRAO
}

// ------------------------------------------------------------------ persistência

export function carregarPedidos() {
  try {
    const bruto = JSON.parse(localStorage.getItem(CHAVE))
    return Array.isArray(bruto) ? bruto : []
  } catch {
    return []
  }
}

/**
 * Grava e devolve false quando o navegador recusa (cota cheia / modo privado).
 * Quem chama trata o false sem alterar a tela, então o pedido nunca "some".
 */
export function salvarPedidos(pedidos) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(pedidos))
    return true
  } catch {
    return false
  }
}

export function serializarBackup(pedidos) {
  return JSON.stringify({ versao: 1, pedidos }, null, 1)
}

function pedidoValido(p) {
  return (
    p &&
    typeof p.id === 'string' &&
    p.id !== '' &&
    typeof p.nome === 'string' &&
    p.nome.trim() !== '' &&
    /^\d{4}-\d{2}-\d{2}$/.test(p.data) &&
    /^\d{2}:\d{2}$/.test(p.hora) &&
    (p.tipo === 'F' || p.tipo === 'C') &&
    Number(p.qtd) > 0
  )
}

/** Lê um backup (formato novo {versao, pedidos} ou lista antiga) já normalizado. */
export function lerBackup(texto) {
  let json
  try {
    json = JSON.parse(texto)
  } catch {
    falhar('Arquivo de backup inválido.')
  }
  const lista = Array.isArray(json) ? json : json?.pedidos
  if (!Array.isArray(lista) || !lista.every(pedidoValido)) {
    falhar('Arquivo de backup inválido.')
  }
  try {
    const vistos = new Set()
    return lista
      .map(p => ({
        id: p.id,
        nome: String(p.nome).trim(),
        tel: String(p.tel ?? '').replace(/\D/g, ''),
        tipo: p.tipo,
        data: validarData(p.data),
        hora: validarHora(p.hora),
        qtd: Number(p.qtd),
        obs: String(p.obs ?? '').trim() || OBS_PADRAO,
        retirado: Boolean(p.retirado),
      }))
      // Um backup com id repetido criaria duas linhas com a mesma key no React.
      .filter(p => {
        if (vistos.has(p.id)) return false
        vistos.add(p.id)
        return true
      })
  } catch (erro) {
    falhar(`Arquivo de backup inválido: ${erro.message}`)
  }
}

// ------------------------------------------------------------------ estado derivado

export function pedidoReducer(estado, acao) {
  switch (acao.type) {
    case 'adicionar':
      return [...estado, acao.pedido]
    case 'alternar':
      return estado.map(p => (p.id === acao.id ? { ...p, retirado: !p.retirado } : p))
    case 'excluir':
      return estado.filter(p => p.id !== acao.id)
    case 'excluirVarios': {
      const remover = new Set(acao.ids)
      return estado.filter(p => !remover.has(p.id))
    }
    case 'importar':
      return acao.pedidos.length ? [...estado, ...acao.pedidos] : estado
    case 'substituir':
      return acao.pedidos
    default:
      return estado
  }
}

export function filtrarPedidos(pedidos, filtros) {
  const dia = filtros.todosOsDias ? null : filtros.dia
  const busca = normalizar(filtros.busca)

  return pedidos
    .filter(p => !dia || p.data === dia)
    .filter(p => {
      if (filtros.status === 'pendentes') return !p.retirado
      if (filtros.status === 'retirados') return p.retirado
      return true
    })
    .filter(p => filtros.tipo === 'todos' || p.tipo === filtros.tipo)
    .filter(p => !busca || normalizar(p.nome).includes(busca))
    .sort(
      (a, b) =>
        Number(a.retirado) - Number(b.retirado) ||
        String(a.data).localeCompare(String(b.data)) ||
        String(a.hora).localeCompare(String(b.hora)) ||
        String(a.nome).localeCompare(String(b.nome), 'pt-BR'),
    )
}

/** "Falta preparar" considera só o dia escolhido e só pedidos pendentes. */
export function calcularTotais(pedidos, dia) {
  const doDia = pedidos.filter(p => !dia || p.data === dia)
  const pendentes = doDia.filter(p => !p.retirado)
  const soma = tipo =>
    pendentes.filter(p => p.tipo === tipo).reduce((total, p) => total + Number(p.qtd), 0)

  return {
    frango: soma('F'),
    carne: soma('C'),
    pendentes: pendentes.length,
    retirados: doDia.length - pendentes.length,
    total: doDia.length,
  }
}

export function pedidosAntigos(pedidos, hoje) {
  return pedidos.filter(p => p.retirado && p.data < hoje)
}
