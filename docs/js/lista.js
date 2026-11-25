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
  paraBR,
} from './domain.js'
import { useAvisos, useConfirmacao, usePedidos } from './estado.js'
import { Campo, Indicador, Selo, Vazio } from './ui.js'

const { memo, useCallback } = React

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

      <${Campo} id="filtro-tipo" rotulo="Tipo">
        <select value=${filtros.tipo} onChange=${e => aoMudar({ tipo: e.target.value })}>
          <option value="todos">Todos</option>
          <option value="F">Frango</option>
          <option value="C">Carne assada</option>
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
          detalhe="pedidos pendentes"
          tom="frango"
        />
        <${Indicador}
          rotulo="Carne assada"
          valor=${formatarQuantidade('C', totais.carne)}
          detalhe="pedidos pendentes"
          tom="carne"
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

export const ItemPedido = memo(function ItemPedido({ pedido, aoAlternar, aoExcluir }) {
  const tipo = TIPOS[pedido.tipo]
  const telefone = formatarTelefone(pedido.tel)
  const temObservacao = pedido.obs && pedido.obs !== OBS_PADRAO

  return html`
    <article className=${`pedido${pedido.retirado ? ' pedido--retirado' : ''}`}>
      <div className=${`pedido__qtd pedido__qtd--${pedido.tipo}`}>
        <strong>${formatarQuantidade(pedido.tipo, pedido.qtd)}</strong>
        <span>${tipo.curto}</span>
      </div>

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
        ${temObservacao ? html`<p className="pedido__obs">${pedido.obs}</p>` : null}
      </div>

      <div className="pedido__acoes">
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
  dia,
  lista,
  totais,
  totalGeral,
  temRetiradosOcultos,
}) {
  const { alternar, excluir } = usePedidos()
  const avisar = useAvisos()
  const confirmar = useConfirmacao()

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
            onClick=${() => document.getElementById('nome')?.focus()}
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

      <${Filtros} filtros=${filtros} aoMudar=${aoMudar} aoLimpar=${aoLimpar} ativos=${filtrosAtivos} />
      <${Resumo} totais=${totais} dia=${filtros.todosOsDias ? null : dia} />

      <div className="lista">
        ${vazio ?? lista.map(pedido => html`
          <${ItemPedido}
            key=${pedido.id}
            pedido=${pedido}
            aoAlternar=${aoAlternar}
            aoExcluir=${aoExcluir}
          />
        `)}
      </div>
    </section>
  `
}
