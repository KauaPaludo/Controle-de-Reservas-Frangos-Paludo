// js/formulario.js
// Formulário controlado com validação por campo: os erros aparecem no próprio
// campo, o foco vai para o primeiro problema e nada é salvo se algo estiver errado.
// O mesmo componente cria e edita pedidos, inclusive com vários itens misturados.
import { html } from './html.js'
import {
  OBS_PADRAO,
  TIPOS,
  consolidarItens,
  dataCurta,
  itensDoPedido,
  novoId,
  paraBR,
  validarData,
  validarHora,
  validarNome,
  validarObservacao,
  validarPeso,
  validarProduto,
  validarTelefone,
  validarUnidades,
} from './domain.js'
import { useAvisos, usePedidos } from './estado.js'
import { Campo } from './ui.js'

const { useEffect, useRef, useState } = React

const ORDEM_TIPOS = ['F', 'C', 'O']

function novoItem(tipo = 'F') {
  return {
    chave: novoId(),
    tipo,
    qtd: tipo === 'C' ? '' : '1',
    produto: '',
  }
}

function formInicial(dia) {
  return { nome: '', tel: '', data: dia, hora: '', obs: '', itens: [novoItem('F')] }
}

function formDePedido(pedido) {
  const itens = itensDoPedido(pedido)
  return {
    nome: pedido.nome,
    tel: pedido.tel,
    data: pedido.data,
    hora: pedido.hora,
    obs: pedido.obs === OBS_PADRAO ? '' : pedido.obs,
    itens: (itens.length ? itens : [{ tipo: 'F', qtd: 1 }]).map(item => ({
      chave: novoId(),
      tipo: item.tipo,
      qtd: String(item.qtd).replace('.', ','),
      produto: item.produto ?? '',
    })),
  }
}

function validarQuantidade(tipo, valor) {
  return tipo === 'C' ? validarPeso(valor) : validarUnidades(valor)
}

function validarTudo(form) {
  const erros = {}
  let nome, tel, data, hora, obs

  try {
    nome = validarNome(form.nome)
  } catch (e) {
    erros.nome = e.message
  }
  try {
    tel = validarTelefone(form.tel)
  } catch (e) {
    erros.tel = e.message
  }
  try {
    data = validarData(form.data)
  } catch (e) {
    erros.data = e.message
  }
  try {
    hora = validarHora(form.hora)
  } catch (e) {
    erros.hora = e.message
  }
  try {
    obs = validarObservacao(form.obs)
  } catch (e) {
    erros.obs = e.message
  }

  if (!form.itens.length) erros.itens = 'Adicione pelo menos um item ao pedido.'

  const itens = []
  for (const item of form.itens) {
    const chaveQtd = `qtd-${item.chave}`
    let qtd
    try {
      qtd = validarQuantidade(item.tipo, item.qtd)
    } catch (e) {
      erros[chaveQtd] = e.message
    }

    let produto
    if (item.tipo === 'O') {
      try {
        produto = validarProduto(item.produto)
      } catch (e) {
        erros[`produto-${item.chave}`] = e.message
      }
    }

    if (!erros[chaveQtd] && !erros[`produto-${item.chave}`]) {
      itens.push(item.tipo === 'O' ? { tipo: item.tipo, qtd, produto } : { tipo: item.tipo, qtd })
    }
  }

  const consolidados = consolidarItens(itens)
  if (!erros.itens) {
    for (const item of consolidados) {
      try {
        validarQuantidade(item.tipo, item.qtd)
      } catch {
        erros.itens = 'A soma das quantidades do mesmo tipo passou do limite. Ajuste os itens.'
        break
      }
    }
  }

  return { erros, dados: { nome, tel, data, hora, obs, itens: consolidados } }
}

export function FormularioPedido({ diaAtual, modo = 'novo', pedido, aoCancelar, aoSalvo }) {
  const { adicionar, editar } = usePedidos()
  const avisar = useAvisos()
  const [form, setForm] = useState(() =>
    modo === 'editar' && pedido ? formDePedido(pedido) : formInicial(diaAtual),
  )
  const [erros, setErros] = useState({})
  const diaAnterior = useRef(diaAtual)
  const formRef = useRef(null)
  const focoPendente = useRef(null)
  const prefixo = modo === 'editar' ? 'editar' : 'novo'
  const ehEdicao = modo === 'editar'

  // Na virada do dia, a data do formulário acompanha (se o usuário não trocou).
  // Em edição isso não roda: a data do pedido sendo corrigido não pode mudar sozinha.
  useEffect(() => {
    if (ehEdicao) return
    const antes = diaAnterior.current
    diaAnterior.current = diaAtual
    if (antes === diaAtual) return
    setForm(atual => (atual.data === antes ? { ...atual, data: diaAtual } : atual))
  }, [diaAtual, ehEdicao])

  // Foca o campo do item recém-adicionado depois que ele aparece na tela.
  useEffect(() => {
    const campo = focoPendente.current
    if (!campo) return
    focoPendente.current = null
    formRef.current?.querySelector(`[data-campo="${campo}"]`)?.focus()
  }, [form.itens.length])

  function focar(campo) {
    formRef.current?.querySelector(`[data-campo="${campo}"]`)?.focus()
  }

  const alterar = (campo, valor) => {
    setForm(atual => ({ ...atual, [campo]: valor }))
    if (erros[campo]) setErros(atual => ({ ...atual, [campo]: undefined }))
  }

  const alterarItem = (chave, campo, valor) => {
    setForm(atual => ({
      ...atual,
      itens: atual.itens.map(item => (item.chave === chave ? { ...item, [campo]: valor } : item)),
    }))
    const chaveErro = `${campo}-${chave}`
    if (erros[chaveErro]) setErros(atual => ({ ...atual, [chaveErro]: undefined }))
  }

  const trocarTipoItem = (chave, tipo) => {
    setForm(atual => ({
      ...atual,
      itens: atual.itens.map(item =>
        item.chave === chave ? { ...item, tipo, qtd: tipo === 'C' ? '' : '1' } : item,
      ),
    }))
    setErros(atual => ({
      ...atual,
      [`qtd-${chave}`]: undefined,
      [`produto-${chave}`]: undefined,
      itens: undefined,
    }))
  }

  const removerItem = chave => {
    setForm(atual => ({ ...atual, itens: atual.itens.filter(item => item.chave !== chave) }))
    setErros(atual => ({
      ...atual,
      [`qtd-${chave}`]: undefined,
      [`produto-${chave}`]: undefined,
    }))
  }

  function adicionarItem() {
    const presentes = new Set(form.itens.map(item => item.tipo))
    const tipo = ORDEM_TIPOS.find(t => !presentes.has(t)) ?? 'F'
    const item = novoItem(tipo)
    focoPendente.current = `qtd-${item.chave}`
    setForm(atual => ({ ...atual, itens: [...atual.itens, item] }))
    setErros(atual => ({ ...atual, itens: undefined }))
  }

  function enviar(evento) {
    evento.preventDefault()
    const { erros: novosErros, dados } = validarTudo(form)
    setErros(novosErros)

    const ordem = [
      'nome',
      'tel',
      'data',
      'hora',
      'itens',
      ...form.itens.flatMap(item => [`qtd-${item.chave}`, `produto-${item.chave}`]),
      'obs',
    ]
    const primeiro = ordem.find(campo => novosErros[campo])
    if (primeiro) {
      focar(primeiro)
      return
    }

    if (ehEdicao) {
      const atualizado = { id: pedido.id, ...dados, retirado: pedido.retirado }
      if (!editar(atualizado)) return
      avisar(`Pedido de ${dados.nome} atualizado.`)
      aoSalvo?.()
      return
    }

    const novo = { id: novoId(), ...dados, retirado: false }
    if (!adicionar(novo)) return

    avisar(`Pedido de ${novo.nome} registrado para ${paraBR(novo.data)} às ${novo.hora}.`)
    const tipoBase = form.itens[0]?.tipo ?? 'F'
    setForm(atual => ({
      ...atual,
      nome: '',
      tel: '',
      hora: '',
      obs: '',
      itens: [novoItem(tipoBase)],
    }))
    setErros({})
    focar('nome')
  }

  const campoQuantidade = item => {
    const rotulo = item.tipo === 'C' ? 'Peso (kg)' : 'Quantidade (un)'
    const dica =
      item.tipo === 'C'
        ? 'Aceita vírgula: 2,25'
        : item.tipo === 'O'
          ? 'Aceita meios. Descreva o produto ao lado.'
          : 'Aceita meios: 1, 1,5, 2'
    const placeholder = item.tipo === 'C' ? '2,25' : '1,5'

    return html`
      <${Campo}
        id=${`${prefixo}-qtd-${item.chave}`}
        rotulo=${rotulo}
        erro=${erros[`qtd-${item.chave}`]}
        dica=${dica}
      >
        <input
          type="text"
          inputMode="decimal"
          placeholder=${placeholder}
          value=${item.qtd}
          data-campo=${`qtd-${item.chave}`}
          onChange=${e => alterarItem(item.chave, 'qtd', e.target.value)}
        />
      </${Campo}>
    `
  }

  const renderItem = (item, indice) => html`
    <div className="item" key=${item.chave}>
      <div className="item__topo">
        <span className="item__numero">Item ${indice + 1}</span>
        ${form.itens.length > 1
          ? html`<button
              type="button"
              className="botao botao--fantasma botao--excluir item__remover"
              aria-label=${`Remover item ${indice + 1}`}
              onClick=${() => removerItem(item.chave)}
            >
              Remover
            </button>`
          : null}
      </div>

      <fieldset className="segmentado segmentado--item">
        <legend>Tipo do item ${indice + 1}</legend>
        ${ORDEM_TIPOS.map(tipo => {
          const t = TIPOS[tipo]
          const ativo = item.tipo === tipo
          return html`
            <label
              key=${tipo}
              className=${`segmento${ativo ? ` segmento--ativo segmento--${t.classe}` : ''}`}
            >
              <input
                type="radio"
                name=${`${prefixo}-tipo-${item.chave}`}
                value=${tipo}
                checked=${ativo}
                className="apenas-leitor"
                onChange=${() => trocarTipoItem(item.chave, tipo)}
              />
              <span aria-hidden="true">${t.icone}</span>
              <span>${t.rotulo}</span>
              <small>${t.descricao}</small>
            </label>
          `
        })}
      </fieldset>

      <div className="grade-2">
        ${campoQuantidade(item)}
        ${item.tipo === 'O'
          ? html`
              <${Campo}
                id=${`${prefixo}-produto-${item.chave}`}
                rotulo="Produto / peso"
                erro=${erros[`produto-${item.chave}`]}
                dica="Ex.: 2 kg de costela, pão de alho"
              >
                <input
                  type="text"
                  maxLength="120"
                  placeholder="Ex.: 2 kg de costela"
                  value=${item.produto}
                  data-campo=${`produto-${item.chave}`}
                  onChange=${e => alterarItem(item.chave, 'produto', e.target.value)}
                />
              </${Campo}>
            `
          : null}
      </div>
    </div>
  `

  const formulario = html`
    <form
      className=${`formulario${ehEdicao ? ' formulario--modal' : ''}`}
      autoComplete="off"
      noValidate
      ref=${formRef}
      onSubmit=${enviar}
    >
      <${Campo} id=${`${prefixo}-nome`} rotulo="Nome do cliente" erro=${erros.nome}>
        <input
          type="text"
          maxLength="80"
          autoComplete="name"
          placeholder="Ex.: Maria Silva"
          value=${form.nome}
          data-campo="nome"
          onChange=${e => alterar('nome', e.target.value)}
        />
      </${Campo}>

      <${Campo} id=${`${prefixo}-tel`} rotulo="Telefone (opcional)" erro=${erros.tel}>
        <input
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="(54) 99999-9999"
          value=${form.tel}
          data-campo="tel"
          onChange=${e => alterar('tel', e.target.value)}
        />
      </${Campo}>

      <div className="grade-2">
        <${Campo}
          id=${`${prefixo}-data`}
          rotulo="Data de retirada"
          erro=${erros.data}
          dica=${form.data ? dataCurta(form.data) : undefined}
        >
          <input
            type="date"
            value=${form.data}
            data-campo="data"
            onChange=${e => alterar('data', e.target.value)}
          />
        </${Campo}>

        <${Campo} id=${`${prefixo}-hora`} rotulo="Horário" erro=${erros.hora}>
          <input
            type="time"
            value=${form.hora}
            data-campo="hora"
            onChange=${e => alterar('hora', e.target.value)}
          />
        </${Campo}>
      </div>

      <section className="itens" aria-labelledby=${`${prefixo}-itens-titulo`}>
        <div className="itens__cabecalho">
          <h3 id=${`${prefixo}-itens-titulo`}>Itens do pedido</h3>
          <p>Dá para misturar frango, carne e outros no mesmo pedido.</p>
        </div>
        ${erros.itens ? html`<p className="campo__erro" role="alert">${erros.itens}</p>` : null}
        ${form.itens.map(renderItem)}
        <button
          type="button"
          className="botao botao--fantasma itens__adicionar"
          data-campo="itens"
          onClick=${adicionarItem}
        >
          ＋ Adicionar item
        </button>
      </section>

      <${Campo} id=${`${prefixo}-obs`} rotulo="Observação (opcional)" erro=${erros.obs}>
        <textarea
          rows="2"
          maxLength="300"
          placeholder="Ex.: sem cebola, cortar em pedaços"
          value=${form.obs}
          data-campo="obs"
          onChange=${e => alterar('obs', e.target.value)}
        ></textarea>
      </${Campo}>

      ${ehEdicao
        ? html`
            <div className="formulario__acoes">
              <button type="button" className="botao" onClick=${aoCancelar}>Cancelar</button>
              <button type="submit" className="botao botao--primario">Salvar alterações</button>
            </div>
          `
        : html`
            <button type="submit" className="botao botao--primario botao--largo">
              Registrar pedido
            </button>
          `}
    </form>
  `

  if (ehEdicao) return formulario

  return html`
    <section className="painel painel--novo" aria-labelledby="titulo-novo">
      <div className="painel__cabecalho">
        <h2 id="titulo-novo">Novo pedido</h2>
        <p className="painel__dica">
          Frango por unidade (aceita meio), carne por peso e Outros com produto/peso.
        </p>
      </div>
      ${formulario}
    </section>
  `
}
