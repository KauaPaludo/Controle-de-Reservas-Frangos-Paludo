// js/estado.js
// Estado compartilhado: avisos (toasts), confirmação e pedidos.
// O padrão é Context + reducer; a gravação acontece ANTES de mexer na tela, então
// uma falha de localStorage nunca deixa a interface mostrando algo que não foi salvo.
import { html } from './html.js'
import { CHAVE, carregarPedidos, hojeISO, pedidoReducer, salvarPedidos } from './domain.js'
import { Modal } from './ui.js'

const { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } =
  React

// ------------------------------------------------------------------ avisos

const AvisosContext = createContext(() => {})
export const useAvisos = () => useContext(AvisosContext)

export function AvisosProvider({ children }) {
  const [avisos, setAvisos] = useState([])
  const timers = useRef(new Map())

  useEffect(() => {
    const pendentes = timers.current
    return () => {
      pendentes.forEach(clearTimeout)
      pendentes.clear()
    }
  }, [])

  const remover = useCallback(id => {
    const timer = timers.current.get(id)
    if (timer) clearTimeout(timer)
    timers.current.delete(id)
    setAvisos(lista => lista.filter(a => a.id !== id))
  }, [])

  const avisar = useCallback(
    (texto, tipo = 'ok') => {
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
      setAvisos(lista => [...lista, { id, texto, tipo }])
      const timer = setTimeout(() => remover(id), tipo === 'erro' ? 7000 : 3000)
      timers.current.set(id, timer)
    },
    [remover],
  )

  return html`
    <${AvisosContext.Provider} value=${avisar}>
      ${children}
      <div className="avisos" aria-live="polite" aria-atomic="false">
        ${avisos.map(
          aviso => html`
            <div key=${aviso.id} className=${`aviso aviso--${aviso.tipo}`}>
              <span className="aviso__texto">${aviso.texto}</span>
              <button
                type="button"
                className="aviso__fechar"
                aria-label="Fechar aviso"
                onClick=${() => remover(aviso.id)}
              >
                ×
              </button>
            </div>
          `,
        )}
      </div>
    </${AvisosContext.Provider}>
  `
}

// ------------------------------------------------------------------ confirmação

const ConfirmacaoContext = createContext(async () => false)
export const useConfirmacao = () => useContext(ConfirmacaoContext)

export function ConfirmacaoProvider({ children }) {
  const [opcoes, setOpcoes] = useState(null)
  const [aberto, setAberto] = useState(false)
  const resolverRef = useRef(null)

  const confirmar = useCallback(novas => {
    return new Promise(resolver => {
      resolverRef.current = resolver
      setOpcoes(novas)
      setAberto(true)
    })
  }, [])

  const responder = useCallback(valor => {
    setAberto(false)
    const resolver = resolverRef.current
    resolverRef.current = null
    resolver?.(valor)
  }, [])

  const rodape = html`
    <button type="button" className="botao" onClick=${() => responder(false)}>Cancelar</button>
    <button
      type="button"
      className=${`botao ${opcoes?.perigo ? 'botao--perigo' : 'botao--primario'}`}
      onClick=${() => responder(true)}
    >
      ${opcoes?.rotuloConfirmar ?? 'Confirmar'}
    </button>
  `

  return html`
    <${ConfirmacaoContext.Provider} value=${confirmar}>
      ${children}
      <${Modal}
        aberto=${aberto}
        titulo=${opcoes?.titulo ?? ''}
        aoFechar=${() => responder(false)}
        rodape=${rodape}
      >
        <p className="modal__texto">${opcoes?.texto}</p>
      </${Modal}>
    </${ConfirmacaoContext.Provider}>
  `
}

// ------------------------------------------------------------------ pedidos

const PedidosContext = createContext(null)
export const usePedidos = () => useContext(PedidosContext)

export function PedidosProvider({ children }) {
  const avisar = useAvisos()
  const [pedidos, dispatch] = useReducer(pedidoReducer, undefined, carregarPedidos)
  const estadoRef = useRef(pedidos)

  /**
   * Calcula o próximo estado com o reducer puro, tenta salvar e só então atualiza
   * a tela. Devolve false quando o navegador recusou a gravação.
   */
  const aplicar = useCallback(
    acao => {
      const proximo = pedidoReducer(estadoRef.current, acao)
      if (proximo === estadoRef.current) return false
      if (!salvarPedidos(proximo)) {
        avisar(
          'Não foi possível salvar no tablet. Salve um backup e libere espaço antes de continuar.',
          'erro',
        )
        return false
      }
      estadoRef.current = proximo
      dispatch({ type: 'substituir', pedidos: proximo })
      return true
    },
    [avisar],
  )

  // Duas abas abertas no mesmo tablet não ficam com listas diferentes.
  useEffect(() => {
    function aoMudar(evento) {
      if (evento.key !== CHAVE) return
      const lista = carregarPedidos()
      estadoRef.current = lista
      dispatch({ type: 'substituir', pedidos: lista })
    }
    window.addEventListener('storage', aoMudar)
    return () => window.removeEventListener('storage', aoMudar)
  }, [])

  const valor = useMemo(
    () => ({
      pedidos,
      adicionar: pedido => aplicar({ type: 'adicionar', pedido }),
      editar: pedido => {
        if (!estadoRef.current.some(p => p.id === pedido.id)) {
          avisar('Este pedido não está mais na lista. Ele pode ter sido excluído em outra aba.', 'erro')
          return false
        }
        return aplicar({ type: 'editar', pedido })
      },
      alternar: id => aplicar({ type: 'alternar', id }),
      excluir: id => aplicar({ type: 'excluir', id }),
      excluirVarios: ids => aplicar({ type: 'excluirVarios', ids }),
      importar: novos => aplicar({ type: 'importar', pedidos: novos }),
    }),
    [pedidos, aplicar, avisar],
  )

  return html`<${PedidosContext.Provider} value=${valor}>${children}</${PedidosContext.Provider}>`
}

// ------------------------------------------------------------------ hooks utilitários

/** Atrasa a busca para não recalcular a lista a cada tecla. */
export function useDebounce(valor, atraso = 250) {
  const [adiado, setAdiado] = useState(valor)

  useEffect(() => {
    const timer = setTimeout(() => setAdiado(valor), atraso)
    return () => clearTimeout(timer)
  }, [valor, atraso])

  return adiado
}

/** Data de hoje que vira sozinha na meia-noite (inclusive com o app aberto). */
export function useDiaAtual() {
  const [dia, setDia] = useState(() => hojeISO())

  useEffect(() => {
    const verificar = () =>
      setDia(atual => {
        const novo = hojeISO()
        return novo === atual ? atual : novo
      })

    const intervalo = setInterval(verificar, 30000)
    const aoVoltar = () => {
      if (!document.hidden) verificar()
    }

    document.addEventListener('visibilitychange', aoVoltar)
    window.addEventListener('focus', verificar)
    return () => {
      clearInterval(intervalo)
      document.removeEventListener('visibilitychange', aoVoltar)
      window.removeEventListener('focus', verificar)
    }
  }, [])

  return dia
}
