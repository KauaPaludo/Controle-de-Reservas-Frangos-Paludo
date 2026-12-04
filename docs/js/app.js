// js/app.js
// Casca do aplicativo: cabeçalho, filtros/lista e ações de backup.
// Filtros ficam aqui porque o resumo e a lista derivam do mesmo estado.
import { html } from './html.js'
import {
  calcularTotais,
  contar,
  filtrarPedidos,
  hojeISO,
  lerBackup,
  normalizar,
  pedidosAntigos,
  serializarBackup,
  temTipo,
} from './domain.js'
import { useAvisos, useConfirmacao, useDebounce, useDiaAtual, usePedidos } from './estado.js'
import { FormularioPedido } from './formulario.js'
import { SecaoPedidos } from './lista.js'

const { useEffect, useMemo, useRef, useState } = React

function filtrosPadrao(dia) {
  return { dia, todosOsDias: false, status: 'pendentes', tipo: 'todos', busca: '' }
}

export function App() {
  const { pedidos, excluirVarios, importar } = usePedidos()
  const avisar = useAvisos()
  const confirmar = useConfirmacao()
  const diaAtual = useDiaAtual()
  const arquivoRef = useRef(null)

  const [filtros, setFiltros] = useState(() => filtrosPadrao(diaAtual))
  const buscaAdiada = useDebounce(filtros.busca, 250)

  // Se o app ficar aberto na virada do dia, o filtro acompanha a data nova.
  const diaAnterior = useRef(diaAtual)
  useEffect(() => {
    const antes = diaAnterior.current
    diaAnterior.current = diaAtual
    if (antes === diaAtual) return
    setFiltros(atual => (atual.dia === antes ? { ...atual, dia: diaAtual } : atual))
  }, [diaAtual])

  const aoMudar = mudanca => setFiltros(atual => ({ ...atual, ...mudanca }))
  const aoLimpar = () => setFiltros(filtrosPadrao(diaAtual))

  const outrosFiltrosAtivos =
    filtros.todosOsDias ||
    filtros.dia !== diaAtual ||
    filtros.status !== 'pendentes' ||
    filtros.busca.trim() !== ''
  const filtrosAtivos = outrosFiltrosAtivos || filtros.tipo !== 'todos'

  // Sem virtualização: a lista do dia é curta e cabe inteira na tela do tablet.
  const lista = useMemo(
    () =>
      filtrarPedidos(pedidos, {
        dia: filtros.dia,
        todosOsDias: filtros.todosOsDias,
        status: filtros.status,
        tipo: filtros.tipo,
        busca: buscaAdiada,
      }),
    [pedidos, filtros.dia, filtros.todosOsDias, filtros.status, filtros.tipo, buscaAdiada],
  )

  const totais = useMemo(
    () => calcularTotais(pedidos, filtros.todosOsDias ? null : filtros.dia),
    [pedidos, filtros.dia, filtros.todosOsDias],
  )

  // Só filtro de status escondendo pedidos já retirados? Então o vazio precisa
  // dizer isso e oferecer "Ver retirados" em vez de sugerir que não há nada.
  const retiradosOcultos = useMemo(() => {
    if (lista.length || filtros.status !== 'pendentes' || !pedidos.length) return false
    const dia = filtros.todosOsDias ? null : filtros.dia
    const busca = normalizar(buscaAdiada)
    return pedidos.some(
      p =>
        p.retirado &&
        (!dia || p.data === dia) &&
        temTipo(p, filtros.tipo) &&
        (!busca || normalizar(p.nome).includes(busca)),
    )
  }, [
    pedidos,
    lista.length,
    filtros.status,
    filtros.dia,
    filtros.todosOsDias,
    filtros.tipo,
    buscaAdiada,
  ])

  function exportar() {
    const url = URL.createObjectURL(
      new Blob([serializarBackup(pedidos)], { type: 'application/json' }),
    )
    const link = document.createElement('a')
    link.href = url
    link.download = `pedidos-${hojeISO()}.json`
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
    avisar('Backup salvo na pasta de downloads.')
  }

  async function importarArquivo(evento) {
    const arquivo = evento.target.files?.[0]
    evento.target.value = ''
    if (!arquivo) return
    if (arquivo.size > 5 * 1024 * 1024) {
      avisar('Arquivo muito grande para ser um backup de pedidos.', 'erro')
      return
    }

    try {
      const novos = lerBackup(await arquivo.text())
      const existentes = new Set(pedidos.map(p => p.id))
      const adicionar = novos.filter(p => !existentes.has(p.id))
      if (!adicionar.length) {
        avisar('Todos os pedidos desse backup já estão na lista.')
        return
      }

      const confirmado = await confirmar({
        titulo: 'Restaurar backup',
        texto: `Adicionar ${contar(adicionar.length, 'pedido', 'pedidos')} do arquivo? Os pedidos atuais são mantidos.`,
        rotuloConfirmar: 'Restaurar',
      })
      if (!confirmado) return
      if (importar(adicionar)) {
        avisar(`${contar(adicionar.length, 'pedido restaurado', 'pedidos restaurados')}.`)
      }
    } catch (erro) {
      avisar(erro.message || 'Arquivo de backup inválido.', 'erro')
    }
  }

  async function limparAntigos() {
    const antigos = pedidosAntigos(pedidos, diaAtual)
    if (!antigos.length) {
      avisar('Não há pedidos retirados de dias anteriores.')
      return
    }

    const confirmado = await confirmar({
      titulo: 'Limpar pedidos antigos',
      texto: `Apagar ${contar(antigos.length, 'pedido já retirado', 'pedidos já retirados')} de dias anteriores? Pedidos pendentes e os de hoje não são apagados. Salve um backup antes se quiser guardar o histórico.`,
      rotuloConfirmar: 'Apagar',
      perigo: true,
    })
    if (!confirmado) return
    if (excluirVarios(antigos.map(p => p.id))) {
      avisar(`${contar(antigos.length, 'pedido antigo apagado', 'pedidos antigos apagados')}.`)
    }
  }

  return html`
    <header className="topo">
      <div className="marca">
        <span className="marca__icone" aria-hidden="true">🍗</span>
        <div>
          <h1>Pedidos de retirada</h1>
          <p>Frangos Paludo</p>
        </div>
      </div>

      <div className="topo__acoes">
        <button type="button" className="botao" onClick=${exportar}>Salvar backup</button>
        <button type="button" className="botao" onClick=${() => arquivoRef.current?.click()}>
          Restaurar backup
        </button>
        <button type="button" className="botao botao--fantasma" onClick=${limparAntigos}>
          Limpar antigos
        </button>
        <input
          ref=${arquivoRef}
          type="file"
          accept=".json,application/json"
          aria-label="Escolher arquivo de backup para restaurar"
          className="apenas-leitor"
          onChange=${importarArquivo}
        />
      </div>
    </header>

    <main className="layout">
      <${FormularioPedido} diaAtual=${diaAtual} />

      <${SecaoPedidos}
        filtros=${filtros}
        aoMudar=${aoMudar}
        aoLimpar=${aoLimpar}
        filtrosAtivos=${filtrosAtivos}
        outrosFiltrosAtivos=${outrosFiltrosAtivos}
        dia=${filtros.dia}
        lista=${lista}
        totais=${totais}
        totalGeral=${pedidos.length}
        temRetiradosOcultos=${retiradosOcultos}
      />
    </main>

    <footer className="rodape">
      Os pedidos ficam salvos neste navegador. Use <strong>Salvar backup</strong> de vez em quando
      para guardar uma cópia em arquivo.
    </footer>
  `
}
