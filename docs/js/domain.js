// js/domain.js
// Regras de negócio do PWA. As validações espelham util/Entrada.java e o formato
// continua na chave "pedidos-v1", agora com uma lista de itens por pedido
// (frango, carne e outros). Pedidos antigos com tipo/quantidade únicos são
// convertidos na leitura, e o backup versão 2 ainda lê os backups versão 1.

export const CHAVE = 'pedidos-v1'
export const OBS_PADRAO = 'Sem observações'
export const TIPOS = {
  F: {
    id: 'F',
    rotulo: 'Frango',
    unidade: 'un',
    curto: 'Frango',
    classe: 'frango',
    icone: '🍗',
    descricao: 'por unidade',
  },
  C: {
    id: 'C',
    rotulo: 'Carne assada',
    unidade: 'kg',
    curto: 'Carne',
    classe: 'carne',
    icone: '🥩',
    descricao: 'por peso',
  },
  O: {
    id: 'O',
    rotulo: 'Outros',
    unidade: 'un',
    curto: 'Outros',
    classe: 'outros',
    icone: '📦',
    descricao: 'produto e peso',
  },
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

// ------------------------------------------------------------------ itens

/**
 * Lista de itens de um pedido, aceitando também o formato antigo {tipo, qtd}.
 * É a única porta de entrada para exibir/filtrar/somar pedidos, então dados
 * antigos continuam funcionando mesmo antes de serem regravados.
 */
export function itensDoPedido(pedido) {
  if (Array.isArray(pedido?.itens) && pedido.itens.length) return pedido.itens
  if (pedido && TIPOS[pedido.tipo] && Number(pedido.qtd) > 0) {
    return [
      {
        tipo: pedido.tipo,
        qtd: Number(pedido.qtd),
        ...(pedido.tipo === 'O' ? { produto: String(pedido.produto ?? '') } : {}),
      },
    ]
  }
  return []
}

export function temTipo(pedido, tipo) {
  return tipo === 'todos' || itensDoPedido(pedido).some(item => item.tipo === tipo)
}

/** Junta itens do mesmo tipo; em Outros, só junta o mesmo produto. */
export function consolidarItens(itens) {
  const mapa = new Map()
  const ordem = []

  for (const item of itens) {
    const chave = item.tipo === 'O' ? `O|${normalizar(item.produto)}` : item.tipo
    const existente = mapa.get(chave)
    if (existente) {
      existente.qtd += Number(item.qtd)
    } else {
      mapa.set(chave, { ...item, qtd: Number(item.qtd) })
      ordem.push(chave)
    }
  }

  return ordem.map(chave => mapa.get(chave))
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

export function validarProduto(valor) {
  const produto = String(valor ?? '').trim()
  if (produto.length > 120) falhar('O produto/peso deve ter no máximo 120 caracteres.')
  return produto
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

function itemSalvo(item) {
  if (!item || typeof item !== 'object' || !TIPOS[item.tipo]) return null
  const qtd = Number(item.qtd)
  if (!(qtd > 0) || qtd > 999) return null
  const normalizado = { tipo: item.tipo, qtd }
  if (item.tipo === 'O') normalizado.produto = String(item.produto ?? '').trim()
  return normalizado
}

function pedidoSalvo(p) {
  if (!p || typeof p !== 'object') return null
  if (typeof p.id !== 'string' || !p.id) return null
  const itens = itensDoPedido(p).map(itemSalvo).filter(Boolean)
  if (!itens.length) return null
  return {
    id: p.id,
    nome: String(p.nome ?? '').trim(),
    tel: String(p.tel ?? '').replace(/\D/g, ''),
    data: String(p.data ?? ''),
    hora: String(p.hora ?? ''),
    obs: String(p.obs ?? '').trim() || OBS_PADRAO,
    retirado: Boolean(p.retirado),
    itens,
  }
}

export function carregarPedidos() {
  try {
    const bruto = JSON.parse(localStorage.getItem(CHAVE))
    if (!Array.isArray(bruto)) return []
    return bruto.map(pedidoSalvo).filter(Boolean)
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
  return JSON.stringify({ versao: 2, pedidos }, null, 1)
}

function itemBackup(item) {
  if (!item || typeof item !== 'object' || !TIPOS[item.tipo]) return null
  try {
    const qtd = item.tipo === 'C' ? validarPeso(item.qtd) : validarUnidades(item.qtd)
    if (item.tipo === 'O') {
      return { tipo: item.tipo, qtd, produto: validarProduto(item.produto) }
    }
    return { tipo: item.tipo, qtd }
  } catch {
    return null
  }
}

/** Lê backup versão 1 (tipo/qtd) ou versão 2 (itens), sempre normalizado. */
export function lerBackup(texto) {
  let json
  try {
    json = JSON.parse(texto)
  } catch {
    falhar('Arquivo de backup inválido.')
  }

  const lista = Array.isArray(json) ? json : json?.pedidos
  if (!Array.isArray(lista)) falhar('Arquivo de backup inválido.')

  if (!Array.isArray(json)) {
    const versao = json?.versao
    if (versao !== undefined && versao !== 1 && versao !== 2) {
      falhar(`Versão de backup não suportada: ${versao}.`)
    }
  }

  try {
    const vistos = new Set()
    return lista
      .map(p => {
        if (!p || typeof p !== 'object') falhar('Pedido inválido no backup.')
        if (typeof p.id !== 'string' || !p.id) falhar('Pedido sem identificador.')
        if (typeof p.nome !== 'string' || !p.nome.trim()) falhar('Pedido sem nome.')

        const itens = consolidarItens(
          itensDoPedido(p).map(item => {
            const validado = itemBackup(item)
            if (!validado) falhar(`Item inválido no pedido de ${p.nome}.`)
            return validado
          }),
        )
        if (!itens.length) falhar(`Pedido de ${p.nome} sem itens.`)

        for (const item of itens) {
          try {
            if (item.tipo === 'C') validarPeso(item.qtd)
            else validarUnidades(item.qtd)
          } catch {
            falhar(`A soma das quantidades do pedido de ${p.nome} passou do limite.`)
          }
        }

        return {
          id: p.id,
          nome: p.nome.trim(),
          tel: String(p.tel ?? '').replace(/\D/g, ''),
          data: validarData(p.data),
          hora: validarHora(p.hora),
          obs: String(p.obs ?? '').trim() || OBS_PADRAO,
          retirado: Boolean(p.retirado),
          itens,
        }
      })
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
    case 'editar': {
      if (!estado.some(p => p.id === acao.pedido.id)) return estado
      return estado.map(p =>
        p.id === acao.pedido.id
          ? { ...acao.pedido, id: p.id, retirado: p.retirado }
          : p,
      )
    }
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
    .filter(p => temTipo(p, filtros.tipo))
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
  const totais = { frango: 0, carne: 0, outros: 0 }

  for (const pedido of pendentes) {
    for (const item of itensDoPedido(pedido)) {
      const qtd = Number(item.qtd)
      if (!(qtd > 0)) continue
      if (item.tipo === 'F') totais.frango += qtd
      else if (item.tipo === 'C') totais.carne += qtd
      else if (item.tipo === 'O') totais.outros += qtd
    }
  }

  return {
    ...totais,
    pendentes: pendentes.length,
    retirados: doDia.length - pendentes.length,
    total: doDia.length,
  }
}

export function pedidosAntigos(pedidos, hoje) {
  return pedidos.filter(p => p.retirado && p.data < hoje)
}
