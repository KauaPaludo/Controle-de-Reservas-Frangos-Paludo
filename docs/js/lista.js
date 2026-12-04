// js/lista.js
// Filtros, resumo do dia e lista de pedidos. A linha é memoizada e só re-renderiza
// quando o pedido ou os callbacks mudam; a ordenação e os totais usam useMemo no App.
import { html } from './html.js'
import {
  OBS_PADRAO,
  TIPOS,
  contar,
  dataCurta,
  dataPorExtenso,
  formatarQuantidade,
  formatarTelefone,
  itensDoPedido,
  paraBR,
} from './domain.js'
import { useAvisos, useConfirmacao, usePedidos } from './estado.js'
import { FormularioPedido } from './formulario.js'
import { Campo, Indicador, Modal, Selo, Vazio } from './ui.js'

const { memo, useCallback, useRef, useState } = React

const ABAS = [
  { id: 'todos', rotulo: 'Todos', icone: '📋' },
  ...Object.values(TIPOS).map(tipo => ({ id: tipo.id, rotulo: tipo.rotulo, icone: tipo.icone })),
]

/** Abas de tipo sempre visíveis: clicar ou usar ←/→/Home/End troca o filtro. */
function AbasTipo({ valor, aoMudar }) {
  const refs = useRef({})

  function aoTeclar(evento, indice) {
    let novo = null
    if (evento.key === 'ArrowRight') novo = (indice + 1) % ABAS.length
    else if (evento.key === 'ArrowLeft') novo = (indice - 1 + ABAS.length) % ABAS.length
    else if (evento.key === 'Home') novo = 0
    else if (evento.key === 'End') novo = ABAS.length - 1
    if (novo === null) return

    evento.preventDefault()
    const aba = ABAS[novo]
    aoMudar({ tipo: aba.id })
    refs.current[aba.id]?.focus()
  }

  return html`
    <div className="abas" role="tablist" aria-label="Filtrar por tipo de pedido">
      ${ABAS.map(
        (aba, indice) => html`
          <button
            key=${aba.id}
            ref=${el => {
              refs.current[aba.id] = el
            }}
            type="button"
            role="tab"
            id=${`aba-${aba.id}`}
            aria-selected=${valor === aba.id}
            aria-controls="painel-pedidos"
            tabIndex=${valor === aba.id ? 0 : -1}
            className=${`aba aba--${aba.id}${valor === aba.id ? ' aba--ativa' : ''}`}
            onClick=${() => aoMudar({ tipo: aba.id })}
            onKeyDown=${e => aoTeclar(e, indice)}
          >
            <span aria-hidden="true">${aba.icone}</span>
            <span>${aba.rotulo}</span>
          </button>
        `,
      )}
    </div>
  `
}

export function Filtros({ filtros, aoMudar, aoLimpar, ativos }) {
  return html`
    <div className="filtros">
      <${Campo} id="filtro-dia" rotulo="Dia">
        <input
          type="date"
          value=${filtros.dia}
          disabled=${filtros.todosOsDias}
          onChange=${e => aoMudar({ dia: e.target.value })}
        />
      </${Campo}>

      <label className="alternador">
        <input
          type="checkbox"
          checked=${filtros.todosOsDias}
          onChange=${e => aoMudar({ todosOsDias: e.target.checked })}
        />
        <span>Todos os dias</span>
      </label>

      <${Campo} id="filtro-status" rotulo="Status">
        <select value=${filtros.status} onChange=${e => aoMudar({ status: e.target.value })}>
          <option value="pendentes">Pendentes</option>
          <option value="retirados">Retirados</option>
          <option value="todos">Todos</option>
        </select>
      </${Campo}>

      <${Campo} id="filtro-busca" rotulo="Buscar nome">
        <input
          type="search"
          placeholder="Ex.: Maria"
          value=${filtros.busca}
          onChange=${e => aoMudar({ busca: e.target.value })}
        />
      </${Campo}>

      ${ativos
        ? html`<button type="button" className="botao botao--fantasma filtros__limpar" onClick=${aoLimpar}>
            Limpar filtros
          </button>`
        : null}
    </div>
  `
}

export function Resumo({ totais, dia }) {
  return html`
    <div className="resumo" aria-live="polite">
      <p className="resumo__titulo">
        Falta preparar <span>${dataPorExtenso(dia)}</span>
      </p>
      <div className="resumo__cartoes">
        <${Indicador}
          rotulo="Frango"
          valor=${formatarQuantidade('F', totais.frango)}
          detalhe="nos pedidos pendentes"
          tom="frango"
        />
        <${Indicador}
          rotulo="Carne assada"
          valor=${formatarQuantidade('C', totais.carne)}
          detalhe="nos pedidos pendentes"
          tom="carne"
        />
        <${Indicador}
          rotulo="Outros"
          valor=${formatarQuantidade('O', totais.outros)}
          detalhe="nos pedidos pendentes"
          tom="outros"
        />
        <${Indicador}
          rotulo="Pedidos"
          valor=${String(totais.pendentes)}
          detalhe=${`${contar(totais.retirados, 'retirado', 'retirados')} de ${totais.total}`}
        />
      </div>
    </div>
  `
}

export const ItemPedido = memo(function ItemPedido({ pedido, aoAlternar, aoExcluir, aoEditar }) {
  const itens = itensDoPedido(pedido)
  const telefone = formatarTelefone(pedido.tel)
  const temObservacao = pedido.obs && pedido.obs !== OBS_PADRAO
  const produtosOutros = itens
    .filter(item => item.tipo === 'O' && item.produto)
    .map(item => item.produto)

  return html`
    <article className=${`pedido${pedido.retirado ? ' pedido--retirado' : ''}`}>
      <ul className="pedido__itens" aria-label="Itens do pedido">
        ${itens.map(
          (item, indice) => html`
            <li
              key=${`${item.tipo}-${indice}`}
              className=${`pedido__qtd pedido__qtd--${item.tipo}`}
            >
              <strong>${formatarQuantidade(item.tipo, item.qtd)}</strong>
              <span>${TIPOS[item.tipo]?.curto ?? item.tipo}</span>
            </li>
          `,
        )}
      </ul>

      <div className="pedido__corpo">
        <div className="pedido__topo">
          <h3 className="pedido__nome">${pedido.nome}</h3>
          <${Selo} tom=${pedido.retirado ? 'ok' : 'pendente'}>
            ${pedido.retirado ? 'Retirado' : 'Pendente'}
          </${Selo}>
        </div>
        <p className="pedido__meta">
          <span>${dataCurta(pedido.data)} · ${pedido.hora}</span>
          ${telefone
            ? html`<a href=${`tel:${pedido.tel}`}>${telefone}</a>`
            : html`<span className="pedido__fraco">sem telefone</span>`}
        </p>
        ${produtosOutros.length
          ? html`<p className="pedido__produtos">
              <strong>Outros:</strong> ${produtosOutros.join(' · ')}
            </p>`
          : null}
        ${temObservacao ? html`<p className="pedido__obs">${pedido.obs}</p>` : null}
      </div>

      <div className="pedido__acoes">
        <button
          type="button"
          className="botao botao--fantasma"
          aria-label=${`Editar pedido de ${pedido.nome}`}
          onClick=${() => aoEditar(pedido)}
        >
          Editar
        </button>
        <button
          type="button"
          className=${`botao ${pedido.retirado ? 'botao--fantasma' : 'botao--ok'}`}
          onClick=${() => aoAlternar(pedido)}
        >
          ${pedido.retirado ? 'Desfazer retirada' : 'Marcar retirado'}
        </button>
        <button
          type="button"
          className="botao botao--fantasma botao--excluir"
          aria-label=${`Excluir pedido de ${pedido.nome}`}
          onClick=${() => aoExcluir(pedido)}
        >
          Excluir
        </button>
      </div>
    </article>
  `
})

export function SecaoPedidos({
  filtros,
  aoMudar,
  aoLimpar,
  filtrosAtivos,
  outrosFiltrosAtivos,
  dia,
  lista,
  totais,
  totalGeral,
  temRetiradosOcultos,
}) {
  const { alternar, excluir } = usePedidos()
  const avisar = useAvisos()
  const confirmar = useConfirmacao()
  const [editando, setEditando] = useState(null)

  const aoAlternar = useCallback(
    pedido => {
      if (!alternar(pedido.id)) return
      avisar(
        pedido.retirado
          ? `Pedido de ${pedido.nome} voltou para pendentes.`
          : `Pedido de ${pedido.nome} marcado como retirado.`,
      )
    },
    [alternar, avisar],
  )

  const aoExcluir = useCallback(
    async pedido => {
      const confirmado = await confirmar({
        titulo: 'Excluir pedido',
        texto: `Excluir o pedido de ${pedido.nome} (${paraBR(pedido.data)} às ${pedido.hora})? Essa ação não pode ser desfeita.`,
        rotuloConfirmar: 'Excluir',
        perigo: true,
      })
      if (!confirmado) return
      if (excluir(pedido.id)) avisar('Pedido excluído.')
    },
    [confirmar, excluir, avisar],
  )

  const aoEditar = useCallback(pedido => setEditando(pedido), [])
  const fecharEdicao = useCallback(() => setEditando(null), [])

  let vazio = null
  if (!lista.length) {
    if (totalGeral === 0) {
      vazio = html`
        <${Vazio}
          titulo="Nenhum pedido cadastrado"
          descricao="Registre o primeiro pedido no formulário ao lado para começar."
          acao=${html`<button
            type="button"
            className="botao botao--primario"
            onClick=${() => document.getElementById('novo-nome')?.focus()}
          >
            Cadastrar pedido
          </button>`}
        />
      `
    } else if (temRetiradosOcultos) {
      vazio = html`
        <${Vazio}
          titulo="Tudo retirado por aqui"
          descricao="Todos os pedidos que combinam com os filtros já foram marcados como retirados."
          acao=${html`<button
            type="button"
            className="botao"
            onClick=${() => aoMudar({ status: 'retirados' })}
          >
            Ver retirados
          </button>`}
        />
      `
    } else if (filtros.tipo !== 'todos' && !outrosFiltrosAtivos) {
      vazio = html`
        <${Vazio}
          titulo=${`Nenhum pedido de ${TIPOS[filtros.tipo]?.rotulo ?? 'Outros'}`}
          descricao="Nenhum pedido deste tipo para o dia escolhido. Veja todos os tipos ou troque o dia."
          acao=${html`<button
            type="button"
            className="botao"
            onClick=${() => aoMudar({ tipo: 'todos' })}
          >
            Ver todos os tipos
          </button>`}
        />
      `
    } else if (!filtrosAtivos) {
      vazio = html`
        <${Vazio}
          titulo="Nenhum pedido para hoje"
          descricao=${`Há ${contar(totalGeral, 'pedido', 'pedidos')} em outros dias.`}
          acao=${html`<button
            type="button"
            className="botao"
            onClick=${() => aoMudar({ todosOsDias: true })}
          >
            Ver todos os dias
          </button>`}
        />
      `
    } else {
      vazio = html`
        <${Vazio}
          titulo="Nenhum pedido com esses filtros"
          descricao="Tente outro dia, status ou tipo — ou limpe os filtros."
          acao=${html`<button type="button" className="botao" onClick=${aoLimpar}>
            Limpar filtros
          </button>`}
        />
      `
    }
  }

  return html`
    <section className="painel painel--pedidos" aria-labelledby="titulo-pedidos">
      <div className="painel__cabecalho painel__cabecalho--linha">
        <div>
          <h2 id="titulo-pedidos">Pedidos</h2>
          <p className="painel__dica">
            ${lista.length} de ${contar(totalGeral, 'pedido', 'pedidos')}${filtrosAtivos
              ? ' com filtros'
              : ''}
          </p>
        </div>
        <span className="painel__dia">${dataPorExtenso(filtros.todosOsDias ? null : filtros.dia)}</span>
      </div>

      <${AbasTipo} valor=${filtros.tipo} aoMudar=${aoMudar} />
      <${Filtros} filtros=${filtros} aoMudar=${aoMudar} aoLimpar=${aoLimpar} ativos=${filtrosAtivos} />
      <${Resumo} totais=${totais} dia=${filtros.todosOsDias ? null : dia} />

      <div
        className="lista"
        id="painel-pedidos"
        role="tabpanel"
        aria-labelledby=${`aba-${filtros.tipo}`}
      >
        ${vazio ??
        lista.map(
          pedido => html`
            <${ItemPedido}
              key=${pedido.id}
              pedido=${pedido}
              aoAlternar=${aoAlternar}
              aoExcluir=${aoExcluir}
              aoEditar=${aoEditar}
            />
          `,
        )}
      </div>

      <${Modal}
        aberto=${Boolean(editando)}
        titulo="Editar pedido"
        aoFechar=${fecharEdicao}
      >
        ${editando
          ? html`<${FormularioPedido}
              key=${editando.id}
              modo="editar"
              pedido=${editando}
              aoCancelar=${fecharEdicao}
              aoSalvo=${fecharEdicao}
            />`
          : null}
      </${Modal}>
    </section>
  `
}
