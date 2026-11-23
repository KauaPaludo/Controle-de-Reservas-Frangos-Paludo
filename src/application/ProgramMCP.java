// application/ProgramMCP.java
package application;

import database.Conexao;
import entities.Cliente;
import entities.Pedido;
import entities.TipoPedido;
import io.modelcontextprotocol.json.McpJsonDefaults;
import io.modelcontextprotocol.server.McpServer;
import io.modelcontextprotocol.server.McpServerFeatures;
import io.modelcontextprotocol.server.McpSyncServer;
import io.modelcontextprotocol.server.transport.StdioServerTransportProvider;
import io.modelcontextprotocol.spec.McpSchema.CallToolRequest;
import io.modelcontextprotocol.spec.McpSchema.CallToolResult;
import io.modelcontextprotocol.spec.McpSchema.ServerCapabilities;
import io.modelcontextprotocol.spec.McpSchema.Tool;
import io.modelcontextprotocol.spec.McpSchema.ToolAnnotations;
import repositories.PedidoRepositoryJDBC;
import services.PedidoService;
import services.PedidoServiceIMPL;
import util.Entrada;

import java.text.Normalizer;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Supplier;
import java.util.stream.Collectors;

/**
 * Servidor MCP (Model Context Protocol) sobre stdio.
 *
 * <p>Reaproveita o mesmo {@link PedidoService} e o mesmo banco SQLite do aplicativo
 * Java, então as ferramentas enxergam exatamente os pedidos cadastrados no desktop.
 * O protocolo é falado em stdin/stdout: nada além do JSON-RPC pode ser escrito em
 * stdout (logs vão para stderr).</p>
 */
public final class ProgramMCP {

    private static final String NOME_SERVIDOR = "pedidos-frango";
    private static final String VERSAO = "1.0.0";
    private static final String OBS_PADRAO = "Sem observações";

    private final PedidoService service;

    private ProgramMCP(PedidoService service) {
        this.service = service;
    }

    public static void main(String[] args) {
        // Precisa vir antes de qualquer logger ser criado. slf4j-simple escreve em stderr.
        System.setProperty("org.slf4j.simpleLogger.defaultLogLevel", "warn");

        Conexao.criarTabelas();
        PedidoService service = new PedidoServiceIMPL(new PedidoRepositoryJDBC());
        ProgramMCP app = new ProgramMCP(service);

        StdioServerTransportProvider transport =
                new StdioServerTransportProvider(McpJsonDefaults.getMapper());

        McpSyncServer server = McpServer.sync(transport)
                .serverInfo(NOME_SERVIDOR, VERSAO)
                .instructions("""
                        Ferramentas para gerenciar os pedidos de retirada da Frangos Paludo.
                        Frango é vendido por unidade (aceita meios, como 1,5) e carne assada por peso em kg.
                        Use listar_pedidos para consultar os pedidos (e obter os ids) e resumo_do_dia
                        para saber o que ainda falta preparar. Antes de marcar um pedido como retirado,
                        confirme o id com listar_pedidos. Datas no formato aaaa-mm-dd e horários HH:mm.
                        """)
                .capabilities(ServerCapabilities.builder().tools(false).build())
                .tools(app.listarPedidos(), app.registrarPedido(),
                        app.marcarRetirado(), app.resumoDoDia())
                .build();

        Runtime.getRuntime().addShutdownHook(new Thread(server::closeGracefully, "mcp-shutdown"));
        // As threads de leitura do stdio são non-daemon: o processo continua vivo até o
        // cliente MCP fechar a entrada padrão.
    }

    // ------------------------------------------------------------------ ferramentas

    private McpServerFeatures.SyncToolSpecification listarPedidos() {
        Map<String, Object> propriedades = new LinkedHashMap<>();
        propriedades.put("dia", texto("Data de retirada no formato aaaa-mm-dd. "
                + "Use 'hoje' (padrão) ou 'todos' para não filtrar por dia."));
        propriedades.put("tipo", opcoes("Tipo do pedido.", "frango", "carne", "todos"));
        propriedades.put("status", opcoes("Status do pedido.", "pendente", "retirado", "todos"));
        propriedades.put("nome", texto("Trecho do nome do cliente (ignora maiúsculas e acentos)."));

        Tool tool = Tool.builder("listar_pedidos", schema(propriedades, List.of()))
                .description("Lista pedidos de retirada com filtros opcionais de dia, tipo, status e nome. "
                        + "Sem filtros, mostra apenas os pendentes de hoje. "
                        + "Retorna o id de cada pedido, que pode ser usado em marcar_retirado.")
                .annotations(ToolAnnotations.builder().readOnlyHint(true).openWorldHint(false).build())
                .build();

        return McpServerFeatures.SyncToolSpecification.builder()
                .tool(tool)
                .callHandler((exchange, request) -> executar(() -> {
                    LocalDate dia = lerDia(str(request, "dia"), true);
                    TipoPedido tipo = lerTipoFiltro(str(request, "tipo"));
                    Boolean retirado = lerStatus(str(request, "status"));
                    String nome = normalizar(str(request, "nome"));

                    List<Pedido> pedidos = service.listarTodos().stream()
                            .filter(p -> dia == null || p.getData().equals(dia))
                            .filter(p -> tipo == null || p.getTipo() == tipo)
                            .filter(p -> retirado == null || p.isRetirado() == retirado)
                            .filter(p -> nome.isEmpty() || normalizar(p.getCliente().getName()).contains(nome))
                            .sorted(Comparator.comparing(Pedido::getData)
                                    .thenComparing(Pedido::getHorario)
                                    .thenComparing(Pedido::getId))
                            .collect(Collectors.toList());

                    if (pedidos.isEmpty()) {
                        return "Nenhum pedido encontrado para os filtros informados.";
                    }

                    StringBuilder sb = new StringBuilder();
                    sb.append(pedidos.size()).append(" pedido(s):\n");
                    for (Pedido pedido : pedidos) {
                        sb.append(formatar(pedido)).append('\n');
                    }
                    return sb.toString().stripTrailing();
                }))
                .build();
    }

    private McpServerFeatures.SyncToolSpecification registrarPedido() {
        Map<String, Object> propriedades = new LinkedHashMap<>();
        propriedades.put("nome", texto("Nome do cliente."));
        propriedades.put("tipo", opcoes("Tipo do pedido.", "frango", "carne"));
        propriedades.put("horario", texto("Horário de retirada no formato HH:mm, por exemplo 18:30."));
        propriedades.put("quantidade", numero("Unidades para frango (aceita meios, ex.: 1,5) "
                + "ou peso em kg para carne assada (ex.: 1,5)."));
        propriedades.put("data", texto("Data de retirada no formato aaaa-mm-dd. Padrão: hoje."));
        propriedades.put("telefone", texto("Telefone do cliente com DDD (opcional)."));
        propriedades.put("observacao", texto("Observações ou adicionais (opcional)."));

        Tool tool = Tool.builder("registrar_pedido",
                        schema(propriedades, List.of("nome", "tipo", "horario", "quantidade")))
                .description("Registra um novo pedido de retirada. Frango é por unidade (aceita meios) "
                        + "e carne assada é por peso em kg. Retorna o id do pedido criado.")
                .annotations(ToolAnnotations.builder().readOnlyHint(false).openWorldHint(false).build())
                .build();

        return McpServerFeatures.SyncToolSpecification.builder()
                .tool(tool)
                .callHandler((exchange, request) -> executar(() -> {
                    String nome = obrigatorio(str(request, "nome"), "Informe o nome do cliente.");
                    if (nome.length() > 80) {
                        throw new IllegalArgumentException("O nome deve ter no máximo 80 caracteres.");
                    }

                    TipoPedido tipo = lerTipoObrigatorio(str(request, "tipo"));
                    String telefone = Entrada.telefone(str(request, "telefone"));
                    LocalDate data = lerDia(str(request, "data"), false);
                    LocalTime horario = lerHorario(str(request, "horario"));
                    double quantidade = lerQuantidade(request, tipo);

                    String observacao = str(request, "observacao");
                    if (observacao == null) {
                        observacao = OBS_PADRAO;
                    }
                    if (observacao.length() > 300) {
                        throw new IllegalArgumentException("A observação deve ter no máximo 300 caracteres.");
                    }

                    Pedido pedido = service.registrar(new Cliente(nome, telefone), tipo,
                            data, horario, quantidade, observacao);

                    return "Pedido #" + pedido.getId() + " registrado.\n" + formatar(pedido);
                }))
                .build();
    }

    private McpServerFeatures.SyncToolSpecification marcarRetirado() {
        Map<String, Object> propriedades = new LinkedHashMap<>();
        propriedades.put("id", inteiro("Id do pedido, obtido em listar_pedidos."));
        propriedades.put("retirado", booleano("true para marcar como retirado (padrão) "
                + "ou false para desfazer a retirada."));

        Tool tool = Tool.builder("marcar_retirado", schema(propriedades, List.of("id")))
                .description("Marca um pedido como retirado ou desfaz a retirada (retirado=false). "
                        + "Use o id devolvido por listar_pedidos.")
                .annotations(ToolAnnotations.builder().readOnlyHint(false)
                        .idempotentHint(true).openWorldHint(false).build())
                .build();

        return McpServerFeatures.SyncToolSpecification.builder()
                .tool(tool)
                .callHandler((exchange, request) -> executar(() -> {
                    int id = lerId(request);
                    boolean retirado = lerBooleano(request, "retirado", true);

                    Pedido alvo = service.listarTodos().stream()
                            .filter(p -> p.getId() != null && p.getId() == id)
                            .findFirst()
                            .orElseThrow(() -> new IllegalArgumentException(
                                    "Pedido #" + id + " não encontrado."));

                    service.marcarRetirado(id, retirado);
                    return "Pedido #" + id + " (" + alvo.getCliente().getName() + ") marcado como "
                            + (retirado ? "RETIRADO" : "PENDENTE") + ".";
                }))
                .build();
    }

    private McpServerFeatures.SyncToolSpecification resumoDoDia() {
        Map<String, Object> propriedades = new LinkedHashMap<>();
        propriedades.put("dia", texto("Data de retirada no formato aaaa-mm-dd. "
                + "Use 'hoje' (padrão) ou 'todos' para somar todos os dias."));

        Tool tool = Tool.builder("resumo_do_dia", schema(propriedades, List.of()))
                .description("Mostra o total que ainda falta preparar por tipo (somente pedidos pendentes) "
                        + "e a contagem de pedidos do dia.")
                .annotations(ToolAnnotations.builder().readOnlyHint(true).openWorldHint(false).build())
                .build();

        return McpServerFeatures.SyncToolSpecification.builder()
                .tool(tool)
                .callHandler((exchange, request) -> executar(() -> {
                    LocalDate dia = lerDia(str(request, "dia"), true);

                    List<Pedido> doDia = service.listarTodos().stream()
                            .filter(p -> dia == null || p.getData().equals(dia))
                            .collect(Collectors.toList());

                    long pendentes = doDia.stream().filter(p -> !p.isRetirado()).count();
                    long retirados = doDia.stream().filter(Pedido::isRetirado).count();
                    String periodo = dia == null ? "todos os dias" : dia.format(Entrada.DATA);

                    return "Resumo de " + periodo + "\n"
                            + "Falta preparar: Frango "
                            + Pedido.formatarQuantidade(TipoPedido.FRANGO,
                                    service.totalPorTipo(TipoPedido.FRANGO, dia))
                            + " | Carne assada "
                            + Pedido.formatarQuantidade(TipoPedido.CARNE,
                                    service.totalPorTipo(TipoPedido.CARNE, dia))
                            + "\nPedidos: " + pendentes + " pendente(s), "
                            + retirados + " retirado(s).";
                }))
                .build();
    }

    // ------------------------------------------------------------------ execução/erros

    /**
     * Erros de validação e de banco viram resultado com isError=true, para o modelo
     * poder corrigir a chamada. Isso é diferente de um erro de protocolo (exceção).
     */
    private static CallToolResult executar(Supplier<String> acao) {
        try {
            return CallToolResult.builder()
                    .addTextContent(acao.get())
                    .isError(false)
                    .build();
        } catch (IllegalArgumentException e) {
            return erro(e.getMessage());
        } catch (RuntimeException e) {
            return erro("Erro ao acessar os pedidos: " + e.getMessage());
        }
    }

    private static CallToolResult erro(String mensagem) {
        return CallToolResult.builder()
                .addTextContent(mensagem)
                .isError(true)
                .build();
    }

    // ------------------------------------------------------------------ esquema das ferramentas

    private static Map<String, Object> schema(Map<String, Object> propriedades, List<String> obrigatorios) {
        Map<String, Object> schema = new LinkedHashMap<>();
        schema.put("type", "object");
        schema.put("properties", propriedades);
        if (!obrigatorios.isEmpty()) {
            schema.put("required", obrigatorios);
        }
        schema.put("additionalProperties", false);
        return schema;
    }

    private static Map<String, Object> texto(String descricao) {
        return Map.of("type", "string", "description", descricao);
    }

    private static Map<String, Object> numero(String descricao) {
        return Map.of("type", "number", "description", descricao);
    }

    private static Map<String, Object> inteiro(String descricao) {
        return Map.of("type", "integer", "description", descricao);
    }

    private static Map<String, Object> booleano(String descricao) {
        return Map.of("type", "boolean", "description", descricao);
    }

    private static Map<String, Object> opcoes(String descricao, String... valores) {
        return Map.of("type", "string", "description", descricao, "enum", List.of(valores));
    }

    // ------------------------------------------------------------------ leitura dos argumentos

    private static String str(CallToolRequest request, String chave) {
        if (request.arguments() == null) {
            return null;
        }
        Object valor = request.arguments().get(chave);
        if (valor == null) {
            return null;
        }
        String texto = valor.toString().trim();
        return texto.isEmpty() ? null : texto;
    }

    private static String obrigatorio(String valor, String mensagem) {
        if (valor == null || valor.isBlank()) {
            throw new IllegalArgumentException(mensagem);
        }
        return valor.trim();
    }

    private static LocalDate lerDia(String valor, boolean permitirTodos) {
        if (valor == null || valor.equalsIgnoreCase("hoje")) {
            return LocalDate.now();
        }
        if (permitirTodos && (valor.equalsIgnoreCase("todos") || valor.equalsIgnoreCase("all"))) {
            return null;
        }
        return parseData(valor);
    }

    private static LocalDate parseData(String texto) {
        String valor = texto.trim();
        try {
            if (valor.matches("\\d{4}-\\d{2}-\\d{2}")) {
                return LocalDate.parse(valor);
            }
            return Entrada.data(valor);
        } catch (RuntimeException e) {
            throw new IllegalArgumentException(
                    "Data inválida. Use aaaa-mm-dd (ex.: 2026-12-25) ou dd/mm/aaaa.");
        }
    }

    private static LocalTime lerHorario(String valor) {
        if (valor == null) {
            throw new IllegalArgumentException("Informe o horário de retirada (HH:mm).");
        }
        return Entrada.hora(valor);
    }

    private static TipoPedido lerTipoObrigatorio(String valor) {
        TipoPedido tipo = lerTipoFiltro(valor);
        if (tipo == null) {
            throw new IllegalArgumentException("Tipo inválido. Use 'frango' ou 'carne'.");
        }
        return tipo;
    }

    /** Devolve null para "todos" ou quando o filtro não foi informado. */
    private static TipoPedido lerTipoFiltro(String valor) {
        if (valor == null) {
            return null;
        }
        return switch (valor.trim().toLowerCase(Locale.ROOT)) {
            case "frango", "f" -> TipoPedido.FRANGO;
            case "carne", "carne assada", "c" -> TipoPedido.CARNE;
            case "todos", "all" -> null;
            default -> throw new IllegalArgumentException(
                    "Tipo inválido. Use 'frango', 'carne' ou 'todos'.");
        };
    }

    /** Devolve null para "todos", false para pendente e true para retirado. */
    private static Boolean lerStatus(String valor) {
        if (valor == null) {
            return false;
        }
        return switch (valor.trim().toLowerCase(Locale.ROOT)) {
            case "pendente", "pendentes", "p" -> false;
            case "retirado", "retirados", "r" -> true;
            case "todos", "all" -> null;
            default -> throw new IllegalArgumentException(
                    "Status inválido. Use 'pendente', 'retirado' ou 'todos'.");
        };
    }

    private static double lerQuantidade(CallToolRequest request, TipoPedido tipo) {
        Object valor = request.arguments() == null ? null : request.arguments().get("quantidade");
        if (valor == null) {
            throw new IllegalArgumentException("Informe a quantidade/peso do pedido.");
        }
        String texto = valor.toString();
        return tipo == TipoPedido.CARNE ? Entrada.peso(texto) : Entrada.unidades(texto);
    }

    private static int lerId(CallToolRequest request) {
        Object valor = request.arguments() == null ? null : request.arguments().get("id");
        if (valor == null) {
            throw new IllegalArgumentException("Informe o id do pedido.");
        }
        try {
            int id = valor instanceof Number numero
                    ? numero.intValue()
                    : Integer.parseInt(valor.toString().trim());
            if (id <= 0) {
                throw new NumberFormatException();
            }
            return id;
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("O id deve ser um número inteiro maior que zero.");
        }
    }

    private static boolean lerBooleano(CallToolRequest request, String chave, boolean padrao) {
        Object valor = request.arguments() == null ? null : request.arguments().get(chave);
        if (valor == null) {
            return padrao;
        }
        if (valor instanceof Boolean b) {
            return b;
        }
        return switch (valor.toString().trim().toLowerCase(Locale.ROOT)) {
            case "true", "sim" -> true;
            case "false", "não", "nao" -> false;
            default -> throw new IllegalArgumentException("O campo '" + chave + "' deve ser true ou false.");
        };
    }

    // ------------------------------------------------------------------ formatação

    private static String formatar(Pedido pedido) {
        StringBuilder sb = new StringBuilder();
        sb.append('#').append(pedido.getId())
                .append(" | ").append(pedido.getData().format(Entrada.DATA))
                .append(' ').append(pedido.getHorario().format(Entrada.HORA))
                .append(" | ").append(pedido.getTipo() == TipoPedido.FRANGO ? "Frango" : "Carne assada")
                .append(' ').append(pedido.getQuantidadeFormatada())
                .append(" | ").append(pedido.getCliente().getName());

        String telefone = pedido.getCliente().getNumber();
        if (telefone != null && !telefone.isBlank()) {
            sb.append(" | ").append(formatarTelefone(telefone));
        }

        sb.append(" | ").append(pedido.isRetirado() ? "RETIRADO" : "PENDENTE");

        String observacao = pedido.getObservacao();
        if (observacao != null && !observacao.isBlank() && !observacao.equalsIgnoreCase(OBS_PADRAO)) {
            sb.append("\n   Obs: ").append(observacao);
        }
        return sb.toString();
    }

    private static String formatarTelefone(String numero) {
        String digitos = numero.replaceAll("\\D", "");
        if (digitos.length() == 11) {
            return "(" + digitos.substring(0, 2) + ") "
                    + digitos.substring(2, 7) + "-" + digitos.substring(7);
        }
        if (digitos.length() == 10) {
            return "(" + digitos.substring(0, 2) + ") "
                    + digitos.substring(2, 6) + "-" + digitos.substring(6);
        }
        return digitos;
    }

    private static String normalizar(String texto) {
        if (texto == null) {
            return "";
        }
        String semAcento = Normalizer.normalize(texto, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "");
        return semAcento.toLowerCase(Locale.ROOT).trim();
    }
}
