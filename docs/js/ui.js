// js/ui.js
// Componentes de interface reutilizáveis: composição em vez de herança, foco
// gerenciado no modal, estado vazio explícito e limite de erro na raiz.
import { html } from './html.js'

const { useEffect, useId, useRef } = React

/** Caixa de diálogo acessível: Esc fecha, Tab circula e o foco volta ao botão de origem. */
export function Modal({ aberto, titulo, aoFechar, children, rodape }) {
  const tituloId = useId()
  const painelRef = useRef(null)
  const fecharRef = useRef(aoFechar)
  fecharRef.current = aoFechar

  useEffect(() => {
    if (!aberto) return
    const anterior = document.activeElement
    const painel = painelRef.current
    painel?.focus()

    const focaveis = () =>
      Array.from(
        painel?.querySelectorAll(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      )

    function aoTeclar(evento) {
      if (evento.key === 'Escape') {
        evento.preventDefault()
        fecharRef.current?.()
        return
      }
      if (evento.key !== 'Tab') return
      const itens = focaveis()
      if (!itens.length) return
      const primeiro = itens[0]
      const ultimo = itens[itens.length - 1]
      if (evento.shiftKey && document.activeElement === primeiro) {
        evento.preventDefault()
        ultimo.focus()
      } else if (!evento.shiftKey && document.activeElement === ultimo) {
        evento.preventDefault()
        primeiro.focus()
      }
    }

    const overflowAnterior = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', aoTeclar)

    return () => {
      document.removeEventListener('keydown', aoTeclar)
      document.body.style.overflow = overflowAnterior
      if (anterior instanceof HTMLElement) anterior.focus()
    }
  }, [aberto])

  if (!aberto) return null

  return ReactDOM.createPortal(
    html`
      <div className="modal-fundo" onMouseDown=${e => e.target === e.currentTarget && aoFechar?.()}>
        <div
          className="modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby=${tituloId}
          tabIndex="-1"
          ref=${painelRef}
        >
          <h2 id=${tituloId} className="modal__titulo">${titulo}</h2>
          <div className="modal__corpo">${children}</div>
          ${rodape ? html`<div className="modal__rodape">${rodape}</div>` : null}
        </div>
      </div>
    `,
    document.body,
  )
}

/** Selo curto para status e tipo. */
export function Selo({ tom = 'neutro', children }) {
  return html`<span className=${`selo selo--${tom}`}>${children}</span>`
}

/**
 * Rótulo + controle + mensagem. O erro usa role="alert" e o id combinado com
 * `aria-describedby` no input, para leitor de tela anunciar o problema.
 * O controle é clonado para receber id/aria sem repetir isso em cada campo.
 */
export function Campo({ id, rotulo, erro, dica, children }) {
  const descricao = erro ? `${id}-erro` : dica ? `${id}-dica` : undefined
  const controles = React.Children.map(children, filho =>
    React.isValidElement(filho)
      ? React.cloneElement(filho, {
          id: filho.props.id ?? id,
          'aria-invalid': erro ? true : undefined,
          'aria-describedby': descricao,
        })
      : filho,
  )

  return html`
    <div className=${`campo${erro ? ' campo--erro' : ''}`}>
      <label htmlFor=${id}>${rotulo}</label>
      ${controles}
      ${erro
        ? html`<p className="campo__erro" id=${`${id}-erro`} role="alert">${erro}</p>`
        : dica
          ? html`<p className="campo__dica" id=${`${id}-dica`}>${dica}</p>`
          : null}
    </div>
  `
}

/** Estado vazio: sempre diz o que fazer em seguida. */
export function Vazio({ titulo, descricao, acao }) {
  return html`
    <div className="vazio">
      <div className="vazio__icone" aria-hidden="true">🍗</div>
      <p className="vazio__titulo">${titulo}</p>
      ${descricao ? html`<p className="vazio__texto">${descricao}</p>` : null}
      ${acao ?? null}
    </div>
  `
}

/** Cartão de número do resumo. */
export function Indicador({ rotulo, valor, detalhe, tom }) {
  return html`
    <div className=${`indicador${tom ? ` indicador--${tom}` : ''}`}>
      <span className="indicador__rotulo">${rotulo}</span>
      <strong className="indicador__valor">${valor}</strong>
      ${detalhe ? html`<span className="indicador__detalhe">${detalhe}</span>` : null}
    </div>
  `
}

/** Última barreira: se algum componente quebrar, mostra saída em vez de tela branca. */
export class LimiteDeErro extends React.Component {
  state = { erro: null }

  static getDerivedStateFromError(erro) {
    return { erro }
  }

  componentDidCatch(erro, info) {
    console.error('Falha na interface:', erro, info)
  }

  render() {
    if (this.state.erro) {
      return html`
        <div className="falha">
          <h1>Algo deu errado</h1>
          <p>${this.state.erro.message}</p>
          <p>Os pedidos salvos continuam no tablet. Recarregue para tentar de novo.</p>
          <button type="button" className="botao botao--primario" onClick=${() => location.reload()}>
            Recarregar
          </button>
        </div>
      `
    }
    return this.props.children
  }
}
