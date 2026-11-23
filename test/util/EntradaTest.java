package util;

import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.time.LocalTime;

import static org.junit.jupiter.api.Assertions.*;

class EntradaTest {

    @Test
    void unidadesAceitaInteiroEMeio() {
        assertEquals(2.0, Entrada.unidades("2"));
        assertEquals(1.5, Entrada.unidades("1,5"));
        assertEquals(1.5, Entrada.unidades("1.5"));
    }

    @Test
    void unidadesRecusaValoresInvalidos() {
        assertThrows(IllegalArgumentException.class, () -> Entrada.unidades("1,3"));
        assertThrows(IllegalArgumentException.class, () -> Entrada.unidades("0"));
        assertThrows(IllegalArgumentException.class, () -> Entrada.unidades("-1"));
        assertThrows(IllegalArgumentException.class, () -> Entrada.unidades("abc"));
    }

    @Test
    void pesoAceitaVirgula() {
        assertEquals(1.5, Entrada.peso("1,5"));
        assertThrows(IllegalArgumentException.class, () -> Entrada.peso("0"));
    }

    @Test
    void telefoneEOpcionalMasValidado() {
        assertEquals("", Entrada.telefone(""));
        assertEquals("54999998888", Entrada.telefone("(54) 99999-8888"));
        assertThrows(IllegalArgumentException.class, () -> Entrada.telefone("123"));
    }

    @Test
    void dataRecusaDiaInexistente() {
        assertEquals(LocalDate.of(2026, 2, 28), Entrada.data("28/02/2026"));
        assertThrows(IllegalArgumentException.class, () -> Entrada.data("31/02/2026"));
        assertThrows(IllegalArgumentException.class, () -> Entrada.data("29/02/2026"));
        assertThrows(IllegalArgumentException.class, () -> Entrada.data("2026-02-28"));
    }

    @Test
    void horaRecusaValoresForaDoRelogio() {
        assertEquals(LocalTime.of(18, 30), Entrada.hora("18:30"));
        assertThrows(IllegalArgumentException.class, () -> Entrada.hora("24:00"));
        assertThrows(IllegalArgumentException.class, () -> Entrada.hora("18:60"));
    }
}