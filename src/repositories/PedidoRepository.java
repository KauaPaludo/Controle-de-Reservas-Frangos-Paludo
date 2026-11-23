package repositories;

import entities.Pedido;

import java.util.List;

public interface PedidoRepository {
    /** Salva o pedido e devolve o id gerado pelo banco. */
    int salvar(Pedido pedido);
    List<Pedido> listarTodos();
    void marcarRetirado(int id, boolean retirado);
}