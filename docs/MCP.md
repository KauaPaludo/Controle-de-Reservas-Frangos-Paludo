# Servidor MCP (pedidos por IA)

O projeto inclui um servidor [MCP](https://modelcontextprotocol.io/) (`application.ProgramMCP`) que expõe os pedidos para clientes de IA como **OpenCode** e **Claude Desktop**. Ele usa o **mesmo `PedidoService` e o mesmo banco SQLite** do aplicativo Java, então o que a IA cadastra aparece na janela Swing e vice-versa.

O transporte é **stdio**: o cliente inicia o processo `java -jar pedidos-mcp.jar` e conversa por stdin/stdout.

## Ferramentas expostas

| Ferramenta | Para que serve |
| --- | --- |
| `listar_pedidos` | Lista pedidos com filtros opcionais de `dia`, `tipo`, `status` e `nome`. Devolve o **id** de cada pedido. |
| `registrar_pedido` | Cadastra um pedido e devolve o id gerado. |
| `marcar_retirado` | Marca como retirado (`retirado=true`) ou desfaz a retirada (`retirado=false`). |
| `resumo_do_dia` | Mostra quanto falta preparar de frango e de carne assada, além da contagem de pendentes e retirados. |

Detalhes das regras:

- `dia` aceita `aaaa-mm-dd` (ex.: `2026-12-25`), `dd/mm/aaaa`, `hoje` (padrão) ou `todos`.
- `tipo` aceita `frango` ou `carne`; `status` aceita `pendente` (padrão), `retirado` ou `todos`.
- Sem filtros, `listar_pedidos` mostra só os **pendentes de hoje**; `resumo_do_dia` soma só o que falta preparar.
- Frango é por unidade e aceita meios (`1,5`); carne assada é por peso em kg (`2,25`).
- A busca por `nome` ignora maiúsculas e acentos (`joao` encontra `João`).
- Erros de validação voltam como resultado com `isError: true` e uma mensagem explicando o que corrigir, sem derrubar o servidor.
- Só `registrar_pedido` e `marcar_retirado` alteram dados; `listar_pedidos` e `resumo_do_dia` são somente leitura.

## Gerar o executável

```bash
mvn package
```

Isso gera `target/pedidos-mcp.jar`, um jar com todas as dependências (SQLite e SDK do MCP) e `Main-Class` já configurada. Não é preciso passar classpath.

Para conferir se o jar responde, aponte o banco para um arquivo temporário e use o próprio OpenCode:

```bash
opencode mcp list
```

## Configurar no OpenCode

Adicione o servidor no `opencode.jsonc` do projeto (ou no global, com `--global`):

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "servers": {
      "pedidos": {
        "type": "local",
        "command": [
          "java",
          "-Dpedidos.db=C:\\caminho\\para\\Pedidos Frango\\pedidos.db",
          "-jar",
          "C:\\caminho\\para\\Pedidos Frango\\target\\pedidos-mcp.jar"
        ],
        "cwd": "."
      }
    }
  }
}
```

Pontos de atenção:

- Use **caminhos absolutos e com `\\`** (ou `/`) no JSON.
- `-Dpedidos.db` é opcional, mas sem ele o banco é `pedidos.db` relativo à pasta do processo. Informe o caminho do `pedidos.db` que o aplicativo Java usa para que os dois vejam os mesmos pedidos.
- O OpenCode nomeia as ferramentas como `pedidos_listar_pedidos`, `pedidos_registrar_pedido` etc. (prefixo do nome do servidor).
- Como o Code Mode é o padrão do OpenCode, as ferramentas aparecem agrupadas em `tools.pedidos.*`.

## Configurar no Claude Desktop

No arquivo `claude_desktop_config.json` (`%APPDATA%\Claude\` no Windows):

```json
{
  "mcpServers": {
    "pedidos": {
      "command": "java",
      "args": [
        "-Dpedidos.db=C:\\caminho\\para\\Pedidos Frango\\pedidos.db",
        "-jar",
        "C:\\caminho\\para\\Pedidos Frango\\target\\pedidos-mcp.jar"
      ]
    }
  }
}
```

Depois de salvar, reinicie o Claude Desktop.

## Como funciona por dentro

- `ProgramMCP` cria as tabelas (`Conexao.criarTabelas()`), monta o `PedidoServiceIMPL` com o `PedidoRepositoryJDBC` e registra as quatro ferramentas no `McpServer` do SDK oficial (`io.modelcontextprotocol.sdk:mcp`).
- `PedidoRepositoryJDBC.salvar` usa `Statement.RETURN_GENERATED_KEYS` para devolver o id do pedido, que o MCP informa ao modelo.
- Conversão e validação de telefone, quantidade, peso, data e hora reaproveitam `util.Entrada` — as mesmas regras do console e da tela.
- **stdout é o protocolo**: nada além de JSON-RPC pode ser impresso nele. Logs vão para stderr (via `slf4j-simple`).
- O processo fica vivo enquanto o cliente mantiver o stdin aberto e encerra quando ele fecha, fechando o servidor com `closeGracefully`.

## Testar sem um cliente MCP

Envie as mensagens JSON-RPC direto no stdin do processo. No Windows, um exemplo usando PowerShell:

```powershell
[Console]::OutputEncoding = [Text.Encoding]::UTF8

$jar = (Resolve-Path "target\pedidos-mcp.jar").Path
$db  = Join-Path $env:TEMP "pedidos-teste.db"

$psi = [Diagnostics.ProcessStartInfo]::new()
$psi.FileName = "java"
$psi.Arguments = "-Dpedidos.db=$db -jar `"$jar`""
$psi.UseShellExecute = $false
$psi.RedirectStandardInput = $true
$psi.RedirectStandardOutput = $true
$servidor = [Diagnostics.Process]::Start($psi)

$mensagens = @(
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25","capabilities":{},"clientInfo":{"name":"teste","version":"1.0"}}}'
  '{"jsonrpc":"2.0","method":"notifications/initialized"}'
  '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"resumo_do_dia","arguments":{}}}'
)

foreach ($m in $mensagens) {
    $servidor.StandardInput.WriteLine($m)
    $servidor.StandardInput.Flush()
    Start-Sleep -Milliseconds 200
}

# initialize e tools/call respondem; a notificação não.
1..2 | ForEach-Object { $servidor.StandardOutput.ReadLine() }

$servidor.StandardInput.Close()
```

A saída são duas linhas JSON-RPC: a resposta do `initialize` e a do `resumo_do_dia`. As respostas são lidas **antes** de fechar o stdin, porque o servidor encerra quando o cliente fecha a entrada (num cliente real o stdin fica aberto durante toda a sessão). Para não poluir os pedidos reais, use sempre um banco separado (`-Dpedidos.db=...`) nesse tipo de teste.
