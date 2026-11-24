# Controle de Reservas - Frangos Paludo

Sistema para registrar e acompanhar **pedidos de retirada** de **frango** (por unidade) e **carne assada** (por peso em kg). Ele mostra o que ainda falta preparar em cada dia e permite marcar os pedidos como retirados.

O projeto tem duas versões independentes:

- **Aplicativo Java** (console e janela Swing), com os dados guardados em um banco SQLite.
- **PWA** (pasta `docs/`), uma página web que funciona no navegador e pode ser instalada em um tablet, inclusive sem internet.
- **Servidor MCP** (`application.ProgramMCP`), que expõe os pedidos para assistentes de IA e usa **o mesmo banco do aplicativo Java**.
- **LINK** https://kauapaludo.github.io/Controle-de-Reservas-Frangos-Paludo/ 

> O aplicativo Java e o PWA **não compartilham dados**: o Java usa o arquivo `pedidos.db` e o PWA usa o armazenamento do navegador do aparelho. O servidor MCP compartilha o `pedidos.db` com o aplicativo Java.

## Funcionalidades

- Cadastro de pedido com nome, telefone (opcional), tipo, data, horário de retirada, quantidade ou peso e observação
- **Frango** em unidades, aceitando meio frango (por exemplo `1,5`); **carne assada** em kg (por exemplo `1,5`)
- Lista de pedidos com filtros por dia, status (pendentes, retirados ou todos), tipo e nome
- Total "falta preparar" por tipo, considerando só os pedidos ainda não retirados
- Marcar pedido como retirado e desfazer a retirada
- Validação do que é digitado (telefone com 10 ou 11 dígitos, data `dd/MM/aaaa`, horário `HH:mm`)

Recursos extras do PWA: excluir pedido, salvar e restaurar backup em arquivo JSON, limpar pedidos antigos já retirados e uso offline.

## Tecnologias

- Java 17
- Maven
- SQLite (driver `sqlite-jdbc`)
- Java Swing (interface gráfica)
- JUnit 5 (testes)
- [MCP Java SDK](https://github.com/modelcontextprotocol/java-sdk) (servidor MCP para uso com IA)
- **PWA:** React 18 e htm (arquivos locais, sem etapa de build), JavaScript modular (ES Modules), CSS e service worker

## Estrutura do projeto

```
.
├── docs/                    # PWA publicado pelo GitHub Pages
│   ├── index.html           # página única (casca do app)
│   ├── css/app.css          # tokens, tema claro/escuro e layout
│   ├── js/                  # frontend em módulos ES (ver abaixo)
│   ├── lib/                 # React e htm servidos junto com o app
│   ├── sw.js                # service worker (modo offline)
│   ├── manifest.webmanifest # instalação na tela inicial
│   ├── icon-*.png           # ícones
│   └── MCP.md               # documentação do servidor MCP
├── src/
│   ├── application/         # Program (console), ProgramGUI (janela) e ProgramMCP (servidor MCP)
│   ├── database/            # Conexao: conexão e criação das tabelas
│   ├── entities/            # Cliente, Pedido, TipoPedido
│   ├── repositories/        # PedidoRepository e implementação JDBC
│   ├── services/            # PedidoService e PedidoServiceIMPL
│   ├── util/                # Entrada: leitura e validação do que o usuário digita
│   └── view/                # TelaPedidos (Swing)
├── test/                    # Testes automáticos (JUnit 5)
└── pom.xml
```

O código-fonte fica direto em `src` (e não em `src/main/java`), e os testes ficam em `test`. Essa configuração está no `pom.xml`.

### Frontend do PWA

O PWA não precisa de Node nem de etapa de build: o `index.html` carrega o React 18 e o htm de `docs/lib/`, e os módulos ES de `docs/js/` fazem o resto.

| Arquivo | Responsabilidade |
| --- | --- |
| `js/domain.js` | Regras puras: validação, formatação, filtros, totais e leitura/gravação do `localStorage` |
| `js/estado.js` | Context + reducer dos pedidos, avisos (toasts), confirmação e hooks (`useDebounce`, `useDiaAtual`) |
| `js/ui.js` | Componentes reutilizáveis (modal com foco controlado, campo com erro, vazio, limite de erro) |
| `js/formulario.js` | Formulário controlado, com erro por campo e foco no primeiro problema |
| `js/lista.js` | Filtros, resumo "falta preparar" e lista com linhas memoizadas |
| `js/app.js` | Casca do app e ações de backup |
| `js/main.js` | Montagem do React, persistência do armazenamento e registro do service worker |

Os pedidos continuam na chave `pedidos-v1` e o backup continua no formato `{ "versao": 1, "pedidos": [...] }`, iguais aos da versão anterior — quem já usa o PWA não perde os dados ao atualizar.

## Como executar o aplicativo Java

### Requisitos

- JDK 17 ou superior
- Maven (o IntelliJ IDEA já inclui)

### Passos

1. Clone o repositório:

   ```bash
   git clone https://github.com/KauaPaludo/Controle-de-Reservas-Frangos-Paludo.git
   ```

2. Abra a pasta no IntelliJ IDEA e aguarde o Maven baixar as dependências.
3. Execute uma das classes:
   - `application.ProgramGUI`: abre a janela com formulário, lista e totais.
   - `application.Program`: versão de console, com menu de texto.

O banco `pedidos.db` é criado automaticamente na pasta de onde o programa é iniciado. Ele não vai para o Git (está no `.gitignore`).

### Usar outro arquivo de banco

Por padrão o banco é `pedidos.db`. Para usar outro (por exemplo, para testar sem mexer nos pedidos reais), informe a propriedade `pedidos.db` nas opções da JVM:

```
-Dpedidos.db=teste.db
```

## Servidor MCP (para usar com IA)

Além do console e da janela, o projeto traz um **servidor MCP** que deixa um assistente (OpenCode, Claude Desktop etc.) **listar, cadastrar e marcar pedidos como retirados** no mesmo banco do aplicativo.

```bash
mvn package                       # gera target/pedidos-mcp.jar
```

Depois é só apontar o cliente MCP para esse jar, passando o caminho do `pedidos.db`:

```jsonc
{
  "mcp": {
    "servers": {
      "pedidos": {
        "type": "local",
        "command": [
          "java",
          "-Dpedidos.db=C:\\caminho\\para\\Pedidos Frango\\pedidos.db",
          "-jar",
          "C:\\caminho\\para\\Pedidos Frango\\target\\pedidos-mcp.jar"
        ]
      }
    }
  }
}
```

As ferramentas disponíveis são `listar_pedidos`, `registrar_pedido`, `marcar_retirado` e `resumo_do_dia`. Instruções completas (OpenCode, Claude Desktop e teste manual) em [`docs/MCP.md`](docs/MCP.md).

## Testes

Os testes cobrem a validação das entradas, a formatação das quantidades e o serviço de pedidos (usando um banco temporário, que não afeta o `pedidos.db`).

No IntelliJ: aba **Maven** > **Lifecycle** > **test**. Pelo terminal, com o Maven instalado:

```bash
mvn test
```

## PWA para tablet

A pasta `docs/` contém o aplicativo web. Para usá-lo:

1. Publique a pasta `docs/` (por exemplo, com o **GitHub Pages**, escolhendo a branch `main` e a pasta `/docs`).
2. Abra o endereço no navegador do tablet.
3. Use a opção de adicionar à tela inicial / instalar aplicativo.

Depois de aberto uma vez com internet, o app também funciona offline. Os pedidos ficam guardados **no navegador do tablet**, então use **Salvar backup** de vez em quando para guardar uma cópia em arquivo.

Para testar no computador sem misturar com os dados do tablet, rode um servidor local dentro da pasta `docs/` e abra o endereço indicado. Qualquer servidor estático serve: `python -m http.server 8000`, `npx serve docs` ou a extensão Live Server do VS Code. Abrir o `index.html` direto como arquivo (`file://`) mostra a tela, mas o modo offline e a instalação só funcionam em `http://` ou `https://`.

## Autor

Desenvolvido por [KauaPaludo](https://github.com/KauaPaludo).
