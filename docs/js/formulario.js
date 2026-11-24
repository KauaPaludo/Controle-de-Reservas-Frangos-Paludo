// js/formulario.js
// Formulário controlado com validação por campo: os erros aparecem no próprio
// campo, o foco vai para o primeiro problema e nada é salvo se algo estiver errado.
import { html } from './html.js'
import {
  dataCurta,
  novoId,
  paraBR,
  validarData,
  validarHora,
  validarNome,
  validarObservacao,
  validarPeso,
  validarTelefone,
  validarUnidades,
} from './domain.js'
import { useAvisos, usePedidos } from './estado.js'
import { Campo } from './ui.js'

const { useEffect, useRef, useState } = React

const CAMPOS_COM_ERRO = ['nome', 'tel', 'data', 'hora', 'qtd', 'obs']

function formInicial(dia) {
  return { nome: '', tel: '', tipo: 'F', data: dia, hora: '', qtd: '1', obs: '' }
}

function validarTudo(form) {
  const erros = {}
  let nome, tel, data, hora, qtd, obs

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
    qtd = form.tipo === 'C' ? validarPeso(form.qtd) : validarUnidades(form.qtd)
  } catch (e) {
    erros.qtd = e.message
  }
  try {
    obs = validarObservacao(form.obs)
  } catch (e) {
    erros.obs = e.message
  }

  return { erros, dados: { nome, tel, tipo: form.tipo, data, hora, qtd, obs } }
}

export function FormularioPedido({ diaAtual }) {
  const { adicionar } = usePedidos()
  const avisar = useAvisos()
  const [form, setForm] = useState(() => formInicial(diaAtual))
  const [erros, setErros] = useState({})
  const diaAnterior = useRef(diaAtual)

  // Na virada do dia, a data do formulário acompanha (se o usuário não trocou).
  useEffect(() => {
    const antes = diaAnterior.current
    diaAnterior.current = diaAtual
    if (antes === diaAtual) return
    setForm(atual => (atual.data === antes ? { ...atual, data: diaAtual } : atual))
  }, [diaAtual])

  const alterar = (campo, valor) => {
    setForm(atual => ({ ...atual, [campo]: valor }))
    if (erros[campo]) setErros(atual => ({ ...atual, [campo]: undefined }))
  }

  const trocarTipo = tipo => {
    setForm(atual => ({ ...atual, tipo, qtd: tipo === 'C' ? '' : '1' }))
    setErros(atual => ({ ...atual, qtd: undefined }))
  }

  function enviar(evento) {
    evento.preventDefault()
    const { erros: novosErros, dados } = validarTudo(form)
    setErros(novosErros)

    const primeiro = CAMPOS_COM_ERRO.find(campo => novosErros[campo])
    if (primeiro) {
      document.getElementById(primeiro)?.focus()
      return
    }

    const pedido = { id: novoId(), ...dados, retirado: false }
    if (!adicionar(pedido)) return

    avisar(`Pedido de ${pedido.nome} registrado para ${paraBR(pedido.data)} às ${pedido.hora}.`)
    setForm(atual => ({
      ...atual,
      nome: '',
      tel: '',
      hora: '',
      qtd: atual.tipo === 'C' ? '' : '1',
      obs: '',
    }))
    document.getElementById('nome')?.focus()
  }

  const ehCarne = form.tipo === 'C'

  return html`
    <section className="painel painel--novo" aria-labelledby="titulo-novo">
      <div className="painel__cabecalho">
        <h2 id="titulo-novo">Novo pedido</h2>
        <p className="painel__dica">Frango por unidade (aceita meio) e carne por peso.</p>
      </div>

      <form className="formulario" autoComplete="off" noValidate onSubmit=${enviar}>
        <${Campo} id="nome" rotulo="Nome do cliente" erro=${erros.nome}>
          <input
            type="text"
            maxLength="80"
            autoComplete="name"
            placeholder="Ex.: Maria Silva"
            value=${form.nome}
            onChange=${e => alterar('nome', e.target.value)}
          />
        </${Campo}>

        <div className="grade-2">
          <${Campo} id="tel" rotulo="Telefone (opcional)" erro=${erros.tel}>
            <input
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="(54) 99999-9999"
              value=${form.tel}
              onChange=${e => alterar('tel', e.target.value)}
            />
          </${Campo}>

          <${Campo}
            id="data"
            rotulo="Data de retirada"
            erro=${erros.data}
            dica=${form.data ? dataCurta(form.data) : undefined}
          >
            <input type="date" value=${form.data} onChange=${e => alterar('data', e.target.value)} />
          </${Campo}>
        </div>

        <fieldset className="segmentado">
          <legend>Tipo do pedido</legend>
          <label className=${`segmento${ehCarne ? '' : ' segmento--ativo segmento--frango'}`}>
            <input
              type="radio"
              name="tipo"
              value="F"
              checked=${!ehCarne}
              className="apenas-leitor"
              onChange=${() => trocarTipo('F')}
            />
            <span aria-hidden="true">🍗</span>
            <span>Frango</span>
            <small>por unidade</small>
          </label>
          <label className=${`segmento${ehCarne ? ' segmento--ativo segmento--carne' : ''}`}>
            <input
              type="radio"
              name="tipo"
              value="C"
              checked=${ehCarne}
              className="apenas-leitor"
              onChange=${() => trocarTipo('C')}
            />
            <span aria-hidden="true">🥩</span>
            <span>Carne assada</span>
            <small>por peso</small>
          </label>
        </fieldset>

        <div className="grade-2">
          <${Campo} id="hora" rotulo="Horário" erro=${erros.hora}>
            <input type="time" value=${form.hora} onChange=${e => alterar('hora', e.target.value)} />
          </${Campo}>

          <${Campo}
            id="qtd"
            rotulo=${ehCarne ? 'Peso (kg)' : 'Quantidade (un)'}
            erro=${erros.qtd}
            dica=${ehCarne ? 'Aceita vírgula: 2,25' : 'Aceita meios: 1, 1,5, 2'}
          >
            <input
              type="text"
              inputMode="decimal"
              placeholder=${ehCarne ? '2,25' : '1,5'}
              value=${form.qtd}
              onChange=${e => alterar('qtd', e.target.value)}
            />
          </${Campo}>
        </div>

        <${Campo} id="obs" rotulo="Observação (opcional)" erro=${erros.obs}>
          <textarea
            rows="2"
            maxLength="300"
            placeholder="Ex.: sem cebola, cortar em pedaços"
            value=${form.obs}
            onChange=${e => alterar('obs', e.target.value)}
          ></textarea>
        </${Campo}>

        <button type="submit" className="botao botao--primario botao--largo">
          Registrar pedido
        </button>
      </form>
    </section>
  `
}
